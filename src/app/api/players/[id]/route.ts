import { NextResponse } from "next/server";
import { getDb, getDefaultGame, runInTransaction } from "@/lib/db";
import { listPlayersWithStats } from "@/lib/queries";
import { normalizeSteamId64 } from "@/lib/cs2-parser";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const game = getDefaultGame();

    runInTransaction((db) => {
      const existing = db.prepare(`SELECT id FROM players WHERE id = ?`).get(id);
      if (!existing) {
        throw new Error("Player not found.");
      }

      if (typeof body.nickname === "string" && body.nickname.trim()) {
        db.prepare(`UPDATE players SET nickname = ? WHERE id = ?`).run(
          body.nickname.trim(),
          id
        );
      }

      if (body.steam_id64 !== undefined) {
        const raw = body.steam_id64 ? String(body.steam_id64).trim() : "";
        const normalized = raw ? normalizeSteamId64(raw) ?? raw : null;
        db.prepare(`UPDATE players SET steam_id64 = ? WHERE id = ?`).run(
          normalized,
          id
        );
      }

      if (body.discord_id !== undefined) {
        const val = body.discord_id ? String(body.discord_id).trim() : null;
        db.prepare(`UPDATE players SET discord_id = ? WHERE id = ?`).run(val, id);
      }

      if (typeof body.is_active === "boolean") {
        db.prepare(`UPDATE players SET is_active = ? WHERE id = ?`).run(
          body.is_active ? 1 : 0,
          id
        );
      }

      if (
        typeof body.mu === "number" ||
        typeof body.sigma === "number" ||
        typeof body.points === "number"
      ) {
        const current = db
          .prepare(
            `SELECT mu, sigma, points, matches_played FROM player_ratings WHERE player_id = ? AND game_id = ?`
          )
          .get(id, game.id) as
          | { mu: number; sigma: number; points: number; matches_played: number }
          | undefined;

        const nextMu = typeof body.mu === "number" ? body.mu : current?.mu ?? 25.0;
        const nextSigma =
          typeof body.sigma === "number" ? body.sigma : current?.sigma ?? 8.333;
        const nextPoints =
          typeof body.points === "number"
            ? Math.max(0, Math.round(body.points))
            : current?.points ?? 1000;

        db.prepare(
          `INSERT INTO player_ratings (player_id, game_id, mu, sigma, points, matches_played)
           VALUES (?, ?, ?, ?, ?, 0)
           ON CONFLICT(player_id, game_id) DO UPDATE SET
             mu = excluded.mu,
             sigma = excluded.sigma,
             points = excluded.points`
        ).run(id, game.id, nextMu, nextSigma, nextPoints);
      }
    });

    const players = listPlayersWithStats(true);
    const updated = players.find((p) => p.id === id);
    return NextResponse.json({ player: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update player";
    const status = msg.includes("not found") ? 404 : msg.includes("UNIQUE") ? 409 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const res = db.prepare(`DELETE FROM players WHERE id = ?`).run(id);
    if (res.changes === 0) {
      return NextResponse.json({ error: "Player not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete player" },
      { status: 500 }
    );
  }
}
