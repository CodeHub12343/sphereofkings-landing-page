import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { entryFor, getTournamentBySlug, updateEntry } from "@/lib/db/collections/tournaments";
import { getStripe, publishableKey } from "@/lib/stripe/server";
import { isPaidEvent } from "@/lib/tournaments/legal";
import { flag } from "@/lib/feature-flags";

export const runtime = "nodejs";

/**
 * Create (or reuse) the PaymentIntent for a pending tournament entry.
 * The seat is NOT confirmed here — the Stripe webhook flips the entry to
 * paid, so a client that closes the tab mid-payment cannot end up with a
 * confirmed seat it never paid for, or a paid fee with no seat.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  // ADR-0003: no route may take a tournament entry fee while paid
  // competition is disabled. 404 rather than 403 — the capability does
  // not exist on this deployment.
  if (!flag("paidTournaments")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const { slug } = await params;
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  const t = await getTournamentBySlug(slug);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!isPaidEvent(t)) {
    return NextResponse.json({ error: "This event is free to enter." }, { status: 409 });
  }

  const entry = await entryFor(slug, me.id);
  if (!entry) {
    return NextResponse.json(
      { error: "Register for the event first.", code: "no-entry" },
      { status: 409 },
    );
  }
  if (entry.payment === "paid") {
    return NextResponse.json({ ok: true, alreadyPaid: true });
  }
  if (entry.payment === "not-required") {
    return NextResponse.json({ ok: true, alreadyPaid: true, freeEntry: true });
  }

  const stripe = await getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: "Payments are not configured on this environment." },
      { status: 503 },
    );
  }

  const amount = t.entryFeeMinor ?? 0;
  let intentId = entry.stripePaymentIntentId;
  let clientSecret: string | null = null;

  if (intentId) {
    const existing = await stripe.paymentIntents.retrieve(intentId).catch(() => null);
    if (existing && existing.status !== "canceled") {
      if (existing.amount !== amount) {
        const updated = await stripe.paymentIntents.update(intentId, { amount });
        clientSecret = updated.client_secret ?? null;
      } else {
        clientSecret = existing.client_secret ?? null;
      }
    } else {
      intentId = undefined;
    }
  }

  if (!intentId) {
    const intent = await stripe.paymentIntents.create({
      amount,
      currency: "usd",
      automatic_payment_methods: { enabled: true },
      metadata: {
        kind: "tournament-entry",
        tournamentSlug: slug,
        playerId: me.id,
        username: me.username,
      },
      description: `Sphere of Kings · ${t.name} entry · @${me.username}`,
      receipt_email: me.emailLower || undefined,
    });
    intentId = intent.id;
    clientSecret = intent.client_secret ?? null;
    await updateEntry(slug, me.id, { stripePaymentIntentId: intent.id, payment: "pending" });
  }

  return NextResponse.json({
    ok: true,
    clientSecret,
    publishableKey: publishableKey(),
    amountMinor: amount,
    tournamentName: t.name,
  });
}
