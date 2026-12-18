import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { purgeExpiredVideoSessions } from "@/lib/db/collections/trust";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { METADATA_RETENTION_DAYS } from "@/lib/video/policy";

export const runtime = "nodejs";

/* Call-metadata retention — ADR-0007 and child-safety.md §5.
 *
 * No media is ever recorded, but the platform does keep who called
 * whom, when, for how long, and how it ended. §5 is data minimisation,
 * so that has an expiry: METADATA_RETENTION_DAYS. Sessions attached to
 * a moderation report are kept regardless — evidence outlives the
 * window.
 *
 * Deliberately a request and not a background timer: a retention job
 * that deletes on its own schedule with nobody watching is how a
 * retention promise quietly becomes a lie in either direction. Run it
 * from the admin trust page, or on a cron that calls this endpoint with
 * an admin session, and every run is audited.
 *
 * GET reports what would go without deleting anything.
 */

async function requireAdmin() {
  const jar = await cookies();
  return readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
}

function cutoff(): string {
  return new Date(Date.now() - METADATA_RETENTION_DAYS * 86_400_000).toISOString();
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "admin only" }, { status: 403 });
  return NextResponse.json({
    retentionDays: METADATA_RETENTION_DAYS,
    cutoff: cutoff(),
    note: "POST to this endpoint to purge. Sessions attached to a report are never purged.",
  });
}

export async function POST() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "admin only" }, { status: 403 });

  const before = cutoff();
  const purged = await purgeExpiredVideoSessions(before);

  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "video.retention-purge",
    target: { collection: "videoSessions", id: "retention" },
    summary: `Purged ${purged} video session record${purged === 1 ? "" : "s"} older than ${METADATA_RETENTION_DAYS} days`,
    details: { retentionDays: METADATA_RETENTION_DAYS, cutoff: before, purged },
  }).catch(() => {});

  return NextResponse.json({ ok: true, purged, retentionDays: METADATA_RETENTION_DAYS, cutoff: before });
}
