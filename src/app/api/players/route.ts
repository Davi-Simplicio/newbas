import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, getDefaultGame, runInTransaction } from "@/lib/db";
import { listPlayersWithStats } from "@/lib/queries";
import { SEED_TIERS } from "@/lib/balancer";
import { normalizeSteamId64 } from "@/lib/cs2-parser";
import { getSeedPointsForTier } from "@/lib/ranks";

export async function GET() {
  try {
    const players = listPlayersWithStats(true);
    return NextResponse.json({ players });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load players" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const nickname = String(body.nickname ?? "").trim();
    if (!nickname) {
      return NextResponse.json({ error: "Nickname is required." }, { status: 400 });
    }

    const rawSteam = body.steam_id64 ? String(body.steam_id64).trim() : "";
    const steamId64 = rawSteam ? normalizeSteamId64(rawSteam) ?? rawSteam : null;
    const discordId = body.discord_id ? String(body.discord_id).trim() : null;

    const tier = body.seed_tier as keyof typeof SEED_TIERS | undefined;
    const mu =
      typeof body.mu === "number"
        ? body.mu
        : tier && SEED_TIERS[tier]
          ? SEED_TIERS[tier].mu
          : 25.0;
    const sigma =
      typeof body.sigma === "number"
        ? body.sigma
        : tier && SEED_TIERS[tier]
          ? SEED_TIERS[tier].sigma
          : 8.333;
    const points =
      typeof body.points === "number"
        ? Math.max(0, Math.round(body.points))
        : getSeedPointsForTier(tier);

    const game = getDefaultGame();
    const playerId = crypto.randomUUID();

    runInTransaction((db) => {
      db.prepare(
        `INSERT INTO players (id, nickname, steam_id64, discord_id, is_active) VALUES (?, ?, ?, ?, 1)`
      ).run(playerId, nickname, steamId64, discordId);

      db.prepare(
        `INSERT INTO player_ratings (player_id, game_id, mu, sigma, points, matches_played) VALUES (?, ?, ?, ?, ?, 0)`
      ).run(playerId, game.id, mu, sigma, points);
    });

    const players = listPlayersWithStats(true);
    const created = players.find((p) => p.id === playerId);
    return NextResponse.json({ player: created }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create player";
    const status = msg.includes("UNIQUE") ? 409 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
