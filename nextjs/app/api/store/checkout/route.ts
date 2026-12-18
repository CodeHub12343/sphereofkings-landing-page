import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { createDigitalOrder, fulfilDigitalOrder } from "@/lib/store/entitlements";
import { updateDigitalOrder } from "@/lib/db/collections/entitlements";
import { getStripe, publishableKey } from "@/lib/stripe/server";
import { evaluate } from "@/lib/trust/policy";
import { loadTrustState } from "@/lib/trust/state";
import type { BasketLine } from "@/lib/store/entitlements";
import { getStoreItem } from "@/lib/store/catalog";
import { isSellable, NOT_SELLABLE_MESSAGE } from "@/lib/store/registry";

export const runtime = "nodejs";

/**
 * Start a digital-store purchase.
 *
 * The basket is priced on the server, an order row is written as
 * `pending`, and a PaymentIntent is created against the server-computed
 * total. Entitlements are granted by the Stripe webhook, never here —
 * see lib/store/entitlements.ts for why.
 *
 * A total of zero (an upgrade fully covered by credit) is fulfilled
 * immediately, because there is no payment to wait for.
 */
export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) {
    return NextResponse.json(
      { error: "Sign in to buy anything on your account.", code: "needs-account" },
      { status: 401 },
    );
  }

  // child-safety.md §3: in-app purchases and payment forms are blocked
  // until 18, and a restricted account cannot spend money it may not be
  // able to use. One capability covers both.
  const trust = await loadTrustState(me);
  const denial = evaluate(trust, "make-purchase");
  if (denial) {
    return NextResponse.json(
      { error: denial.message, code: denial.code, remedyHref: denial.remedyHref },
      { status: 403 },
    );
  }

  let body: { lines?: BasketLine[] };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const lines = (body.lines ?? []).filter((l) => !!l?.itemSlug).slice(0, 20);
  if (lines.length === 0) {
    return NextResponse.json({ error: "Your basket is empty." }, { status: 400 });
  }

  // An item whose entitlements are not all enforced cannot be bought,
  // whatever route it is asked for through. The storefront already
  // hides it; this is what makes it true for a hand-made request, a
  // stale page or a saved basket. See lib/store/registry.ts — the store
  // was selling features that did not exist.
  for (const line of lines) {
    const item = getStoreItem(line.itemSlug);
    if (!item || item.withdrawn || !isSellable(item)) {
      return NextResponse.json(
        { error: NOT_SELLABLE_MESSAGE, code: "not-sellable", itemSlug: line.itemSlug },
        { status: 409 },
      );
    }
  }

  const created = await createDigitalOrder({
    playerId: me.id,
    username: me.username,
    email: me.emailLower,
    basket: lines,
  });
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: 400 });

  const { order, priced } = created;

  if (order.totalMinor === 0) {
    await fulfilDigitalOrder({ order });
    return NextResponse.json({
      ok: true,
      free: true,
      orderRef: order.ref,
      subtotalMinor: order.subtotalMinor,
      upgradeCreditMinor: order.upgradeCreditMinor,
      totalMinor: 0,
      upgradeNote: priced.upgradeNote ?? null,
    });
  }

  const stripe = await getStripe();
  if (!stripe) {
    return NextResponse.json(
      {
        error: "Payments are not configured on this environment yet.",
        code: "payments-unavailable",
        orderRef: order.ref,
      },
      { status: 503 },
    );
  }

  const intent = await stripe.paymentIntents.create({
    amount: order.totalMinor,
    currency: "usd",
    automatic_payment_methods: { enabled: true },
    metadata: {
      kind: "digital-order",
      digitalOrderId: order.id,
      digitalOrderRef: order.ref,
      playerId: me.id,
      username: me.username,
    },
    description: `Sphere of Kings · ${order.ref} · ${order.lines.map((l) => l.itemSlug).join(", ")}`.slice(0, 350),
    receipt_email: me.emailLower || undefined,
  });

  await updateDigitalOrder(order.id, { stripePaymentIntentId: intent.id });

  return NextResponse.json({
    ok: true,
    clientSecret: intent.client_secret,
    publishableKey: publishableKey(),
    orderRef: order.ref,
    subtotalMinor: order.subtotalMinor,
    upgradeCreditMinor: order.upgradeCreditMinor,
    totalMinor: order.totalMinor,
    upgradeNote: priced.upgradeNote ?? null,
  });
}
