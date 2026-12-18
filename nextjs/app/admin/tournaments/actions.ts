"use server";

import { revalidatePath } from "next/cache";
import { flag } from "@/lib/feature-flags";
import {
  CURRENT_RULESET_VERSION, CURRENT_TERMS_VERSION, DEFAULT_RAKE_BPS,
  defaultEligibility, defaultPrizeTable, poolFromFees,
} from "@/lib/tournaments/legal";
import { defaultAwardTable } from "@/lib/tournaments/awards";
import {
  Tournament, createTournament, ensureTournamentIndexes,
  getTournamentBySlug, Region, REGIONS, updateTournament,
} from "@/lib/db/collections/tournaments";
import { startTournament as engineStart } from "@/lib/tournaments/engine";
// Admin session helper — admin pages across the app already check
// this one; we rely on route-level middleware here.
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import type { TournamentSize } from "@/lib/tournaments/bracket";

async function requireAdmin(): Promise<string> {
  const jar = await cookies();
  const payload = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!payload) throw new Error("not signed in as admin");
  return payload.id;
}

export interface TournamentFormState { error?: string; ok?: boolean; slug?: string; }

const SLUG_RE = /^[a-z0-9-]{3,60}$/;

export async function createTournamentAction(
  _prev: TournamentFormState,
  formData: FormData,
): Promise<TournamentFormState> {
  let adminId: string;
  try { adminId = await requireAdmin(); }
  catch { return { error: "Admin sign-in required." }; }

  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const game = String(formData.get("game") ?? "");
  const size = Number.parseInt(String(formData.get("size") ?? "16"), 10);
  const region = String(formData.get("region") ?? "global") as Region;
  const registrationOpensAt = String(formData.get("registrationOpensAt") ?? "");
  const registrationClosesAt = String(formData.get("registrationClosesAt") ?? "");
  const startsAt = String(formData.get("startsAt") ?? "");
  const description = String(formData.get("description") ?? "").trim().slice(0, 2000);

  // Money, prizes and the legal frame around them.
  const entryFeeDollars = Number.parseFloat(String(formData.get("entryFee") ?? "0")) || 0;
  const prizePoolDollars = Number.parseFloat(String(formData.get("prizePool") ?? "0")) || 0;
  const prizeDescription = String(formData.get("prizeDescription") ?? "").trim().slice(0, 500);
  const prizeSponsor = String(formData.get("prizeSponsor") ?? "").trim().slice(0, 120);
  const verifiedOnly = formData.get("verifiedOnly") === "on";
  const freeEntryAvailable = formData.get("freeEntryAvailable") === "on";
  const minRatingRaw = String(formData.get("minRating") ?? "").trim();
  const maxRatingRaw = String(formData.get("maxRating") ?? "").trim();

  if (!SLUG_RE.test(slug)) return { error: "Slug must be 3–60 chars: lowercase letters, numbers, dashes." };
  if (name.length < 3) return { error: "Name is too short." };
  if (game !== "royal-checkers" && game !== "imperial-kings") return { error: "Bad game." };
  if (![4, 8, 16, 32].includes(size)) return { error: "Size must be 4, 8, 16, or 32." };
  if (!REGIONS.includes(region)) return { error: "Bad region." };
  if (!registrationOpensAt || !registrationClosesAt || !startsAt) return { error: "All dates required." };

  const regOpen = new Date(registrationOpensAt).getTime();
  const regClose = new Date(registrationClosesAt).getTime();
  const start = new Date(startsAt).getTime();
  if (!(regOpen < regClose && regClose <= start)) {
    return { error: "Dates must be: open < close ≤ start." };
  }

  await ensureTournamentIndexes();
  if (await getTournamentBySlug(slug)) return { error: "Slug already in use." };

  // ADR-0003: tournaments launch FREE ENTRY with non-cash prizes. Paid
  // competition cannot ship until external legal review, written Stripe
  // approval for prize contests, and a tax reporting workflow are all in
  // place. The flag is the gate; this is the enforcement.
  const paidAllowed = flag("paidTournaments");
  if (!paidAllowed && entryFeeDollars > 0) {
    return {
      error:
        "Paid entry is disabled by ADR-0003. Tournaments launch free with non-cash prizes " +
        "(free product, shop discount codes, titles, champion-page placement). Enabling paid " +
        "entry requires legal review, written Stripe approval and a tax workflow first.",
    };
  }
  const entryFeeMinor = paidAllowed ? Math.max(0, Math.round(entryFeeDollars * 100)) : 0;
  const paid = entryFeeMinor > 0;

  // A fee-funded pool defaults to fee income after the standard rake, so
  // the advertised pool is never larger than what the event collects.
  const explicitPoolMinor = paidAllowed ? Math.max(0, Math.round(prizePoolDollars * 100)) : 0;
  const prizePoolMinor = explicitPoolMinor > 0
    ? explicitPoolMinor
    : paid
      ? poolFromFees({ entryFeeMinor, paidEntries: size, rakeBps: DEFAULT_RAKE_BPS })
      : 0;

  if (paid && prizePoolMinor <= 0 && !prizeDescription) {
    return { error: "A paid event needs a prize: set a pool, or describe a non-cash prize." };
  }
  if (!paidAllowed && prizePoolDollars > 0) {
    return {
      error:
        "Cash prize pools are disabled by ADR-0003. Describe the non-cash prize instead — " +
        "free product, a shop discount code, or the championship title.",
    };
  }

  const eligibility = defaultEligibility({ paid, regions: region === "global" ? [] : [region] });
  eligibility.verifiedOnly = paid || verifiedOnly;
  if (minRatingRaw) eligibility.minRating = Number.parseInt(minRatingRaw, 10) || undefined;
  if (maxRatingRaw) eligibility.maxRating = Number.parseInt(maxRatingRaw, 10) || undefined;

  const t: Tournament = {
    slug, name, game, format: "single-elim", size: size as TournamentSize,
    region, status: "upcoming",
    registrationOpensAt: new Date(regOpen).toISOString(),
    registrationClosesAt: new Date(regClose).toISOString(),
    startsAt: new Date(start).toISOString(),
    description,
    bracket: null,
    createdAt: new Date().toISOString(),
    createdByAdminId: adminId,

    entryFeeMinor: paid ? entryFeeMinor : undefined,
    currency: "USD",
    prizePoolMinor: prizePoolMinor > 0 ? prizePoolMinor : undefined,
    rakeBps: paid ? DEFAULT_RAKE_BPS : undefined,
    prizeTable: prizePoolMinor > 0 ? defaultPrizeTable(size) : undefined,
    // ADR-0003: every event with no cash pool gets the launch non-cash
    // award table, so a created tournament has real prizes rather than
    // a sentence about prizes. See lib/tournaments/awards.ts.
    awardTable: prizePoolMinor > 0 ? undefined : defaultAwardTable(size),
    prizeDescription: prizeDescription || undefined,
    prizeSponsor: prizeSponsor || undefined,
    eligibility,
    rulesetVersion: CURRENT_RULESET_VERSION,
    termsVersion: CURRENT_TERMS_VERSION,
    // Every event on this platform is decided by play, never by chance.
    skillBasedOnly: true,
    freeEntryAvailable: paid ? freeEntryAvailable : undefined,
  };
  await createTournament(t);
  revalidatePath("/admin/tournaments");
  revalidatePath("/tournaments");
  return { ok: true, slug };
}

