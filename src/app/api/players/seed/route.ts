import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDefaultGame, runInTransaction } from "@/lib/db";
import { listPlayersWithStats } from "@/lib/queries";

const DEMO_PLAYERS = [
  { nickname: "Kaze", steam_id64: "76561198000000001", mu: 32.0, sigma: 7.2, points: 1520 },
  { nickname: "Vortex", steam_id64: "76561198000000002", mu: 31.2, sigma: 7.4, points: 1460 },
  { nickname: "Breno", steam_id64: "76561198000000003", mu: 28.5, sigma: 7.8, points: 1410 },
  { nickname: "NikoBR", steam_id64: "76561198000000004", mu: 27.0, sigma: 8.0, points: 1290 },
  { nickname: "Davi", steam_id64: "76561198000000005", mu: 25.5, sigma: 8.1, points: 1180 },
  { nickname: "Lucas", steam_id64: "76561198000000006", mu: 24.8, sigma: 8.2, points: 1110 },
  { nickname: "Matheus", steam_id64: "76561198000000007", mu: 23.0, sigma: 8.3, points: 1030 },
  { nickname: "Pedro", steam_id64: "76561198000000008", mu: 21.5, sigma: 8.333, points: 940 },
  { nickname: "Rafa", steam_id64: "76561198000000009", mu: 19.5, sigma: 8.333, points: 860 },
  { nickname: "Tico", steam_id64: "76561198000000010", mu: 18.0, sigma: 8.333, points: 790 },
];

export async function POST() {
  try {
    const game = getDefaultGame();
    let inserted = 0;

    runInTransaction((db) => {
      const checkStmt = db.prepare(`SELECT id FROM players WHERE steam_id64 = ?`);
      const insertPlayer = db.prepare(
        `INSERT INTO players (id, nickname, steam_id64, is_active) VALUES (?, ?, ?, 1)`
      );
      const insertRating = db.prepare(
        `INSERT INTO player_ratings (player_id, game_id, mu, sigma, points, matches_played) VALUES (?, ?, ?, ?, ?, 0)`
      );

      for (const p of DEMO_PLAYERS) {
        if (checkStmt.get(p.steam_id64)) continue;
        const id = crypto.randomUUID();
        insertPlayer.run(id, p.nickname, p.steam_id64);
        insertRating.run(id, game.id, p.mu, p.sigma, p.points);
        inserted++;
      }
    });

    return NextResponse.json({
      ok: true,
      inserted,
      players: listPlayersWithStats(true),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to seed players" },
      { status: 500 }
    );
  }
}
