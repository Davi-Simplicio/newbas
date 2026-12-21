import parseCs2Line, { Team, type Entity, type PlayerEntity } from "cs2-log-parser";

const STEAM_ID64_BASE = 76561197960265728n;

/**
 * Converts CS2 SteamID3 (`[U:1:123456]`), legacy SteamID (`STEAM_1:0:61728`),
 * or raw SteamID64 string into a canonical 17-digit SteamID64 string.
 */
export function normalizeSteamId64(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{17}$/.test(trimmed)) return trimmed;

  const id3 = trimmed.match(/^\[U:1:(\d+)\]$/i);
  if (id3) {
    return (STEAM_ID64_BASE + BigInt(id3[1])).toString();
  }

  const legacy = trimmed.match(/^STEAM_\d:([01]):(\d+)$/i);
  if (legacy) {
    const y = BigInt(legacy[1]);
    const z = BigInt(legacy[2]);
    return (STEAM_ID64_BASE + z * 2n + y).toString();
  }

  return null;
}

export interface ParsedPlayerStats {
  steamId64: string;
  lastName: string;
  team: "A" | "B"; // A = CT, B = TERRORIST
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots: number;
  flashAssists: number;
}

export interface ParsedMatchSummary {
  mapName: string | null;
  matchStarted: boolean;
  gameOver: boolean;
  teamAScore: number;
  teamBScore: number;
  players: Record<string, ParsedPlayerStats>;
  eventsParsed: number;
}

function isPlayerEntity(entity: Entity | undefined): entity is PlayerEntity {
  return Boolean(entity && entity.type === "player");
}

function mapCsTeam(team: Team | undefined): "A" | "B" | null {
  if (team === Team.CounterTerrorists) return "A";
  if (team === Team.Terrorists) return "B";
  return null;
}

function ensurePlayer(
  map: Record<string, ParsedPlayerStats>,
  steamId64: string,
  name: string,
  team?: "A" | "B" | null
): ParsedPlayerStats {
  if (!map[steamId64]) {
    map[steamId64] = {
      steamId64,
      lastName: name || "Unknown",
      team: team ?? "A",
      kills: 0,
      deaths: 0,
      assists: 0,
      damage: 0,
      headshots: 0,
      flashAssists: 0,
    };
  } else {
    if (name) map[steamId64].lastName = name;
    if (team) map[steamId64].team = team;
  }
  return map[steamId64];
}

/**
 * Parses an array of CS2 server log lines (with or without leading "L " prefix)
 * using cs2-log-parser plus match lifecycle rules (Match_Start / Game Over).
 */
export function parseCs2LogLines(
  lines: string[],
  initialState?: Partial<ParsedMatchSummary>
): ParsedMatchSummary {
  const state: ParsedMatchSummary = {
    mapName: initialState?.mapName ?? null,
    matchStarted: initialState?.matchStarted ?? false,
    gameOver: initialState?.gameOver ?? false,
    teamAScore: initialState?.teamAScore ?? 0,
    teamBScore: initialState?.teamBScore ?? 0,
    players: initialState?.players ? { ...initialState.players } : {},
    eventsParsed: 0,
  };

  // Detect whether Match_Start appears in this batch so warmup spam is ignored
  const hasMatchStartInBatch = lines.some((l) =>
    /World triggered "Match_Start"/i.test(l)
  );
  let tracking = state.matchStarted || !hasMatchStartInBatch;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Strip optional leading "L " prefix so cs2-log-parser slices timestamps cleanly
    const normalized = trimmed.replace(/^L\s+/, "");

    // Lifecycle: Match_Start
    const matchStart = normalized.match(
      /World triggered "Match_Start" on "([^"]+)"/i
    );
    if (matchStart) {
      state.mapName = matchStart[1];
      state.matchStarted = true;
      state.gameOver = false;
      state.teamAScore = 0;
      state.teamBScore = 0;
      state.players = {};
      tracking = true;
      state.eventsParsed++;
      continue;
    }

    // Lifecycle: Loading map fallback
    const loadingMap = normalized.match(/Loading map "([^"]+)"/i);
    if (loadingMap && !state.mapName) {
      state.mapName = loadingMap[1];
      continue;
    }

    // Lifecycle: Game Over
    const gameOver = normalized.match(
      /Game Over:\s+\S+\s+\S+\s+(\S+)\s+score\s+(\d+):(\d+)/i
    );
    if (gameOver) {
      state.mapName = gameOver[1];
      state.teamAScore = Number(gameOver[2]);
      state.teamBScore = Number(gameOver[3]);
      state.gameOver = true;
      state.eventsParsed++;
      continue;
    }

    if (!tracking) continue;

    const isHttpFormat =
      /^\d{1,2}\/\d{1,2}\/\d{4}\s+-\s+\d{2}:\d{2}:\d{2}\.\d{3}\s+-\s+/.test(
        normalized
      );

    let event: ReturnType<typeof parseCs2Line> | null = null;
    try {
      event = parseCs2Line(normalized, {
        format: isHttpFormat ? "http" : "file",
      });
    } catch {
      event = null;
    }

    if (!event) continue;
    state.eventsParsed++;

    switch (event.name) {
      case "killed": {
        const { attacker, victim, modifiers } = event.payload;
        if (isPlayerEntity(attacker)) {
          const p = ensurePlayer(
            state.players,
            attacker.steamId64,
            attacker.name,
            mapCsTeam(attacker.team)
          );
          if (!isPlayerEntity(victim) || attacker.steamId64 !== victim.steamId64) {
            p.kills += 1;
            if (Array.isArray(modifiers) && modifiers.includes("headshot")) {
              p.headshots += 1;
            }
          }
        }
        if (isPlayerEntity(victim)) {
          const p = ensurePlayer(
            state.players,
            victim.steamId64,
            victim.name,
            mapCsTeam(victim.team)
          );
          p.deaths += 1;
        }
        break;
      }

      case "assisted": {
        const { assistant, flashAssist } = event.payload;
        if (isPlayerEntity(assistant)) {
          const p = ensurePlayer(
            state.players,
            assistant.steamId64,
            assistant.name,
            mapCsTeam(assistant.team)
          );
          p.assists += 1;
          if (flashAssist) {
            p.flashAssists += 1;
          }
        }
        break;
      }

      case "attacked": {
        const { attacker, victim, damage } = event.payload;
        if (
          isPlayerEntity(attacker) &&
          isPlayerEntity(victim) &&
          attacker.steamId64 !== victim.steamId64 &&
          attacker.team !== victim.team &&
          damage > 0
        ) {
          const p = ensurePlayer(
            state.players,
            attacker.steamId64,
            attacker.name,
            mapCsTeam(attacker.team)
          );
          p.damage += damage;
        }
        break;
      }

      case "switched_team": {
        const { player, toTeam } = event.payload;
        if (isPlayerEntity(player)) {
          const mapped = mapCsTeam(toTeam);
          if (mapped) {
            ensurePlayer(state.players, player.steamId64, player.name, mapped);
          }
        }
        break;
      }

      case "scored": {
        const team = mapCsTeam(event.payload.team);
        if (team === "A") state.teamAScore = event.payload.score;
        if (team === "B") state.teamBScore = event.payload.score;
        break;
      }

      case "team_triggered": {
        if (typeof event.payload.ctScore === "number") {
          state.teamAScore = event.payload.ctScore;
        }
        if (typeof event.payload.tScore === "number") {
          state.teamBScore = event.payload.tScore;
        }
        break;
      }
    }
  }

  return state;
}
