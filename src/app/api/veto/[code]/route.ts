import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getVetoRoomByCode } from "@/lib/queries";
import { applyVetoAction, createInitialVetoState } from "@/lib/veto-logic";
import { publishVetoUpdate } from "@/lib/veto-bus";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const room = getVetoRoomByCode(code);
  if (!room) {
    return NextResponse.json({ error: "Veto room not found." }, { status: 404 });
  }
  return NextResponse.json({ room });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const room = getVetoRoomByCode(code);
    if (!room) {
      return NextResponse.json({ error: "Veto room not found." }, { status: 404 });
    }

    const body = await req.json();
    const db = getDb();

    if (body.action === "reset") {
      const resetState = createInitialVetoState(
        room.mode,
        room.state.poolName,
        room.state.teamAIds,
        room.state.teamBIds
      );
      db.prepare(
        `UPDATE veto_rooms SET state_json = ?, decider_map = NULL WHERE code = ?`
      ).run(JSON.stringify(resetState), code);

      const updated = getVetoRoomByCode(code)!;
      publishVetoUpdate(updated);
      return NextResponse.json({ room: updated });
    }

    const mapSlug = String(body.mapSlug ?? "").trim();
    const actorPlayerId = body.actorPlayerId ? String(body.actorPlayerId) : null;
    const actorName = body.actorName ? String(body.actorName) : undefined;

    // Captain authorization check if captains are assigned
    const expectedCaptainId =
      room.state.turnTeam === "A" ? room.captain_a_id : room.captain_b_id;

    if (expectedCaptainId && actorPlayerId !== expectedCaptainId && !body.forceHost) {
      return NextResponse.json(
        {
          error: `Only Team ${room.state.turnTeam}'s captain can make this ${room.state.turnAction}.`,
        },
        { status: 403 }
      );
    }

    const { state: nextState, deciderMap } = applyVetoAction(
      room.mode,
      room.map_pool,
      room.state,
      mapSlug,
      actorName
    );

    db.prepare(
      `UPDATE veto_rooms SET state_json = ?, decider_map = ? WHERE code = ?`
    ).run(JSON.stringify(nextState), deciderMap, code);

    const updated = getVetoRoomByCode(code)!;
    publishVetoUpdate(updated);

    return NextResponse.json({ room: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to apply veto action" },
      { status: 400 }
    );
  }
}
