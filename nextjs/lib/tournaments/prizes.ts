import "server-only";
import { randomUUID } from "crypto";
import {
  insertPayouts, listEntries, listPayouts, prizeIncomeMinorForYear,
  updatePayout, updateTournament,
  type Tournament, type TournamentEntry, type TournamentPayout,
} from "@/lib/db/collections/tournaments";
import {
  defaultPrizeTable, evaluateEligibility, isPaidEvent, money, needsTaxForm, splitPool,
} from "./legal";
import {
  awardNeedsParent, defaultAwardTable, isAutomatic, needsFulfilment, ordinal as placeOrdinal,
  PARENT_HOLD_REASON, type Award, type AwardSlot,
} from "./awards";
import { findPlayerById } from "@/lib/db/collections/players";
import { loadTrustState } from "@/lib/trust/state";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { pushNotification } from "@/lib/notifications";
import { sendEmail } from "@/lib/email/send";

/* =================================================================== *
 * Turning a finished bracket into prize records.
 *
 * Nothing here moves money. It produces an auditable ledger of what is
 * owed to whom, withholds anything that must not be paid yet, and
 * leaves the actual transfer to a person in the admin console. That is
 * the right split: automatic payouts to a competitive event are how you
 * end up paying a cheater before the investigation closes.
 * =================================================================== */

/**
 * Standings from the bracket: place 1 is the champion, place 2 the
 * beaten finalist, then losers by the round they went out in (later
 * round = better place), tie-broken by entry seed.
 */
export function standingsFrom(t: Tournament, entries: TournamentEntry[]): Array<{ playerId: string; username: string; place: number }> {
  const byId = new Map(entries.map((e) => [e.playerId, e]));
  const eliminationRound = new Map<string, number>();

  if (t.bracket) {
    t.bracket.rounds.forEach((round, roundIdx) => {
      for (const node of round) {
        if (!node.winner) continue;
        const sides = [node.a, node.b].filter(Boolean) as Array<{ playerId: string }>;
        for (const side of sides) {
          const won =
            (node.winner === "a" && node.a?.playerId === side.playerId) ||
            (node.winner === "b" && node.b?.playerId === side.playerId);
          if (!won) eliminationRound.set(side.playerId, roundIdx);
        }
      }
    });
  }

  const champion = t.championPlayerId;
  const ranked = entries
    .filter((e) => e.status !== "withdrawn")
    .map((e) => ({
      playerId: e.playerId,
      username: e.username,
      // Champion first; then deepest elimination round; then best seed.
      depth: e.playerId === champion ? Number.MAX_SAFE_INTEGER : (eliminationRound.get(e.playerId) ?? -1),
      seed: e.seed ?? 999,
    }))
    .sort((a, b) => (b.depth - a.depth) || (a.seed - b.seed));

  return ranked.map((r, i) => ({
    playerId: r.playerId,
    username: byId.get(r.playerId)?.username ?? r.username,
    place: i + 1,
  }));
}

/**
 * Create the payout ledger for a finished tournament. Idempotent: if
 * rows already exist for this event, nothing is written again.
 */
