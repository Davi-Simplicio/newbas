import { NextResponse } from "next/server";
import { verifyIngestToken } from "@/lib/auth";
import { ingestParsedLinesIntoMatch } from "@/lib/queries";

/**
 * Direct `logaddress_add_http` receiver.
 * CS2 sends raw text/plain POST requests and does not support custom auth headers,
 * so the secret token is passed in the URL path.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ secretToken: string }> }
) {
  try {
    const { secretToken } = await context.params;
    const token = verifyIngestToken(secretToken);
    if (!token) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const rawBody = await req.text();
    const lines = rawBody
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return new NextResponse("ok", { status: 200 });
    }

    ingestParsedLinesIntoMatch({
      lines,
      source: "http_stream",
    });

    return new NextResponse("ok", { status: 200 });
  } catch {
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
