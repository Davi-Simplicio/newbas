import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Game, MapPools } from "@/types/db";

export const DEFAULT_CS2_MAP_POOLS: MapPools = {
  active_duty: [
    { slug: "de_ancient", name: "Ancient" },
    { slug: "de_anubis", name: "Anubis" },
    { slug: "de_cache", name: "Cache" },
    { slug: "de_dust2", name: "Dust II" },
    { slug: "de_inferno", name: "Inferno" },
    { slug: "de_mirage", name: "Mirage" },
    { slug: "de_nuke", name: "Nuke" },
  ],
  reserve: [
    { slug: "de_cbble", name: "Cobblestone" },
    { slug: "de_overpass", name: "Overpass" },
    { slug: "de_train", name: "Train" },
    { slug: "de_vertigo", name: "Vertigo" },
    { slug: "cs_office", name: "Office" },
    { slug: "cs_italy", name: "Italy" },
  ],
};

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  team_size INTEGER NOT NULL DEFAULT 5,
  map_pools_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  steam_id64 TEXT UNIQUE,
  discord_id TEXT UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS player_ratings (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  mu REAL NOT NULL DEFAULT 25.0,
  sigma REAL NOT NULL DEFAULT 8.333,
  points INTEGER NOT NULL DEFAULT 1000,
  matches_played INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, game_id)
);

CREATE TABLE IF NOT EXISTS veto_rooms (
  code TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES games(id),
  mode TEXT NOT NULL CHECK (mode IN ('classic', 'premier')),
  map_pool_json TEXT NOT NULL,
  state_json TEXT NOT NULL DEFAULT '{}',
  captain_a_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  captain_b_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  decider_map TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES games(id),
  veto_room_code TEXT REFERENCES veto_rooms(code) ON DELETE SET NULL,
  map_name TEXT,
  team_a_score INTEGER NOT NULL DEFAULT 0,
  team_b_score INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL CHECK (source IN ('manual', 'log_upload', 'watcher', 'http_stream', 'demo')),
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'pending_confirm', 'final')),
  ratings_applied INTEGER NOT NULL DEFAULT 0,
  raw_log_url TEXT,
  unmatched_players_json TEXT NOT NULL DEFAULT '[]',
  rating_deltas_json TEXT NOT NULL DEFAULT '[]',
  played_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS match_participants (
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team TEXT NOT NULL CHECK (team IN ('A', 'B')),
  kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  assists INTEGER NOT NULL DEFAULT 0,
  damage INTEGER NOT NULL DEFAULT 0,
  headshots INTEGER NOT NULL DEFAULT 0,
  flash_assists INTEGER NOT NULL DEFAULT 0,
  play_weight REAL NOT NULL DEFAULT 1.0,
  PRIMARY KEY (match_id, player_id)
);

CREATE TABLE IF NOT EXISTS cs2_ingest_tokens (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  owner_player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  token_hash TEXT UNIQUE NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS ingest_chunks (
  idempotency_key TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('logs', 'console')),
  file_name TEXT NOT NULL,
  start_offset INTEGER NOT NULL,
  end_offset INTEGER NOT NULL,
  token_id TEXT REFERENCES cs2_ingest_tokens(id) ON DELETE SET NULL,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
`;

declare global {
  // eslint-disable-next-line no-var
  var __ggHubDb: DatabaseSync | undefined;
}

export function getDb(): DatabaseSync {
  if (globalThis.__ggHubDb) {
    return globalThis.__ggHubDb;
  }

  const dbPath = process.env.GG_HUB_DB_PATH
    ? path.resolve(process.env.GG_HUB_DB_PATH)
    : path.join(process.cwd(), "data", "gg-hub.db");

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);

  // Safe migration for existing local DBs: add headshots & flash_assists if missing
  const mpCols = db
    .prepare("PRAGMA table_info(match_participants)")
    .all() as Array<{ name: string }>;
  const colNames = new Set(mpCols.map((c) => c.name));
  if (!colNames.has("headshots")) {
    db.exec("ALTER TABLE match_participants ADD COLUMN headshots INTEGER NOT NULL DEFAULT 0");
  }
  if (!colNames.has("flash_assists")) {
    db.exec("ALTER TABLE match_participants ADD COLUMN flash_assists INTEGER NOT NULL DEFAULT 0");
  }

  // Safe migration for player_ratings.points
  const prCols = db
    .prepare("PRAGMA table_info(player_ratings)")
    .all() as Array<{ name: string }>;
  const prColNames = new Set(prCols.map((c) => c.name));
  if (!prColNames.has("points")) {
    db.exec("ALTER TABLE player_ratings ADD COLUMN points INTEGER NOT NULL DEFAULT 1000");
    // Backfill existing players reasonably from their current mu
    db.exec("UPDATE player_ratings SET points = MAX(0, CAST(ROUND(1000 + (mu - 25.0) * 50.0) AS INTEGER))");
  }

  // Seed default CS2 game if missing
  const existing = db.prepare("SELECT id FROM games WHERE slug = ?").get("cs2") as
    | { id: string }
    | undefined;

  if (!existing) {
    db.prepare(
      "INSERT INTO games (id, slug, name, team_size, map_pools_json) VALUES (?, ?, ?, ?, ?)"
    ).run(
      crypto.randomUUID(),
      "cs2",
      "Counter-Strike 2",
      5,
      JSON.stringify(DEFAULT_CS2_MAP_POOLS)
    );
  }

  globalThis.__ggHubDb = db;
  return db;
}

export function getDefaultGame(): Game {
  const db = getDb();
  const row = db
    .prepare("SELECT id, slug, name, team_size, map_pools_json FROM games WHERE slug = ?")
    .get("cs2") as {
    id: string;
    slug: string;
    name: string;
    team_size: number;
    map_pools_json: string;
  };

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    team_size: row.team_size,
    map_pools: JSON.parse(row.map_pools_json) as MapPools,
  };
}

export function runInTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors if transaction already aborted
    }
    throw err;
  }
}
