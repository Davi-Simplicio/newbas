import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDefaultGame, runInTransaction } from "@/lib/db";
import {
  confirmMatchAndApplyRatings,
  getMatchById,
  ingestParsedLinesIntoMatch,
  listMatches,
} from "@/lib/queries";

export async function GET() {
  try {
    const matches = listMatches(50);
    return NextResponse.json({ matches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load matches" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Option 1: Drag-and-drop .log / console.log upload
    if (body.mode === "log_upload" && typeof body.logText === "string") {
      const lines = body.logText.split(/\r?\n/).filter((l: string) => l.trim());
      if (lines.length === 0) {
        return NextResponse.json(
          { error: "Uploaded log file is empty." },
          { status: 400 }
        );
      }

      const result = ingestParsedLinesIntoMatch({
        lines,
        source: "log_upload",
        forceNewMatch: true,
      });

      // Ensure uploaded logs default to pending_confirm so host can review & confirm
      const match = getMatchById(result.matchId);
      if (match && match.status === "live") {
        runInTransaction((db) => {
          db.prepare(`UPDATE matches SET status = 'pending_confirm' WHERE id = ?`).run(
            result.matchId
          );
        });
      }

      return NextResponse.json(
        { match: getMatchById(result.matchId), eventsParsed: result.eventsParsed },
        { status: 201 }
      );
    }

    // Option 2: Manual scoreboard entry
    const mapName = body.map_name ? String(body.map_name).trim() : null;
    const teamAScore = Number(body.team_a_score ?? 0);
    const teamBScore = Number(body.team_b_score ?? 0);
    const vetoRoomCode = body.veto_room_code ? String(body.veto_room_code) : null;
    const autoConfirm = Boolean(body.auto_confirm);

    const participants: Array<{
      player_id: string;
      team: "A" | "B";
      kills?: number;
      deaths?: number;
      assists?: number;
      damage?: number;
      headshots?: number;
      flash_assists?: number;
      play_weight?: number;
    }> = Array.isArray(body.participants) ? body.participants : [];

    const teamA = participants.filter((p) => p.team === "A");
    const teamB = participants.filter((p) => p.team === "B");

    if (teamA.length === 0 || teamB.length === 0) {
      return NextResponse.json(
        { error: "Both Team A and Team B must have at least one player." },
        { status: 400 }
      );
    }

    const game = getDefaultGame();
    const matchId = `m_${crypto.randomUUID().slice(0, 12)}`;

    runInTransaction((db) => {
      db.prepare(
        `INSERT INTO matches (id, game_id, veto_room_code, map_name, team_a_score, team_b_score, source, status)
         VALUES (?, ?, ?, ?, ?, ?, 'manual', 'pending_confirm')`
      ).run(matchId, game.id, vetoRoomCode, mapName, teamAScore, teamBScore);

      const insertPart = db.prepare(
        `INSERT INTO match_participants (match_id, player_id, team, kills, deaths, assists, damage, headshots, flash_assists, play_weight)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const p of participants) {
        insertPart.run(
          matchId,
          p.player_id,
          p.team,
          Number(p.kills ?? 0),
          Number(p.deaths ?? 0),
          Number(p.assists ?? 0),
          Number(p.damage ?? 0),
          Number(p.headshots ?? 0),
          Number(p.flash_assists ?? 0),
          Number(p.play_weight ?? 1.0)
        );
      }
    });

    if (autoConfirm) {
      const confirmed = confirmMatchAndApplyRatings(matchId);
      return NextResponse.json({ match: confirmed.match }, { status: 201 });
    }

    return NextResponse.json({ match: getMatchById(matchId) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create match" },
      { status: 400 }
    );
  }
}
