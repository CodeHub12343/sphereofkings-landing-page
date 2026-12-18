import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { hasMongo } from "@/lib/db/mongo";
import { recordAuditEvent } from "@/lib/db/collections/audit";

export const runtime = "nodejs";

/**
 * Create every index the platform relies on, in one call.
 *
 * Index creation is also done lazily at the call sites that need it, but
 * a lazy path only runs once someone exercises that feature — which is
 * how a uniqueness constraint ends up missing on the day it matters.
 * Run this once after a deploy that adds collections:
 *
 *   curl -X POST https://site/api/admin/ensure-indexes -b "<admin cookie>"
 *
 * Mongo's createIndex is idempotent, so this is safe to repeat.
 */
export async function POST() {
  const jar = await cookies();
  const admin = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!admin) return NextResponse.json({ error: "admin only" }, { status: 403 });
  if (!hasMongo()) {
    return NextResponse.json({ error: "MONGODB_URI is not configured" }, { status: 503 });
  }

  const steps: Array<{ name: string; run: () => Promise<void> }> = [
    { name: "players", run: async () => (await import("@/lib/db/collections/players")).ensurePlayerIndexes() },
    { name: "matches", run: async () => (await import("@/lib/db/collections/matches")).ensureMatchIndexes() },
    { name: "safety", run: async () => (await import("@/lib/db/collections/safety")).ensureSafetyIndexes() },
    { name: "tournaments", run: async () => (await import("@/lib/db/collections/tournaments")).ensureTournamentIndexes() },
    { name: "trust", run: async () => (await import("@/lib/db/collections/trust")).ensureTrustIndexes() },
    { name: "sphereSolves", run: async () => (await import("@/lib/db/collections/sphere-solves")).ensureSphereSolveIndexes() },
    { name: "entitlements", run: async () => (await import("@/lib/db/collections/entitlements")).ensureEntitlementIndexes() },
    { name: "merchOrders", run: async () => (await import("@/lib/db/collections/merch-orders")).ensureMerchIndexes() },
  ];

  const results: Array<{ name: string; ok: boolean; error?: string }> = [];
  for (const step of steps) {
    try {
      await step.run();
      results.push({ name: step.name, ok: true });
    } catch (err) {
      results.push({
        name: step.name,
        ok: false,
        error: err instanceof Error ? err.message : "unknown error",
      });
    }
  }

  const failed = results.filter((r) => !r.ok);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "admin.ensureIndexes",
    target: { collection: "system", id: "indexes" },
    summary: `Index bootstrap run — ${results.length - failed.length}/${results.length} succeeded`,
    details: { failed: failed.map((f) => `${f.name}: ${f.error}`) },
  }).catch(() => {});

  return NextResponse.json({ ok: failed.length === 0, results }, {
    status: failed.length === 0 ? 200 : 207,
  });
}
