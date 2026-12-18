import { NextResponse } from "next/server";
import { mapPrintfulStatus, verifyPodWebhook } from "@/lib/pod/provider";
import { applyPodStatus, resolveOrderFromWebhook } from "@/lib/merch/fulfilment";
import { recordAuditEvent } from "@/lib/db/collections/audit";

export const runtime = "nodejs";

/* Print-provider status webhook.
 *
 * Verified before anything is read, because a forged "shipped" event
 * would email a customer tracking for a parcel that does not exist.
 *
 * Configure the provider to call:
 *   POST /api/pod/webhook?secret=<POD_WEBHOOK_SECRET>
 * or front it with a relay that sets an `x-pod-signature` HMAC header.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const url = new URL(req.url);

  const check = verifyPodWebhook({
    rawBody: raw,
    secretFromUrl: url.searchParams.get("secret"),
    signatureHeader: req.headers.get("x-pod-signature"),
  });
  if (!check.ok) {
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "merch.webhook.rejected",
      target: { collection: "merchOrders", id: "-" },
      summary: `Print-provider webhook rejected — ${check.reason}`,
    }).catch(() => {});
    return NextResponse.json({ error: check.reason }, { status: 401 });
  }

  let payload: {
    type?: string;
    data?: {
      order?: {
        id?: number | string;
        external_id?: string;
        status?: string;
        shipments?: Array<{ tracking_number?: string; tracking_url?: string; carrier?: string }>;
      };
      shipment?: { tracking_number?: string; tracking_url?: string; carrier?: string };
    };
  };
  try { payload = JSON.parse(raw); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const remote = payload.data?.order;
  if (!remote) {
    return NextResponse.json({ received: true, ignored: payload.type ?? "no order in payload" });
  }

  const order = await resolveOrderFromWebhook({
    externalId: remote.external_id,
    providerOrderId: remote.id !== undefined ? String(remote.id) : undefined,
  });
  if (!order) {
    return NextResponse.json({ received: true, ignored: "no matching order" });
  }

  // A package_shipped event carries the shipment; a status update
  // carries the order's own status. Handle both shapes.
  const shipment = payload.data?.shipment ?? remote.shipments?.[0];
  const status =
    payload.type === "package_shipped"
      ? "shipped"
      : payload.type === "order_canceled" || payload.type === "order_cancelled"
        ? "cancelled"
        : payload.type === "order_failed"
          ? "failed"
          : mapPrintfulStatus(remote.status ?? "");

  await applyPodStatus(order.ref, {
    status,
    trackingNumber: shipment?.tracking_number,
    trackingUrl: shipment?.tracking_url,
    carrier: shipment?.carrier,
  });

  return NextResponse.json({ received: true, ref: order.ref, status });
}
