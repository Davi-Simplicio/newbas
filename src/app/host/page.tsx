"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Download } from "lucide-react";

const MIX_CFG = `// --- Logs Automaticos da Partida (sem sv_cheats) ---
log on
sv_logfile 1
sv_log_onefile 1
mp_logdetail 3
mp_logdetail_items 1
mp_logmoney 1

// --- Rede e Desempenho do Host ---
rate 786432
sv_maxrate 300000
engine_no_focus_sleep 0
fps_max 144

// --- Regras de Times e Partida ---
bot_kick
mp_limitteams 0
mp_autoteambalance 0
mp_overtime_enable 1
mp_round_restart_delay 12
mp_freezetime 10
mp_halftime_duration 30
mp_team_timeout_max 3
mp_team_timeout_time 60

// --- Protecao contra Kicks e Bans ---
mp_autokick 0
mp_td_dmgtokick 0
mp_tkpunish 0
sv_vote_issue_kick_allowed 0

// --- Comunicacao (Alltalk com aviso no chat) ---
sv_auto_full_alltalk_during_warmup_half_end 1
alias "alltalk_on" "sv_full_alltalk 1; say ALLTALK: ATIVADO; bind p alltalk_off"
alias "alltalk_off" "sv_full_alltalk 0; say ALLTALK: DESATIVADO; bind p alltalk_on"
bind "p" "alltalk_on"

echo "mix.cfg loaded - logging & mix rules active"`;

const WATCHER_SCRIPT = `import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const API_URL = process.env.INGEST_URL ?? "http://localhost:3000/api/ingest/cs2";
const API_TOKEN = process.env.INGEST_TOKEN ?? "";
const CS2_GAME_DIR =
  process.env.CS2_GAME_DIR ??
  "C:\\\\Program Files (x86)\\\\Steam\\\\steamapps\\\\common\\\\Counter-Strike Global Offensive\\\\game\\\\csgo";

// Pick ONE source so sv_logecho 1 does not ingest duplicate lines:
// "logs"    -> game\\csgo\\logs\\*.log (sv_logfile 1)
// "console" -> game\\csgo\\console.log (-condebug -conclearlog fallback)
const MODE = process.env.CS2_MODE ?? "logs";
const STATE_PATH = path.resolve("./watcher-state.json");
const POLL_MS = 2000;
const MAX_CHUNK_BYTES = 256 * 1024;
const FROM_START = process.argv.includes("--from-start");

const SERVER_LOG_RE = /(?:L\\s+)?\\d{1,2}\\/\\d{1,2}\\/\\d{4}\\s*-\\s*\\d{2}:\\d{2}:\\d{2}:.*$/;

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
  const tmp = \`\${STATE_PATH}.tmp\`;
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

  const lastNewline = buf.lastIndexOf(0x0a);
  if (lastNewline === -1) return;

  const chunkEnd = lastNewline + 1;
  const startOffset = fileState.offset;
  const endOffset = startOffset + chunkEnd;
  const text = buf.subarray(0, chunkEnd).toString("utf8");

  const lines = text
    .split(/\\r?\\n/)
    .map((line) => line.match(SERVER_LOG_RE)?.[0])
    .filter(Boolean);

  if (lines.length === 0) {
    fileState.offset = endOffset;
    saveState(state);
    return;
  }

  const idempotencyKey = crypto
    .createHash("sha256")
    .update(\`\${fileState.sessionId}:\${startOffset}:\${endOffset}\`)
    .digest("hex");

  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${API_TOKEN}\`,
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
    console.error(\`[\${path.basename(filePath)}] Upload failed: \${res.status}\`);
    return;
  }

  fileState.offset = endOffset;
  saveState(state);
  console.log(\`[\${path.basename(filePath)}] Synced \${lines.length} lines\`);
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

console.log(\`Watching CS2 (\${MODE} mode) in \${CS2_GAME_DIR} -> \${API_URL}\`);
poll();
setInterval(poll, POLL_MS);`;

