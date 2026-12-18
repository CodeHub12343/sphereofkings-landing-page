import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { fetchInquiry, hasPersona, mapStatus } from "@/lib/verification/persona";
import { applyOutcome } from "@/lib/verification/service";
import { listVerifications } from "@/lib/db/collections/trust";

export const runtime = "nodejs";

/* Admin-triggered reconcile: re-pulls every in-flight inquiry from
 * Persona and re-applies the outcome. This is the safety net for a
 * webhook that was lost while the site was down. */
export async function POST() {
  const jar = await cookies();
  const admin = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!admin) return NextResponse.json({ error: "admin only" }, { status: 403 });
  if (!hasPersona()) {
    return NextResponse.json({ error: "Persona is not configured" }, { status: 503 });
  }

  const pending = [
    ...(await listVerifications("pending")),
    ...(await listVerifications("processing")),
    ...(await listVerifications("needs-review")),
  ];

  let updated = 0;
  for (const row of pending) {
    if (!row.inquiryId) continue;
    const inquiry = await fetchInquiry(row.inquiryId);
    if (!inquiry) continue;
    const status = mapStatus(inquiry.rawStatus);
    if (status === row.status) continue;
    await applyOutcome(
      { verificationId: row.id },
      { status, reason: inquiry.declineReason, derived: inquiry.derived, adminId: admin.id },
    );
    updated += 1;
  }
  return NextResponse.json({ ok: true, checked: pending.length, updated });
}
