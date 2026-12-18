import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();
  const res = db
    .prepare(
      `UPDATE cs2_ingest_tokens SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND revoked_at IS NULL`
    )
    .run(id);

  if (res.changes === 0) {
    return NextResponse.json(
      { error: "Token not found or already revoked." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
