import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  generateRawIngestToken,
  hashIngestToken,
  isAdminAuthenticated,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listIngestTokens } from "@/lib/queries";

export async function GET() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }
  return NextResponse.json({ tokens: listIngestTokens() });
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const label = String(body.label ?? "").trim();
    if (!label) {
      return NextResponse.json({ error: "Token label is required." }, { status: 400 });
    }

    const ownerPlayerId = body.owner_player_id ? String(body.owner_player_id) : null;
    const rawToken = generateRawIngestToken();
    const tokenHash = hashIngestToken(rawToken);
    const id = crypto.randomUUID();

    const db = getDb();
    db.prepare(
      `INSERT INTO cs2_ingest_tokens (id, label, owner_player_id, token_hash)
       VALUES (?, ?, ?, ?)`
    ).run(id, label, ownerPlayerId, tokenHash);

    return NextResponse.json(
      {
        id,
        label,
        rawToken, // Shown once!
        tokens: listIngestTokens(),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create token" },
      { status: 500 }
    );
  }
}
