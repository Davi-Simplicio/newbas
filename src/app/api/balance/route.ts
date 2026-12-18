import { NextResponse } from "next/server";
import { evaluateBalancedSplits } from "@/lib/balancer";
import { getRecentTeammatePairs, listPlayersWithStats } from "@/lib/queries";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const playerIds: string[] = Array.isArray(body.playerIds) ? body.playerIds : [];
    const avoidRepeats = body.avoidRepeats !== false;

    if (playerIds.length < 2 || playerIds.length > 14) {
      return NextResponse.json(
        { error: "Select between 2 and 14 players (e.g. 5v5, 5v4, 4v4, 4v3)." },
        { status: 400 }
      );
    }

    const allPlayers = listPlayersWithStats(true);
    const byId = new Map(allPlayers.map((p) => [p.id, p]));
    const candidates = playerIds
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        mu: p.mu,
        sigma: p.sigma,
      }));

    if (candidates.length !== playerIds.length) {
      return NextResponse.json(
        { error: "One or more selected players were not found." },
        { status: 400 }
      );
    }

    const recentPairs = avoidRepeats ? getRecentTeammatePairs(2) : [];
    const splits = evaluateBalancedSplits(candidates, recentPairs, {
      topN: 3,
      repeatPenalty: avoidRepeats ? 0.015 : 0,
    });

    return NextResponse.json({ splits });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to balance teams" },
      { status: 400 }
    );
  }
}
