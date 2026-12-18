import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";

const ADMIN_COOKIE_NAME = "gghub_admin_session";

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "gghub";
}

function computeAdminSessionToken(): string {
  return crypto
    .createHmac("sha256", "gghub-local-admin-v1")
    .update(getAdminPassword())
    .digest("hex");
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = Buffer.from(getAdminPassword(), "utf8");
  const actual = Buffer.from(candidate, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return false;
  const expected = Buffer.from(computeAdminSessionToken(), "utf8");
  const actual = Buffer.from(token, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function setAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_COOKIE_NAME, computeAdminSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE_NAME);
}

export function hashIngestToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateRawIngestToken(): string {
  return `gghub_${crypto.randomBytes(24).toString("base64url")}`;
}

export interface VerifiedIngestToken {
  id: string;
  label: string;
  owner_player_id: string | null;
}

/**
 * Verifies a Bearer token against non-revoked rows in cs2_ingest_tokens
 * using SHA-256 + crypto.timingSafeEqual.
 */
export function verifyIngestToken(rawToken: string | null | undefined): VerifiedIngestToken | null {
  if (!rawToken) return null;
  const candidateHash = Buffer.from(hashIngestToken(rawToken.trim()), "hex");

  const db = getDb();
  const rows = db
    .prepare(
      "SELECT id, label, owner_player_id, token_hash FROM cs2_ingest_tokens WHERE revoked_at IS NULL"
    )
    .all() as Array<{
    id: string;
    label: string;
    owner_player_id: string | null;
    token_hash: string;
  }>;

  for (const row of rows) {
    const storedHash = Buffer.from(row.token_hash, "hex");
    if (
      storedHash.length === candidateHash.length &&
      crypto.timingSafeEqual(storedHash, candidateHash)
    ) {
      return {
        id: row.id,
        label: row.label,
        owner_player_id: row.owner_player_id,
      };
    }
  }

  return null;
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