export async function generatePayouts(t: Tournament): Promise<TournamentPayout[]> {
  if (t.status !== "finished") return [];
  const existing = await listPayouts(t.slug);
  if (existing.length > 0) return existing;

  const pool = t.prizePoolMinor ?? 0;

  // ADR-0003: every launch event is free entry with non-cash prizes, so
  // this is the normal path, not the exception. Before the award model
  // existed the function returned [] here — the champion of a free
  // event got no prize record, no notification and no fulfilment task,
  // and the five prizes the ADR promises had nowhere to live.
  if (pool <= 0) return generateAwards(t);

  const table = t.prizeTable ?? defaultPrizeTable(t.size);
  if (table.length === 0) return [];

  const entries = await listEntries(t.slug);
  const standings = standingsFrom(t, entries);
  const slices = splitPool(pool, table);
  const now = new Date().toISOString();
  const year = new Date().getUTCFullYear();

  const rows: TournamentPayout[] = [];
  for (const slice of slices) {
    const finisher = standings.find((s) => s.place === slice.place);
    if (!finisher) continue;

    // Eligibility is re-checked at payout: a player banned since entry
    // does not collect, and an unverified one is held, not paid.
    const player = await findPlayerById(finisher.playerId).catch(() => null);
    let status: TournamentPayout["status"] = "owed";
    let withheldReason: string | undefined;
    let taxFormRequired = false;

    if (!player) {
      status = "withheld";
      withheldReason = "Account not found";
    } else {
      const trust = await loadTrustState(player);
      const verdict = evaluateEligibility({
        tournament: t,
        player: {
          id: player.id,
          isMinor: !!player.isMinor,
          consentGranted: player.consentStatus === "parental-granted",
          region: player.region,
          yearOfBirth: player.yearOfBirth,
        },
        verified: trust.level === "identity" || trust.level === "trusted",
        countryCode: trust.verification?.derived?.countryCode,
        rating: undefined,
        sanctions: trust.sanctions.map((s) => s.kind),
      });
      if (!verdict.eligible) {
        status = "withheld";
        withheldReason = verdict.blockers.join(" ");
      }
      const ytd = await prizeIncomeMinorForYear(player.id, year).catch(() => 0);
      taxFormRequired = needsTaxForm({
        countryCode: trust.verification?.derived?.countryCode,
        yearToDatePaidMinor: ytd,
        thisPayoutMinor: slice.amountMinor,
      });
      if (taxFormRequired && status === "owed") {
        withheldReason = "Tax documentation required before this prize can be released";
        status = "withheld";
      }
    }

    rows.push({
      id: randomUUID(),
      tournamentId: t.slug,
      playerId: finisher.playerId,
      username: finisher.username,
      place: slice.place,
      amountMinor: slice.amountMinor,
      currency: "USD",
      inKind: slice.inKind,
      status,
      withheldReason,
      taxFormRequired,
      createdAt: now,
    });
  }

  await insertPayouts(rows);

  await recordAuditEvent({
    actor: { kind: "system" },
    action: "tournament.payouts.generated",
    target: { collection: "tournaments", id: t.slug },
    summary: `Prize ledger created for ${t.name} — ${rows.length} place${rows.length === 1 ? "" : "s"}, ${money(pool)} pool`,
    details: {
      pool,
      rows: rows.map((r) => ({ place: r.place, username: r.username, amountMinor: r.amountMinor, status: r.status })),
    },
  }).catch(() => {});

  for (const row of rows) {
    await pushNotification({
      recipientId: row.playerId,
      kind: "prize-awarded",
      payload: {
        tournament: t.slug, place: row.place,
        amount: money(row.amountMinor), status: row.status,
      },
    });
    const player = await findPlayerById(row.playerId).catch(() => null);
    if (player?.emailLower) {
      await sendEmail({
        to: player.emailLower,
        subject: `${t.name} · you finished ${ordinal(row.place)}`,
        html: `<p>Congratulations ${escapeHtml(player.displayName)} — you finished ${ordinal(row.place)} in ${escapeHtml(t.name)}.</p>
          <p>Prize: <strong>${money(row.amountMinor)}</strong>${row.inKind ? ` plus ${escapeHtml(row.inKind)}` : ""}.</p>
          ${
            row.status === "withheld"
              ? `<p>Before we can release it we need one thing from you: ${escapeHtml(row.withheldReason ?? "a verification step")}.</p>`
              : "<p>We will pay this within thirty days, to the verified account holder.</p>"
          }
          <p>— Sphere of Kings</p>`,
      }).catch(() => {});
    }
  }

  return rows;
}


