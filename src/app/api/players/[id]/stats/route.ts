import { NextResponse } from "next/server";
import { getPlayerProfileStats } from "@/lib/queries";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const mapFilter = searchParams.get("map");

  const profile = getPlayerProfileStats(id, mapFilter);
  if (!profile) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  return NextResponse.json({ profile });
}
