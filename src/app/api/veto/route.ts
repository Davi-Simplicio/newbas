import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, getDefaultGame } from "@/lib/db";
import { getPoolByName } from "@/lib/map-pools";
import { getVetoRoomByCode, listRecentVetoRooms } from "@/lib/queries";
import { createInitialVetoState } from "@/lib/veto-logic";
import type { MapEntry, VetoMode } from "@/types/db";

export async function GET() {
  try {
    const rooms = listRecentVetoRooms(12);
    return NextResponse.json({ rooms });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load veto rooms" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const mode: VetoMode = body.mode === "premier" ? "premier" : "classic";
    const poolName: "active_duty" | "reserve" | "all" | "custom" =
      body.poolName === "reserve" ||
      body.poolName === "all" ||
      body.poolName === "custom"
        ? body.poolName
        : "active_duty";

    const mapPool: MapEntry[] =
      poolName === "custom" && Array.isArray(body.customMaps) && body.customMaps.length >= 2
        ? body.customMaps
        : getPoolByName(poolName === "custom" ? "active_duty" : poolName);

    if (mapPool.length < 2) {
      return NextResponse.json(
        { error: "Map pool must contain at least 2 maps." },
        { status: 400 }
      );
    }

    const captainAId = body.captainAId ? String(body.captainAId) : null;
    const captainBId = body.captainBId ? String(body.captainBId) : null;
    const teamAIds: string[] = Array.isArray(body.teamAIds) ? body.teamAIds : [];
    const teamBIds: string[] = Array.isArray(body.teamBIds) ? body.teamBIds : [];

    const code = crypto.randomBytes(3).toString("hex"); // 6-char slug like 'ab12cd'
    const game = getDefaultGame();
    const initialState = createInitialVetoState(mode, poolName, teamAIds, teamBIds);

    const db = getDb();
    db.prepare(
      `INSERT INTO veto_rooms (code, game_id, mode, map_pool_json, state_json, captain_a_id, captain_b_id, decider_map)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
    ).run(
      code,
      game.id,
      mode,
      JSON.stringify(mapPool),
      JSON.stringify(initialState),
      captainAId,
      captainBId
    );

    const room = getVetoRoomByCode(code);
    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create veto room" },
      { status: 500 }
    );
  }
}