const COMMAND_GROUPS = [
  {
    title: "Match Control",
    commands: [
      { cmd: "exec mix", desc: "Load logging & friend-lobby rules from mix.cfg" },
      { cmd: "game_type 0; game_mode 1", desc: "Ensure Competitive ruleset if launched from another Practice mode" },
      { cmd: "changelevel de_mirage", desc: "Switch map (use de_inferno, de_ancient, de_anubis, de_cache, de_dust2, de_nuke)" },
      { cmd: "mp_warmup_end", desc: "End warmup immediately and start live match" },
      { cmd: "mp_restartgame 1", desc: "Restart the match cleanly (records Match_Start in logs)" },
      { cmd: "mp_pause_match", desc: "Pause match at the next freeze time" },
      { cmd: "mp_unpause_match", desc: "Resume a paused match" },
      { cmd: "mp_swapteams", desc: "Swap CT and T sides" },
      { cmd: "bot_kick", desc: "Remove all bots from the server" },
    ],
  },
  {
    title: "Server Logging CVars (No sv_cheats Required)",
    commands: [
      { cmd: "log on", desc: "Enable server event logging" },
      { cmd: "sv_logfile 1", desc: "Write server logs to game\\csgo\\logs\\" },
      { cmd: "sv_log_onefile 1", desc: "Keep output in a single log file" },
      { cmd: "mp_logdetail 3", desc: "Log enemy & friendly damage + buyzone events" },
      { cmd: "mp_logdetail_items 1", desc: "Log item pickups and drops" },
      { cmd: "mp_logmoney 1", desc: "Log economy / money changes" },
      { cmd: "log off", desc: "Stop logging after match ends" },
    ],
  },
  {
    title: "Voice & Lobby Comfort",
    commands: [
      { cmd: "sv_auto_full_alltalk_during_warmup_half_end 1", desc: "Allow both teams to talk during warmup, halftime, and end" },
      { cmd: "sv_full_alltalk 1", desc: "Enable global voice chat during live rounds (0 to disable)" },
      { cmd: "cl_mute_enemy_team 0", desc: "Run on each player's console so they can hear the enemy team" },
      { cmd: "mp_autokick 0", desc: "Prevent accidental team-damage or AFK kicks" },
      { cmd: "mp_round_restart_delay 12", desc: "Give extra seconds after round end for saves & banter" },
      { cmd: "connect YOUR_IP:27015", desc: "Command friends run in console to join your lobby" },
    ],
  },
  {
    title: "CSTV Demo Recording & Direct HTTP Logs (Optional)",
    commands: [
      { cmd: "tv_enable 1", desc: "Enable CSTV (must run BEFORE changelevel)" },
      { cmd: "tv_record my_match", desc: "Start recording a full server .dem replay" },
      { cmd: "tv_stoprecord", desc: "Stop and save the .dem file in game\\csgo\\" },
      { cmd: 'logaddress_add_http "http://YOUR_HOST:3000/api/ingest/cs2/YOUR_TOKEN"', desc: "Push raw CS2 logs directly over HTTP without the watcher script" },
      { cmd: "logaddress_list_http", desc: "List active HTTP log targets" },
      { cmd: "logaddress_delall_http", desc: "Clear all HTTP log targets" },
    ],
  },
];

const TROUBLESHOOTING = [
  {
    issue: "game\\csgo\\logs\\ stays empty",
    fix: "Add -condebug -conclearlog to Steam Launch Options and set CS2_MODE=console in start-cs2-watcher.bat.",
  },
  {
    issue: "Duplicate kills or stats",
    fix: "Watch only ONE source (CS2_MODE=logs OR CS2_MODE=console), never both at once.",
  },
  {
    issue: "Player shows as Unmatched SteamID64",
    fix: "Open /matches, pick their name from the dropdown next to the SteamID64, and click Link once.",
  },
  {
    issue: "Friends cannot connect to your IP",
    fix: "Ensure everyone is in the same Radmin VPN room, or forward UDP 27015 and allow cs2.exe in Windows Firewall.",
  },
];