/* =================================================================== *
 * Non-cash awards — the launch prize ledger (ADR-0003).
 *
 * Same ledger, same admin console, no money. An automatic award (title,
 * badge, champions page) is recorded as granted the moment the ledger
 * is built; one a person has to hand over sits owed until they record
 * it. A posted prize won by a minor is HELD for a parent rather than
 * refused — the win stands, the parcel waits (child-safety.md §3/§5).
 * =================================================================== */

async function generateAwards(t: Tournament): Promise<TournamentPayout[]> {
  const table: AwardSlot[] = t.awardTable ?? defaultAwardTable(t.size);
  if (table.length === 0) return [];

  const entries = await listEntries(t.slug);
  const standings = standingsFrom(t, entries);
  const now = new Date().toISOString();

  const rows: TournamentPayout[] = [];
  for (const slot of table.slice().sort((a, b) => a.place - b.place)) {
    const finisher = standings.find((s) => s.place === slot.place);
    if (!finisher) continue;

    const player = await findPlayerById(finisher.playerId).catch(() => null);
    let status: TournamentPayout["status"] = "owed";
    let withheldReason: string | undefined;

    if (!player) {
      status = "withheld";
      withheldReason = "Account not found";
    } else {
      // Re-checked here as it is for cash: a player banned since entry
      // does not collect, even a badge.
      const trust = await loadTrustState(player);
      const verdict = evaluateEligibility({
        tournament: t,
        player: {
          id: player.id,
          isMinor: !!player.isMinor,
          consentGranted: player.consentStatus === "parental-granted",
          region: player.region,
          yearOfBirth: player.yearOfBirth,
        },
        verified: trust.level === "identity" || trust.level === "trusted",
        countryCode: trust.verification?.derived?.countryCode,
        sanctions: trust.sanctions.map((s) => s.kind),
      });
      if (!verdict.eligible) {
        status = "withheld";
        withheldReason = verdict.blockers.join(" ");
      } else if (slot.awards.some((a) => awardNeedsParent(a.kind, !!player.isMinor))) {
        status = "withheld";
        withheldReason = PARENT_HOLD_REASON;
      } else if (slot.awards.every((a) => isAutomatic(a.kind))) {
        // Nothing for an operator to do — the platform grants it.
        status = "paid";
      }
    }

    rows.push({
      id: randomUUID(),
      tournamentId: t.slug,
      playerId: finisher.playerId,
      username: finisher.username,
      place: slot.place,
      amountMinor: 0,
      currency: "USD",
      awards: slot.awards,
      inKind: slot.awards.map((a) => a.label).join("; "),
      status,
      withheldReason,
      taxFormRequired: false,
      createdAt: now,
      ...(status === "paid" ? { paidAt: now, method: "automatic" } : {}),
    });
  }

  await insertPayouts(rows);

  await recordAuditEvent({
    actor: { kind: "system" },
    action: "tournament.awards.generated",
    target: { collection: "tournaments", id: t.slug },
    summary: `Non-cash prize ledger created for ${t.name} — ${rows.length} place${rows.length === 1 ? "" : "s"}, no cash (ADR-0003)`,
    details: {
      rows: rows.map((r) => ({
        place: r.place, username: r.username, status: r.status,
        awards: r.awards?.map((a) => a.kind) ?? [],
      })),
    },
  }).catch(() => {});

  for (const row of rows) {
    await pushNotification({
      recipientId: row.playerId,
      kind: "prize-awarded",
      payload: {
        tournament: t.slug, place: row.place,
        amount: row.inKind ?? "", status: row.status,
      },
    });
    const player = await findPlayerById(row.playerId).catch(() => null);
    if (player?.emailLower) {
      const list = (row.awards ?? [])
        .map((a: Award) => `<li>${escapeHtml(a.label)}</li>`).join("");
      await sendEmail({
        to: player.emailLower,
        subject: `${t.name} · you finished ${placeOrdinal(row.place)}`,
        html: `<p>Congratulations ${escapeHtml(player.displayName)} — you finished ${placeOrdinal(row.place)} in ${escapeHtml(t.name)}.</p>
          <p>What you have won:</p>
          <ul>${list}</ul>
          ${
            row.status === "withheld"
              ? `<p>${escapeHtml(row.withheldReason ?? "We need one more thing before we can send it.")}</p>`
              : row.status === "paid"
                ? "<p>The title and badge are on your profile already.</p>"
                : "<p>We will be in touch about getting this to you.</p>"
          }
          <p>— Sphere of Kings</p>`,
      }).catch(() => {});
    }
  }

  return rows;
}

