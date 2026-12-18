import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import {
  entryFor, getTournamentBySlug, listConfirmedEntries, registerEntry,
  updateEntry, type TournamentEntry,
} from "@/lib/db/collections/tournaments";
import { getRanking } from "@/lib/db/collections/players";
import { canRegister, tickTournamentStatus } from "@/lib/tournaments/engine";
import {
  CURRENT_RULESET_VERSION, CURRENT_TERMS_VERSION, evaluateEligibility, isPaidEvent,
} from "@/lib/tournaments/legal";
import { loadTrustState } from "@/lib/trust/state";
import { guardPlayer } from "@/lib/trust/guard";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { clientIp } from "@/lib/video/ip";
import { getDb } from "@/lib/db/mongo";

export const runtime = "nodejs";

/**
 * Register for a tournament.
 *
 * The order matters and is deliberate:
 *   1. is the event open at all
 *   2. is this player allowed to compete (age, consent, sanctions)
 *   3. is this player eligible for THIS event (verification, jurisdiction, rating)
 *   4. has the player accepted the exact rules version on offer
 *   5. only then is a seat created — and for a paid event the seat stays
 *      pending until the fee clears
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { acceptTermsVersion?: string; freeEntry?: boolean } = {};
  try { body = (await req.json()) as typeof body; } catch { /* body is optional */ }

  let t = await getTournamentBySlug(slug);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  t = await tickTournamentStatus(t);

  const blocker = canRegister(t, me);
  if (blocker) return NextResponse.json({ error: blocker }, { status: 409 });

  const paid = isPaidEvent(t);

  // Capability gate. child-safety.md §3 draws two lines here: a paid
  // event is 18+ outright, and so is a WORLDWIDE one — state and
  // national scope stay open to a consented minor.
  const capability = paid
    ? "enter-paid-tournament"
    : t.region === "global"
      ? "enter-worldwide-tournament"
      : "enter-tournament";
  const g = await guardPlayer(me, capability);
  if (!g.ok) return g.response;

  const trust = g.trust;
  const ranking = await getRanking(me.id, t.game);

  const verdict = evaluateEligibility({
    tournament: t,
    player: {
      id: me.id,
      isMinor: !!me.isMinor,
      consentGranted: me.consentStatus === "parental-granted",
      region: me.region,
      yearOfBirth: me.yearOfBirth,
    },
    verified: trust.level === "identity" || trust.level === "trusted",
    countryCode: trust.verification?.derived?.countryCode,
    usState: undefined,
    rating: ranking.rating,
    sanctions: trust.sanctions.map((s) => s.kind),
  });
  if (!verdict.eligible) {
    return NextResponse.json(
      { error: verdict.blockers[0], blockers: verdict.blockers, codes: verdict.codes },
      { status: 403 },
    );
  }

  // Accepting the rules is a record, not a checkbox we forget. An entry
  // without an accepted version cannot be defended in a dispute.
  const requiredTerms = t.termsVersion ?? CURRENT_TERMS_VERSION;
  if (body.acceptTermsVersion !== requiredTerms) {
    return NextResponse.json(
      {
        error: "Please read and accept the event rules before entering.",
        code: "terms-not-accepted",
        termsVersion: requiredTerms,
        rulesHref: `/tournaments/${slug}/rules`,
      },
      { status: 428 },
    );
  }

  const existing = await entryFor(slug, me.id);
  if (existing && existing.status !== "withdrawn") {
    if (existing.payment === "pending") {
      return NextResponse.json({
        ok: true,
        state: "awaiting-payment",
        entryFeeMinor: t.entryFeeMinor ?? 0,
        payHref: `/tournaments/${slug}/pay`,
      });
    }
    return NextResponse.json({ error: "already registered" }, { status: 409 });
  }

  const confirmed = await listConfirmedEntries(slug);
  if (confirmed.length >= t.size) {
    return NextResponse.json({ error: "Tournament is full." }, { status: 409 });
  }

  const entry: TournamentEntry = {
    tournamentId: slug,
    playerId: me.id,
    username: me.username,
    displayName: me.displayName,
    region: (me.region ?? "global") as TournamentEntry["region"],
    ratingAtEntry: ranking.rating,
    status: "registered",
    registeredAt: new Date().toISOString(),
    payment: paid ? "pending" : "not-required",
    entryFeeMinor: paid ? t.entryFeeMinor : undefined,
    freeEntry: paid ? !!body.freeEntry : undefined,
    termsVersion: requiredTerms,
    rulesetVersion: t.rulesetVersion ?? CURRENT_RULESET_VERSION,
    termsAcceptedAt: new Date().toISOString(),
    termsAcceptedIp: clientIp(req),
    countryCode: trust.verification?.derived?.countryCode,
    eligibilitySnapshot: verdict.codes,
  };

  // A free alternative entry into a paid event needs no payment, and
  // carries exactly the same prize entitlement.
  if (paid && body.freeEntry) {
    if (!t.freeEntryAvailable) {
      return NextResponse.json(
        { error: "This event does not offer a free alternative method of entry." },
        { status: 409 },
      );
    }
    entry.payment = "not-required";
  }

  if (existing) {
    await updateEntry(slug, me.id, entry);
  } else {
    await registerEntry(entry);
  }

  await recordAuditEvent({
    actor: { kind: "player", id: me.id, label: me.username },
    action: "tournament.registered",
    target: { collection: "tournamentEntries", id: `${slug}:${me.id}` },
    summary: `${me.username} entered ${t.name}${paid ? ` (fee ${t.entryFeeMinor}¢)` : " (free)"}`,
    details: {
      termsVersion: requiredTerms,
      eligibility: verdict.codes,
      freeEntry: !!entry.freeEntry,
      countryCode: entry.countryCode ?? null,
    },
  }).catch(() => {});

  if (entry.payment === "pending") {
    return NextResponse.json({
      ok: true,
      state: "awaiting-payment",
      entryFeeMinor: t.entryFeeMinor ?? 0,
      payHref: `/tournaments/${slug}/pay`,
    });
  }

  return NextResponse.json({ ok: true, state: "registered" });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  const t = await getTournamentBySlug(slug);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (t.status !== "upcoming" && t.status !== "registration") {
    return NextResponse.json({ error: "cannot withdraw after start" }, { status: 409 });
  }

  const entry = await entryFor(slug, me.id);
  if (!entry) return NextResponse.json({ ok: true });

  // A paid entry is refunded on withdrawal BEFORE the bracket is drawn,
  // which is exactly what the published rules promise.
  if (entry.payment === "paid" && entry.stripePaymentIntentId) {
    const { getStripe } = await import("@/lib/stripe/server");
    const stripe = await getStripe();
    if (stripe) {
      try {
        await stripe.refunds.create({ payment_intent: entry.stripePaymentIntentId });
        await updateEntry(slug, me.id, {
          payment: "refunded",
          refundedAt: new Date().toISOString(),
          status: "withdrawn",
        });
        await recordAuditEvent({
          actor: { kind: "player", id: me.id, label: me.username },
          action: "tournament.withdrawn.refunded",
          target: { collection: "tournamentEntries", id: `${slug}:${me.id}` },
          summary: `${me.username} withdrew from ${t.name}; entry fee refunded`,
          details: { paymentIntentId: entry.stripePaymentIntentId },
        }).catch(() => {});
        return NextResponse.json({ ok: true, refunded: true });
      } catch (err) {
        // Never silently drop the seat if the money could not come back.
        return NextResponse.json(
          {
            error:
              "We could not refund your entry fee automatically, so your seat has been kept. Contact support and we will sort it out by hand.",
            detail: err instanceof Error ? err.message : undefined,
          },
          { status: 502 },
        );
      }
    }
  }

  const db = await getDb();
  await db.collection("tournamentEntries").deleteOne({ tournamentId: slug, playerId: me.id });
  await recordAuditEvent({
    actor: { kind: "player", id: me.id, label: me.username },
    action: "tournament.withdrawn",
    target: { collection: "tournamentEntries", id: `${slug}:${me.id}` },
    summary: `${me.username} withdrew from ${t.name}`,
  }).catch(() => {});
  return NextResponse.json({ ok: true });
}