export async function forceStartAction(slug: string): Promise<TournamentFormState> {
  try { await requireAdmin(); }
  catch { return { error: "Admin sign-in required." }; }
  await updateTournament(slug, { status: "registration" }); // ensure state allows start
  const result = await engineStart(slug);
  revalidatePath(`/tournaments/${slug}`);
  revalidatePath("/admin/tournaments");
  return result ? { ok: true } : { error: "Could not start — check entries count." };
}

export async function cancelTournamentAction(slug: string): Promise<TournamentFormState> {
  let adminId: string;
  try { adminId = await requireAdmin(); }
  catch { return { error: "Admin sign-in required." }; }

  const t = await getTournamentBySlug(slug);
  await updateTournament(slug, { status: "cancelled", endedAt: new Date().toISOString() });

  // Cancelling a paid event is a promise to give the money back — the
  // published rules say so, so it happens here rather than by hand.
  let note = "";
  if (t && (t.entryFeeMinor ?? 0) > 0) {
    const { refundAllEntries } = await import("@/lib/tournaments/prizes");
    const out = await refundAllEntries(t, adminId);
    note = ` Refunded ${out.refunded} entry fee(s).`;
    if (out.failed.length > 0) {
      revalidatePath("/admin/tournaments");
      return {
        error:
          `Event cancelled and ${out.refunded} fee(s) refunded, but these failed and need a manual refund: ` +
          out.failed.join("; "),
      };
    }
  }

  revalidatePath("/admin/tournaments");
  revalidatePath(`/tournaments/${slug}`);
  return { ok: true, slug: note ? `${slug}${note}` : slug };
}

