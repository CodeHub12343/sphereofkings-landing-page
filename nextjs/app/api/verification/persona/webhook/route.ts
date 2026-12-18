import { NextResponse } from "next/server";
import {
  mapStatus, normalizeInquiry, verifyWebhookSignature,
} from "@/lib/verification/persona";
import { ageConsistencyFlag, applyOutcome } from "@/lib/verification/service";
import { recordAuditEvent } from "@/lib/db/collections/audit";

export const runtime = "nodejs";

/* Persona webhook receiver.
 *
 * Signature is verified against PERSONA_WEBHOOK_SECRET before the body
 * is parsed — an unsigned payload is never allowed to touch a trust
 * row. We answer 2xx for anything we have deliberately ignored so
 * Persona stops retrying, and 4xx only for a failed signature.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = verifyWebhookSignature(raw, req.headers.get("persona-signature"));
  if (!sig.ok) {
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "verification.webhook.rejected",
      target: { collection: "playerVerifications", id: "-" },
      summary: `Persona webhook rejected — ${sig.reason}`,
    }).catch(() => {});
    return NextResponse.json({ error: sig.reason }, { status: 400 });
  }

  let payload: {
    data?: {
      attributes?: {
        name?: string;
        payload?: { data?: { id?: string; attributes?: Record<string, unknown> } };
      };
    };
  };
  try { payload = JSON.parse(raw); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const eventName = payload.data?.attributes?.name ?? "";
  const resource = payload.data?.attributes?.payload?.data;
  if (!resource?.id || !eventName.startsWith("inquiry.")) {
    return NextResponse.json({ received: true, ignored: eventName || "unknown" });
  }

  const inquiry = normalizeInquiry(resource);
  const status = mapStatus(inquiry.rawStatus);

  const row = await applyOutcome(
    { verificationId: inquiry.verificationId, inquiryId: inquiry.inquiryId },
    { status, reason: inquiry.declineReason, derived: inquiry.derived },
  );
  if (!row) {
    return NextResponse.json({ received: true, ignored: "no matching verification row" });
  }

  // Age cross-check: an account that claimed to be adult but verified
  // as a minor is flagged for review rather than silently approved.
  if (status === "approved") {
    const flag = await ageConsistencyFlag(row.playerId, inquiry.derived);
    if (flag === "claimed-adult-but-minor") {
      await applyOutcome(
        { verificationId: row.id },
        {
          status: "needs-review",
          reason: "ID age conflicts with the declared year of birth — account held for review",
          derived: inquiry.derived,
        },
      );
    }
  }

  return NextResponse.json({ received: true });
}
