"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { findMerchOrderByRef, updateMerchOrder } from "@/lib/db/collections/merch-orders";
import {
  applyPodStatus, retryPendingFulfilment, submitToPod, syncInFlightOrders,
} from "@/lib/merch/fulfilment";
import { getPodProvider } from "@/lib/pod/provider";
import { recordAuditEvent } from "@/lib/db/collections/audit";

async function requireAdmin() {
  const jar = await cookies();
  const admin = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!admin) throw new Error("admin only");
  return admin;
}

/** Push one paid order to the printer again after a failure. */
export async function retryOrderAction(ref: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  const order = await findMerchOrderByRef(ref);
  if (!order) return { ok: false, message: "Order not found." };
  if (order.payment !== "paid") {
    return { ok: false, message: "This order is not paid, so it cannot be printed." };
  }
  // Clear the failure so submitToPod treats this as a fresh attempt.
  if (order.podStatus === "failed") {
    await updateMerchOrder(order.id, { podOrderId: undefined, podError: undefined });
  }
  const fresh = await findMerchOrderByRef(ref);
  const out = await submitToPod(fresh ?? order);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "merch.pod.retried",
    target: { collection: "merchOrders", id: ref },
    summary: out.ok
      ? `Resubmitted ${ref} to the printer (${out.status})`
      : `Resubmission of ${ref} failed — ${out.error ?? "unknown"}`,
  }).catch(() => {});
  revalidatePath("/admin/merch");
  return {
    ok: out.ok,
    message: out.ok ? `Sent to the printer · ${out.status}` : out.error ?? "Submission failed.",
  };
}

export async function retryAllAction(): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  const out = await retryPendingFulfilment();
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "merch.pod.retryAll",
    target: { collection: "merchOrders", id: "-" },
    summary: `Retried ${out.attempted} stuck order(s); ${out.succeeded} accepted`,
  }).catch(() => {});
  revalidatePath("/admin/merch");
  return {
    ok: true,
    message: `${out.succeeded} of ${out.attempted} accepted by the printer.`,
  };
}

/** Re-poll the provider for tracking on everything in flight. */
export async function syncOrdersAction(): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const out = await syncInFlightOrders();
  revalidatePath("/admin/merch");
  return { ok: true, message: `Checked ${out.checked}, updated ${out.updated}.` };
}

/** Record tracking by hand when a provider webhook never arrived. */
export async function setTrackingAction(opts: {
  ref: string;
  trackingNumber: string;
  carrier?: string;
  trackingUrl?: string;
}): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (opts.trackingNumber.trim().length < 4) {
    return { ok: false, message: "That does not look like a tracking number." };
  }
  const updated = await applyPodStatus(opts.ref, {
    status: "shipped",
    trackingNumber: opts.trackingNumber.trim(),
    carrier: opts.carrier?.trim() || undefined,
    trackingUrl: opts.trackingUrl?.trim() || undefined,
  });
  if (!updated) return { ok: false, message: "Order not found." };
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "merch.tracking.manual",
    target: { collection: "merchOrders", id: opts.ref },
    summary: `Tracking entered by hand for ${opts.ref}`,
    details: { trackingNumber: opts.trackingNumber, carrier: opts.carrier ?? null },
  }).catch(() => {});
  revalidatePath("/admin/merch");
  return { ok: true, message: "Tracking saved and the customer has been emailed." };
}

/** Cancel at the printer. Does NOT refund — that is a separate decision. */
export async function cancelAtPrinterAction(ref: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  const order = await findMerchOrderByRef(ref);
  if (!order?.podOrderId) return { ok: false, message: "This order is not with the printer." };
  const ok = await getPodProvider().cancelOrder(order.podOrderId).catch(() => false);
  await updateMerchOrder(order.id, {
    podStatus: ok ? "cancelled" : order.podStatus,
    podError: ok ? undefined : "Printer refused the cancellation — it may already be in production",
  });
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "merch.pod.cancelled",
    target: { collection: "merchOrders", id: ref },
    summary: ok
      ? `Cancelled ${ref} at the printer`
      : `Printer refused to cancel ${ref}`,
  }).catch(() => {});
  revalidatePath("/admin/merch");
  return {
    ok,
    message: ok
      ? "Cancelled at the printer. Refund separately if the customer paid."
      : "The printer would not cancel it — it is probably already being made.",
  };
}
