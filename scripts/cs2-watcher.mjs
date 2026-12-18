import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const API_URL = process.env.INGEST_URL ?? "http://localhost:3000/api/ingest/cs2";
const API_TOKEN = process.env.INGEST_TOKEN ?? "";
const CS2_GAME_DIR =
  process.env.CS2_GAME_DIR ??
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo";

// Pick ONE source so sv_logecho 1 does not ingest duplicate lines:
// "logs"    -> game\csgo\logs\*.log (sv_logfile 1)
// "console" -> game\csgo\console.log (-condebug -conclearlog fallback)
const MODE = process.env.CS2_MODE ?? "logs";
const STATE_PATH = path.resolve("./watcher-state.json");
const POLL_MS = 2000;
const MAX_CHUNK_BYTES = 256 * 1024;
const FROM_START = process.argv.includes("--from-start");

// Matches CS2 server log timestamps (optionally with an "L " prefix)
const SERVER_LOG_RE = /(?:L\s+)?\d{1,2}\/\d{1,2}\/\d{4}\s*-\s*\d{2}:\d{2}:\d{2}:.*$/;

if (!API_TOKEN) {
  console.error("Missing INGEST_TOKEN environment variable.");
  process.exit(1);
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  } catch {
    return { files: {} };
  }
}

function saveState(state) {
  const tmp = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_PATH);
}

function readPrefixHash(filePath, size) {
  if (size < 128) return null;
  const fd = fs.openSync(filePath, "r");
  try {
    const prefix = Buffer.allocUnsafe(128);
    const bytesRead = fs.readSync(fd, prefix, 0, 128, 0);
    if (bytesRead < 128) return null;
    return crypto.createHash("sha256").update(prefix).digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

function discoverFiles() {
  if (MODE === "console") {
    const file = path.join(CS2_GAME_DIR, "console.log");
    return fs.existsSync(file) ? [file] : [];
  }
  const logsDir = path.join(CS2_GAME_DIR, "logs");
  if (!fs.existsSync(logsDir)) return [];
  return fs
    .readdirSync(logsDir)
    .filter((name) => name.endsWith(".log"))
    .map((name) => path.join(logsDir, name));
}

const state = loadState();

// On first boot, jump to EOF for existing files so old warmup logs aren't uploaded
if (!FROM_START) {
  let dirty = false;
  for (const filePath of discoverFiles()) {
    if (!state.files[filePath]) {
      const size = fs.statSync(filePath).size;
      state.files[filePath] = {
        offset: size,
        sessionId: crypto.randomUUID(),
        prefixHash: readPrefixHash(filePath, size),
      };
      dirty = true;
    }
  }
  if (dirty) saveState(state);
}

let inFlight = false;

async function syncFile(filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return;
  }

  if (!state.files[filePath]) {
    state.files[filePath] = {
      offset: 0,
      sessionId: crypto.randomUUID(),
      prefixHash: readPrefixHash(filePath, stat.size),
    };
    saveState(state);
  }

  const fileState = state.files[filePath];
  const currentPrefixHash = readPrefixHash(filePath, stat.size);
  const prefixChanged =
    fileState.prefixHash &&
    currentPrefixHash &&
    currentPrefixHash !== fileState.prefixHash;

  // Detect truncation or overwrite (e.g. -conclearlog wiped console.log on restart)
  if (stat.size < fileState.offset || prefixChanged) {
    fileState.offset = 0;
    fileState.sessionId = crypto.randomUUID();
    fileState.prefixHash = currentPrefixHash;
    saveState(state);
  } else if (!fileState.prefixHash && currentPrefixHash) {
    fileState.prefixHash = currentPrefixHash;
    saveState(state);
  }

  if (stat.size <= fileState.offset) return;

  const length = Math.min(stat.size - fileState.offset, MAX_CHUNK_BYTES);
  const fd = fs.openSync(filePath, "r");
  let buf;
  try {
    buf = Buffer.allocUnsafe(length);
    const bytesRead = fs.readSync(fd, buf, 0, length, fileState.offset);
    if (bytesRead === 0) return;
    buf = buf.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }

  // Slice to last newline so partial writes and multi-byte UTF-8 chars stay intact
  const lastNewline = buf.lastIndexOf(0x0a);
  if (lastNewline === -1) return;

  const chunkEnd = lastNewline + 1;
  const startOffset = fileState.offset;
  const endOffset = startOffset + chunkEnd;
  const text = buf.subarray(0, chunkEnd).toString("utf8");

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.match(SERVER_LOG_RE)?.[0])
    .filter(Boolean);

  if (lines.length === 0) {
    fileState.offset = endOffset;
    saveState(state);
    return;
  }

  const idempotencyKey = crypto
    .createHash("sha256")
    .update(`${fileState.sessionId}:${startOffset}:${endOffset}`)
    .digest("hex");

  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_TOKEN}`,
    },
    body: JSON.stringify({
      source: MODE,
      fileName: path.basename(filePath),
      sessionId: fileState.sessionId,
      startOffset,
      endOffset,
      idempotencyKey,
      lines,
    }),
  });

  if (!res.ok) {
    console.error(`[${path.basename(filePath)}] Upload failed: ${res.status}`);
    return; // Leave offset unchanged to retry next tick
  }

  fileState.offset = endOffset;
  saveState(state);
  console.log(`[${path.basename(filePath)}] Synced ${lines.length} lines`);
}

async function poll() {
  if (inFlight) return;
  inFlight = true;
  try {
    for (const filePath of discoverFiles()) {
      await syncFile(filePath);
    }
  } catch (err) {
    console.error("Poll error:", err.message);
  } finally {
    inFlight = false;
  }
}

console.log(`Watching CS2 (${MODE} mode) in ${CS2_GAME_DIR} -> ${API_URL}`);
poll();
setInterval(poll, POLL_MS);