/** Record a prize as paid, from the payouts list. */
export async function markPayoutPaidAction(opts: {
  payoutId: string; method: string; reference?: string;
}): Promise<TournamentFormState> {
  let adminId: string;
  try { adminId = await requireAdmin(); }
  catch { return { error: "Admin sign-in required." }; }
  if (opts.method.trim().length < 2) return { error: "Say how it was paid." };
  const { markPayoutPaid } = await import("@/lib/tournaments/prizes");
  await markPayoutPaid({
    payoutId: opts.payoutId, adminId,
    method: opts.method.trim(), reference: opts.reference?.trim() || undefined,
  });
  revalidatePath("/admin/tournaments");
  return { ok: true };
}

export async function forfeitPayoutAction(opts: {
  payoutId: string; reason: string;
}): Promise<TournamentFormState> {
  let adminId: string;
  try { adminId = await requireAdmin(); }
  catch { return { error: "Admin sign-in required." }; }
  if (opts.reason.trim().length < 5) return { error: "Give a reason — this is a refusal to pay." };
  const { forfeitPayout } = await import("@/lib/tournaments/prizes");
  await forfeitPayout({ payoutId: opts.payoutId, adminId, reason: opts.reason.trim() });
  revalidatePath("/admin/tournaments");
  return { ok: true };
}

/** Build the prize ledger for a finished event that has none yet. */
export async function generatePayoutsAction(slug: string): Promise<TournamentFormState> {
  try { await requireAdmin(); }
  catch { return { error: "Admin sign-in required." }; }
  const t = await getTournamentBySlug(slug);
  if (!t) return { error: "Tournament not found." };
  if (t.status !== "finished") return { error: "The event has not finished yet." };
  const { generatePayouts } = await import("@/lib/tournaments/prizes");
  const rows = await generatePayouts(t);
  revalidatePath("/admin/tournaments");
  return rows.length > 0
    ? { ok: true, slug }
    : { error: "Nothing to pay — this event has no prize pool." };
}

/**
 * Ask the consenting parent for a delivery address on a prize held
 * under child-safety.md §3 (decision item 11). The win already stands;
 * this is what releases the parcel.
 */
export async function requestPrizeAddressAction(payoutId: string) {
  const adminId = await requireAdmin();
  const { requestPrizeAddress } = await import("@/lib/tournaments/prize-address");
  const out = await requestPrizeAddress(payoutId, adminId);
  revalidatePath("/admin/tournaments");
  return out.ok
    ? {
        ok: true as const,
        message: out.emailed
          ? "Asked the parent for a delivery address."
          : "Request recorded, but no email could be sent from this environment.",
      }
    : { error: out.reason };
}
