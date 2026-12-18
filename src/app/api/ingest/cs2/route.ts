import { NextResponse } from "next/server";
import { extractBearerToken, verifyIngestToken } from "@/lib/auth";
import { runInTransaction } from "@/lib/db";
import { ingestParsedLinesIntoMatch } from "@/lib/queries";

export async function POST(req: Request) {
  try {
    const rawToken = extractBearerToken(req.headers.get("authorization"));
    const token = verifyIngestToken(rawToken);
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "Invalid or revoked ingest token." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const idempotencyKey = String(body.idempotencyKey ?? "").trim();
    const sessionId = String(body.sessionId ?? "").trim();
    const source = body.source === "console" ? "console" : "logs";
    const fileName = String(body.fileName ?? "unknown.log").trim();
    const startOffset = Number(body.startOffset ?? 0);
    const endOffset = Number(body.endOffset ?? 0);
    const lines: string[] = Array.isArray(body.lines)
      ? body.lines.map((l: unknown) => String(l))
      : [];

    if (!idempotencyKey || !sessionId) {
      return NextResponse.json(
        { ok: false, error: "idempotencyKey and sessionId are required." },
        { status: 400 }
      );
    }

    // Idempotency guard inside transaction
    const inserted = runInTransaction((db) => {
      const res = db
        .prepare(
          `INSERT OR IGNORE INTO ingest_chunks
             (idempotency_key, session_id, source, file_name, start_offset, end_offset, token_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          idempotencyKey,
          sessionId,
          source,
          fileName,
          startOffset,
          endOffset,
          token.id
        );
      return res.changes > 0;
    });

    if (!inserted) {
      return NextResponse.json({
        ok: true,
        accepted: 0,
        duplicate: true,
        matchId: null,
      });
    }

    if (lines.length === 0) {
      return NextResponse.json({
        ok: true,
        accepted: 0,
        duplicate: false,
        matchId: null,
      });
    }

    const result = ingestParsedLinesIntoMatch({
      lines,
      source: "watcher",
    });

    return NextResponse.json({
      ok: true,
      accepted: lines.length,
      eventsParsed: result.eventsParsed,
      duplicate: false,
      matchId: result.matchId,
      status: result.status,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Ingest error" },
      { status: 500 }
    );
  }
}
