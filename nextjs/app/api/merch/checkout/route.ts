import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { createMerchOrder } from "@/lib/merch/fulfilment";
import { updateMerchOrder } from "@/lib/db/collections/merch-orders";
import { getStripe, publishableKey } from "@/lib/stripe/server";
import type { PodAddress } from "@/lib/pod/provider";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Start a merch purchase. Guests may buy — merch is not gated on having
 * an account — but a signed-in buyer gets the order attached to their
 * profile and a notification when it ships.
 *
 * The print provider is told to make nothing until the Stripe webhook
 * confirms the payment.
 */
export async function POST(req: Request) {
  const me = await currentPlayer();

  // child-safety.md §3: payment forms are blocked on a minor's account.
  // A signed-out visitor has no age on file and is not an account this
  // policy speaks about — the usual case there is a parent buying.
  if (me) {
    const { loadTrustState } = await import("@/lib/trust/state");
    const { evaluate } = await import("@/lib/trust/policy");
    const denial = evaluate(await loadTrustState(me), "make-purchase");
    if (denial) {
      return NextResponse.json(
        { error: denial.message, code: denial.code, remedyHref: denial.remedyHref },
        { status: 403 },
      );
    }
  }

  let body: {
    lines?: Array<{ sku: string; qty: number }>;
    email?: string;
    shipTo?: Partial<PodAddress>;
    shippingOptionId?: string;
    shippingOptionName?: string;
    shippingRateMinor?: number;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const email = (body.email ?? me?.emailLower ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "Enter an email address so we can send your order confirmation." },
      { status: 400 },
    );
  }

  const s = body.shipTo ?? {};
  const missing = (["name", "line1", "city", "postal", "country"] as const).filter(
    (k) => !String(s[k] ?? "").trim(),
  );
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Shipping address is incomplete: ${missing.join(", ")}.` },
      { status: 400 },
    );
  }

  const shipTo: PodAddress = {
    name: String(s.name).trim().slice(0, 120),
    line1: String(s.line1).trim().slice(0, 160),
    line2: s.line2 ? String(s.line2).trim().slice(0, 160) : undefined,
    city: String(s.city).trim().slice(0, 100),
    state: s.state ? String(s.state).trim().slice(0, 40) : undefined,
    postal: String(s.postal).trim().slice(0, 24),
    country: String(s.country).trim().toUpperCase().slice(0, 2),
    email,
    phone: s.phone ? String(s.phone).trim().slice(0, 40) : undefined,
  };

  const created = await createMerchOrder({
    playerId: me?.id,
    username: me?.username,
    email,
    basket: (body.lines ?? []).slice(0, 20),
    shipTo,
    shippingOptionId: body.shippingOptionId,
    shippingOptionName: body.shippingOptionName,
    shippingRateMinor: Math.max(0, Math.min(10_000, Math.round(body.shippingRateMinor ?? 699))),
  });
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: 400 });

  const order = created.order;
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
      kind: "merch-order",
      merchOrderId: order.id,
      merchOrderRef: order.ref,
      ...(me ? { playerId: me.id, username: me.username } : {}),
    },
    description: `Sphere of Kings merch · ${order.ref}`,
    receipt_email: email,
    shipping: {
      name: shipTo.name,
      address: {
        line1: shipTo.line1,
        line2: shipTo.line2,
        city: shipTo.city,
        state: shipTo.state,
        postal_code: shipTo.postal,
        country: shipTo.country,
      },
      phone: shipTo.phone,
    },
  });

  await updateMerchOrder(order.id, { stripePaymentIntentId: intent.id });

  return NextResponse.json({
    ok: true,
    clientSecret: intent.client_secret,
    publishableKey: publishableKey(),
    orderRef: order.ref,
    subtotalMinor: order.subtotalMinor,
    shippingMinor: order.shippingMinor,
    totalMinor: order.totalMinor,
  });
}
