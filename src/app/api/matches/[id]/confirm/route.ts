import { NextResponse } from "next/server";
import { confirmMatchAndApplyRatings } from "@/lib/queries";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = confirmMatchAndApplyRatings(id);
    return NextResponse.json({
      ok: true,
      alreadyFinalized: result.alreadyFinalized,
      match: result.match,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to confirm match";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("not found") ? 404 : 400 }
    );
  }
}