export default function HostTutorialPage() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mode, setMode] = useState<"logs" | "console">("logs");

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const batScript = `@echo off
set INGEST_URL=${origin}/api/ingest/cs2
set INGEST_TOKEN=paste-your-token-from-host-tokens-page
set CS2_MODE=${mode}
set CS2_GAME_DIR=C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo
node "%~dp0cs2-watcher.mjs"
pause`;

  function copy(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  function downloadFile(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">
            Host Guide &amp; Auto-Log Setup
          </h1>
          <p className="text-xs text-base-content/60">
            One-time setup for whoever hosts CS2 game night, plus console commands and the automatic log watcher script.
          </p>
        </div>
        <Link href="/admin/tokens" className="btn btn-sm btn-primary">
          Get Host Token
        </Link>
      </div>

      {/* CS2 Path Reference */}
      <div className="rounded border border-base-300 bg-base-100 p-4 text-xs space-y-1.5">
        <p className="font-semibold uppercase tracking-wider text-base-content/65">
          CS2 Directory Path (Note: game\csgo, not old \csgo)
        </p>
        <p className="font-mono text-base-content/85">
          Windows: C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\
        </p>
        <p className="font-mono text-base-content/65">
          Linux: ~/.local/share/Steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/
        </p>
      </div>

      {/* Step-by-Step Setup */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
          One-Time Host Setup
        </h2>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Step 1: Networking & Launch Options */}
          <div className="rounded border border-base-300 bg-base-100 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold">1. Networking</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-base-content/75">
                <li>
                  <span className="font-semibold text-base-content">Radmin VPN (easiest):</span>{" "}
                  Everyone joins the same private network. Friends run{" "}
                  <code className="font-mono">connect YOUR_RADMIN_IP:27015</code>.
                </li>
                <li>
                  <span className="font-semibold text-base-content">Port forwarding:</span>{" "}
                  Forward <code className="font-mono">UDP 27015</code> to your PC and allow CS2 in Windows Firewall.
                </li>
              </ul>
            </div>

            <div className="border-t border-base-300 pt-3">
              <h3 className="text-sm font-bold">2. Steam Launch Options (Log Fallback)</h3>
              <p className="mt-1 text-xs text-base-content/65">
                Steam Library → Right-click Counter-Strike 2 → Properties → General → Launch Options:
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-sm border border-base-300 bg-base-200 px-3 py-2">
                <code className="font-mono text-xs">-condebug -conclearlog</code>
                <button
                  type="button"
                  onClick={() => copy("-condebug -conclearlog", "launch")}
                  className="btn btn-xs btn-ghost"
                >
                  {copiedKey === "launch" ? (
                    <Check className="h-3.5 w-3.5 stroke-[1.75]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 stroke-[1.75]" />
                  )}
                  {copiedKey === "launch" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div className="border-t border-base-300 pt-3">
              <h3 className="text-sm font-bold">3. Game-Night Flow</h3>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-base-content/75">
                <li>Split teams on Standings and finish the Map Veto room.</li>
                <li>Double-click <code className="font-mono">start-cs2-watcher.bat</code> and keep the terminal open.</li>
                <li>In CS2, go to <span className="font-semibold text-base-content">Play → Practice → Competitive</span> (Training/Practice mode) and launch any map.</li>
                <li>Open console (<code className="font-mono">~</code>) and run <code className="font-mono">exec mix</code>, then <code className="font-mono">changelevel de_...</code>.</li>
                <li>Have friends run <code className="font-mono">connect YOUR_IP:27015</code>, join teams, then run <code className="font-mono">mp_restartgame 1</code> to start clean.</li>
                <li>After Game Over, open <Link href="/matches" className="underline">Matches</Link> and click Confirm to award Rank Points.</li>
              </ol>
            </div>
          </div>

          {/* Step 2: mix.cfg */}
          <div className="flex flex-col rounded border border-base-300 bg-base-100 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">mix.cfg (Avoid Console Paste Limit)</h3>
                <p className="text-[11px] text-base-content/60">
                  Save inside <code className="font-mono">game\csgo\cfg\mix.cfg</code> (not <code className="font-mono">.cfg.txt</code>), then type <code className="font-mono">exec mix</code> in console.
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => copy(MIX_CFG, "mix")}
                  className="btn btn-xs btn-outline"
                >
                  {copiedKey === "mix" ? (
                    <Check className="h-3.5 w-3.5 stroke-[1.75]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 stroke-[1.75]" />
                  )}
                  {copiedKey === "mix" ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile("mix.cfg", MIX_CFG)}
                  className="btn btn-xs btn-neutral"
                >
                  <Download className="h-3.5 w-3.5 stroke-[1.75]" />
                  Download
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-x-auto rounded-sm border border-base-300 bg-base-200 p-3 font-mono text-[11px] leading-relaxed text-base-content/85">
              {MIX_CFG}
            </pre>
          </div>
        </div>
      </section>

      {/* Automatic Log Watcher Scripts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
            Automatic Log Watcher (Requires Node.js 22+)
          </h2>
          <span className="text-xs text-base-content/55">
            Save both files in <code className="font-mono">C:\cs2-sync\</code>
          </span>
        </div>

        {/* start-cs2-watcher.bat */}
        <div className="rounded border border-base-300 bg-base-100 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">start-cs2-watcher.bat</h3>
              <p className="text-[11px] text-base-content/60">
                Paste your token from <Link href="/admin/tokens" className="underline">Host Tokens</Link>, then double-click to start syncing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="join">
                <button
                  type="button"
                  onClick={() => setMode("logs")}
                  className={`btn btn-xs join-item ${
                    mode === "logs" ? "btn-primary" : "btn-neutral"
                  }`}
                >
                  Mode: logs
                </button>
                <button
                  type="button"
                  onClick={() => setMode("console")}
                  className={`btn btn-xs join-item ${
                    mode === "console" ? "btn-primary" : "btn-neutral"
                  }`}
                >
                  Mode: console
                </button>
              </div>
              <button
                type="button"
                onClick={() => copy(batScript, "bat")}
                className="btn btn-xs btn-outline"
              >
                {copiedKey === "bat" ? (
                  <Check className="h-3.5 w-3.5 stroke-[1.75]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 stroke-[1.75]" />
                )}
                {copiedKey === "bat" ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => downloadFile("start-cs2-watcher.bat", batScript)}
                className="btn btn-xs btn-neutral"
              >
                <Download className="h-3.5 w-3.5 stroke-[1.75]" />
                Download
              </button>
            </div>
          </div>
          <pre className="overflow-x-auto rounded-sm border border-base-300 bg-base-200 p-3 font-mono text-[11px] leading-relaxed text-base-content/85">
            {batScript}
          </pre>
        </div>

        {/* cs2-watcher.mjs */}
        <div className="rounded border border-base-300 bg-base-100 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">cs2-watcher.mjs</h3>
              <p className="text-[11px] text-base-content/60">
                Zero-dependency watcher. Polls every 2s, tracks UTF-8 byte offsets safely, handles <code className="font-mono">-conclearlog</code> resets, and retries without duplicating lines.
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => copy(WATCHER_SCRIPT, "watcher")}
                className="btn btn-xs btn-outline"
              >
                {copiedKey === "watcher" ? (
                  <Check className="h-3.5 w-3.5 stroke-[1.75]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 stroke-[1.75]" />
                )}
                {copiedKey === "watcher" ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => downloadFile("cs2-watcher.mjs", WATCHER_SCRIPT)}
                className="btn btn-xs btn-neutral"
              >
                <Download className="h-3.5 w-3.5 stroke-[1.75]" />
                Download
              </button>
            </div>
          </div>
          <pre className="max-h-72 overflow-auto rounded-sm border border-base-300 bg-base-200 p-3 font-mono text-[11px] leading-relaxed text-base-content/80">
            {WATCHER_SCRIPT}
          </pre>
        </div>
      </section>

      {/* Console Commands Cheat Sheet */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
          Useful CS2 Host Console Commands
        </h2>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {COMMAND_GROUPS.map((group) => (
            <div
              key={group.title}
              className="overflow-hidden rounded border border-base-300 bg-base-100"
            >
              <div className="border-b border-base-300 px-4 py-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/75">
                  {group.title}
                </h3>
              </div>
              <div className="divide-y divide-base-300/60">
                {group.commands.map((item) => (
                  <div
                    key={item.cmd}
                    className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <code className="block break-all font-mono font-semibold text-base-content">
                        {item.cmd}
                      </code>
                      <p className="mt-0.5 text-[11px] text-base-content/60">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(item.cmd, item.cmd)}
                      className="btn btn-xs btn-ghost shrink-0"
                      title="Copy command"
                    >
                      {copiedKey === item.cmd ? (
                        <Check className="h-3.5 w-3.5 stroke-[1.75] text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 stroke-[1.75]" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Troubleshooting */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
          Troubleshooting
        </h2>
        <div className="overflow-hidden rounded border border-base-300 bg-base-100">
          <table className="table table-xs">
            <thead>
              <tr className="border-b border-base-300 text-[10px] uppercase text-base-content/55">
                <th>Problem</th>
                <th>Fix</th>
              </tr>
            </thead>
            <tbody>
              {TROUBLESHOOTING.map((t) => (
                <tr key={t.issue} className="border-b border-base-300/60 last:border-b-0">
                  <td className="font-medium">{t.issue}</td>
                  <td className="text-base-content/75">{t.fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