/** Awards on a ledger that still need a person to hand something over. */
export function outstandingFulfilment(rows: TournamentPayout[]): TournamentPayout[] {
  return rows.filter(
    (r) => (r.status === "owed" || r.status === "withheld") &&
      (r.awards ?? []).some((a) => needsFulfilment(a.kind)),
  );
}

/** Mark a prize as actually paid. Called from the admin console only. */
export async function markPayoutPaid(opts: {
  payoutId: string;
  adminId: string;
  method: string;
  reference?: string;
}): Promise<void> {
  await updatePayout(opts.payoutId, {
    status: "paid",
    paidAt: new Date().toISOString(),
    method: opts.method,
    reference: opts.reference,
    recordedByAdminId: opts.adminId,
    withheldReason: undefined,
  });
  await recordAuditEvent({
    actor: { kind: "admin-session", id: opts.adminId },
    action: "tournament.payout.paid",
    target: { collection: "tournamentPayouts", id: opts.payoutId },
    summary: `Prize recorded as paid via ${opts.method}`,
    details: { reference: opts.reference ?? null },
  }).catch(() => {});
}

export async function markPayoutsCompleted(slug: string): Promise<void> {
  await updateTournament(slug, { payoutsCompletedAt: new Date().toISOString() });
}

export async function forfeitPayout(opts: {
  payoutId: string;
  adminId: string;
  reason: string;
}): Promise<void> {
  await updatePayout(opts.payoutId, { status: "forfeited", withheldReason: opts.reason });
  await recordAuditEvent({
    actor: { kind: "admin-session", id: opts.adminId },
    action: "tournament.payout.forfeited",
    target: { collection: "tournamentPayouts", id: opts.payoutId },
    summary: `Prize forfeited — ${opts.reason}`,
  }).catch(() => {});
}

/** Refund every paid entry — used when an event is cancelled. */
export async function refundAllEntries(t: Tournament, adminId: string): Promise<{ refunded: number; failed: string[] }> {
  if (!isPaidEvent(t)) return { refunded: 0, failed: [] };
  const { getStripe } = await import("@/lib/stripe/server");
  const { updateEntry } = await import("@/lib/db/collections/tournaments");
  const stripe = await getStripe();
  if (!stripe) return { refunded: 0, failed: ["Stripe is not configured"] };

  const entries = await listEntries(t.slug);
  let refunded = 0;
  const failed: string[] = [];
  for (const e of entries) {
    if (e.payment !== "paid" || !e.stripePaymentIntentId) continue;
    try {
      await stripe.refunds.create({ payment_intent: e.stripePaymentIntentId });
      await updateEntry(t.slug, e.playerId, {
        payment: "refunded", refundedAt: new Date().toISOString(),
      });
      refunded += 1;
    } catch (err) {
      failed.push(`${e.username}: ${err instanceof Error ? err.message : "refund failed"}`);
    }
  }
  await recordAuditEvent({
    actor: { kind: "admin-session", id: adminId },
    action: "tournament.entries.refunded",
    target: { collection: "tournaments", id: t.slug },
    summary: `Refunded ${refunded} entry fee${refunded === 1 ? "" : "s"} for ${t.name}`,
    details: { failed },
  }).catch(() => {});
  return { refunded, failed };
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
