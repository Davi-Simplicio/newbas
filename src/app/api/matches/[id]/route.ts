import { NextResponse } from "next/server";
import { getDb, runInTransaction } from "@/lib/db";
import { getMatchById } from "@/lib/queries";
import type { UnmatchedPlayerEntry } from "@/types/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const match = getMatchById(id);
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  return NextResponse.json({ match });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    runInTransaction((db) => {
      const existing = db
        .prepare(
          `SELECT id, ratings_applied, unmatched_players_json FROM matches WHERE id = ?`
        )
        .get(id) as
        | { id: string; ratings_applied: number; unmatched_players_json: string }
        | undefined;

      if (!existing) {
        throw new Error("Match not found.");
      }

      // Link an unmatched SteamID64 to an existing roster player
      if (body.linkSteamId64 && body.playerId) {
        const steamId64 = String(body.linkSteamId64).trim();
        const playerId = String(body.playerId).trim();

        const unmatched: UnmatchedPlayerEntry[] = JSON.parse(
          existing.unmatched_players_json || "[]"
        );
        const entry = unmatched.find((u) => u.steam_id64 === steamId64);
        if (!entry) {
          throw new Error("Unmatched SteamID64 entry not found on this match.");
        }

        // Save SteamID64 on the player profile so future logs map automatically
        db.prepare(`UPDATE players SET steam_id64 = ? WHERE id = ?`).run(
          steamId64,
          playerId
        );

        // Move stats into match_participants
        db.prepare(
          `INSERT INTO match_participants (match_id, player_id, team, kills, deaths, assists, damage, headshots, flash_assists, play_weight)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1.0)
           ON CONFLICT(match_id, player_id) DO UPDATE SET
             team = excluded.team,
             kills = match_participants.kills + excluded.kills,
             deaths = match_participants.deaths + excluded.deaths,
             assists = match_participants.assists + excluded.assists,
             damage = match_participants.damage + excluded.damage,
             headshots = match_participants.headshots + excluded.headshots,
             flash_assists = match_participants.flash_assists + excluded.flash_assists`
        ).run(
          id,
          playerId,
          entry.team,
          entry.kills,
          entry.deaths,
          entry.assists,
          entry.damage,
          entry.headshots ?? 0,
          entry.flash_assists ?? 0
        );

        const remaining = unmatched.filter((u) => u.steam_id64 !== steamId64);
        db.prepare(`UPDATE matches SET unmatched_players_json = ? WHERE id = ?`).run(
          JSON.stringify(remaining),
          id
        );
        return;
      }

      if (typeof body.map_name === "string") {
        db.prepare(`UPDATE matches SET map_name = ? WHERE id = ?`).run(
          body.map_name.trim() || null,
          id
        );
      }
      if (typeof body.team_a_score === "number") {
        db.prepare(`UPDATE matches SET team_a_score = ? WHERE id = ?`).run(
          body.team_a_score,
          id
        );
      }
      if (typeof body.team_b_score === "number") {
        db.prepare(`UPDATE matches SET team_b_score = ? WHERE id = ?`).run(
          body.team_b_score,
          id
        );
      }
      if (
        body.status === "live" ||
        body.status === "pending_confirm"
      ) {
        db.prepare(`UPDATE matches SET status = ? WHERE id = ?`).run(
          body.status,
          id
        );
      }
    });

    return NextResponse.json({ match: getMatchById(id) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update match";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("not found") ? 404 : 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const res = db.prepare(`DELETE FROM matches WHERE id = ?`).run(id);
    if (res.changes === 0) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete match" },
      { status: 500 }
    );
  }
}
