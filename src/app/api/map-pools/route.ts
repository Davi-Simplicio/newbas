import { NextResponse } from "next/server";
import { getMapPools } from "@/lib/map-pools";

export async function GET() {
  return NextResponse.json({ mapPools: getMapPools() });
}
