import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";
import type { GameId } from "./players";
import { Bracket, TournamentSize } from "@/lib/tournaments/bracket";
import type { Award, AwardSlot } from "@/lib/tournaments/awards";

export type TournamentStatus =
  | "upcoming"      // not yet open for registration
  | "registration"  // accepting entries
  | "active"        // bracket seeded, matches in play
  | "finished"
  | "cancelled";

export type TournamentFormat = "single-elim";

export type Region =
  | "global" | "na" | "sa" | "eu" | "africa" | "asia" | "oceania";

export const REGIONS: Region[] = ["global", "na", "sa", "eu", "africa", "asia", "oceania"];

export const REGION_LABELS: Record<Region, string> = {
  global: "Global",
  na: "North America",
  sa: "South America",
  eu: "Europe",
  africa: "Africa",
  asia: "Asia",
  oceania: "Oceania",
};

/* ------------------------- Legal / prize model --------------------- *
 * Everything below is additive and optional, so tournaments created
 * before this existed keep loading. A tournament with no entryFeeMinor
 * and no prizePoolMinor is a free, prize-free ladder event and skips
 * the whole eligibility and payout apparatus.
 * ------------------------------------------------------------------ */

export interface PrizeSlot {
  /** 1 = winner, 2 = runner-up, and so on. */
  place: number;
  /** Share of the prize pool in basis points (10000 = 100%). */
  shareBps: number;
  /** Optional non-cash prize for this place. */
  inKind?: string;
}

export interface Eligibility {
  /** Minimum age in years. Paid events are 18+ by policy. */
  minAge: number;
  /** Require a live identity verification. Forced true for paid events. */
  verifiedOnly: boolean;
  /** Allowed platform regions; empty means any. */
  regions: Region[];
  /**
   * ISO-3166-1 alpha-2 country codes that may not enter. Defaults come
   * from lib/tournaments/legal.ts and are overridable per event.
   */
  excludedCountryCodes: string[];
  /** US state codes excluded from PAID entry. */
  excludedUsStates: string[];
  /** Rating band, when the event is seeded by skill. */
  minRating?: number;
  maxRating?: number;
}

export interface Tournament {
  _id?: ObjectId;
  slug: string;
  name: string;
  game: GameId;
  format: TournamentFormat;
  size: TournamentSize;
  region: Region;
  status: TournamentStatus;
  // Scheduling: all ISO strings — timezone-safe.
  registrationOpensAt: string;
  registrationClosesAt: string;
  startsAt: string;
  endedAt?: string;
  description?: string;
  bracket: Bracket | null;

  /* ---- Entry, prizes and the paperwork around them ---- */

  /** Entry fee in minor units (cents). Absent / 0 = free to enter. */
  entryFeeMinor?: number;
  currency?: "USD";
  /**
   * Total prize pool in minor units. For a fee-funded event this is
   * normally entryFeeMinor x size x (1 - rakeBps/10000), but it is
   * stored explicitly so the advertised pool is never a derived guess.
   */
  prizePoolMinor?: number;
  /** Platform share of fee income, in basis points. 0 for a pure pass-through. */
  rakeBps?: number;
  /** How the pool is split. Shares must sum to 10000. */
  prizeTable?: PrizeSlot[];
  /** Non-cash prize summary shown on the listing. */
  prizeDescription?: string;
  /**
   * The launch prize model — ADR-0003. Non-cash awards per place, from
   * the five kinds the ADR names. Free text in `prizeDescription` is
   * still honoured for older events, but this is what the ledger and
   * the generated rules read; see lib/tournaments/awards.ts.
   */
  awardTable?: AwardSlot[];
  /** Sponsor credited on the prize, if any. */
  prizeSponsor?: string;

  eligibility?: Eligibility;

  /** Versioned rules + terms the entrant accepts at registration. */
  rulesetVersion?: string;
  termsVersion?: string;

  /**
   * A paid event must be skill-based with no element of chance, or it
   * becomes a lottery in most jurisdictions. Seeding is by rating and
   * every tie is broken by play, never by draw — this flag records that
   * the event was designed that way and is asserted at creation.
   */
  skillBasedOnly?: boolean;
  /**
   * Alternative free method of entry. Required where a prize event
   * cannot lawfully charge for entry; the AMOE path grants a free seat.
   */
  freeEntryAvailable?: boolean;

  /** Set once prizes have been recorded as paid. */
  payoutsCompletedAt?: string;

  championPlayerId?: string;
  championUsername?: string;
  championDisplayName?: string;
  createdAt: string;
  createdByAdminId: string;
}

export type EntryPaymentState = "not-required" | "pending" | "paid" | "refunded" | "failed";

export interface TournamentEntry {
  _id?: ObjectId;
  tournamentId: string; // slug
  playerId: string;
  username: string;
  displayName: string;
  region: Region;
  ratingAtEntry: number;
  seed?: number; // assigned when bracket is drawn
  status: "registered" | "eliminated" | "winner" | "withdrawn";
  registeredAt: string;

  /* ---- Entry-fee state ---- */
  payment?: EntryPaymentState;
  entryFeeMinor?: number;
  stripePaymentIntentId?: string;
  paidAt?: string;
  refundedAt?: string;
  /** True when the seat came through the free alternative method of entry. */
  freeEntry?: boolean;

  /* ---- The record that makes the entry defensible ---- */
  /** Exact ruleset + terms version the entrant accepted. */
  termsVersion?: string;
  rulesetVersion?: string;
  termsAcceptedAt?: string;
  termsAcceptedIp?: string;
  /** Country/state asserted at entry time, from verification where present. */
  countryCode?: string;
  usState?: string;
  /** Snapshot of the eligibility decision, for dispute resolution. */
  eligibilitySnapshot?: string[];
}

/** One prize payment owed or made to a finishing player. */
export interface TournamentPayout {
  _id?: ObjectId;
  id: string;
  tournamentId: string;
  playerId: string;
  username: string;
  place: number;
  /** Zero for a non-cash award row, which is every launch event. */
  amountMinor: number;
  currency: "USD";
  inKind?: string;
  /**
   * Non-cash awards owed for this place (ADR-0003). An automatic award
   * (title, badge, champions page) is written straight to "paid" with
   * method "automatic"; one that a person must hand over sits at
   * "owed" until the admin console records it.
   */
  awards?: Award[];
  status: "owed" | "paid" | "withheld" | "forfeited";
  /** Why a payout is withheld — unverified identity, open investigation. */
  withheldReason?: string;
  /**
   * Set when this player's cumulative prize income for the calendar year
   * crosses the US 1099-MISC reporting threshold and a tax form is
   * therefore required before payment.
   */
  taxFormRequired?: boolean;
  method?: string;
  reference?: string;
  createdAt: string;
  paidAt?: string;
  recordedByAdminId?: string;
}

export async function ensureTournamentIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<Tournament>("tournaments").createIndex({ slug: 1 }, { unique: true }),
    db.collection<Tournament>("tournaments").createIndex({ status: 1, startsAt: 1 }),
    db.collection<Tournament>("tournaments").createIndex({ region: 1, status: 1 }),
    db.collection<TournamentEntry>("tournamentEntries").createIndex({ tournamentId: 1, playerId: 1 }, { unique: true }),
    db.collection<TournamentEntry>("tournamentEntries").createIndex({ playerId: 1 }),
    db.collection<TournamentPayout>("tournamentPayouts").createIndex({ id: 1 }, { unique: true }),
    db.collection<TournamentPayout>("tournamentPayouts").createIndex({ tournamentId: 1, place: 1 }),
    db.collection<TournamentPayout>("tournamentPayouts").createIndex({ playerId: 1, createdAt: -1 }),
    db.collection<TournamentPayout>("tournamentPayouts").createIndex({ status: 1 }),
  ]);
}

export async function createTournament(t: Tournament): Promise<void> {
  const db = await getDb();
  await db.collection<Tournament>("tournaments").insertOne(t);
}

export async function getTournamentBySlug(slug: string): Promise<Tournament | null> {
  const db = await getDb();
  return db.collection<Tournament>("tournaments").findOne({ slug }, { projection: { _id: 0 } });
}

export async function listTournaments(filter?: { status?: TournamentStatus; region?: Region }): Promise<Tournament[]> {
  const db = await getDb();
  const q: Record<string, unknown> = {};
  if (filter?.status) q.status = filter.status;
  if (filter?.region) q.region = filter.region;
  return db
    .collection<Tournament>("tournaments")
    .find(q, { projection: { _id: 0 } })
    .sort({ startsAt: 1 })
    .toArray();
}

export async function updateTournament(slug: string, patch: Partial<Tournament>): Promise<void> {
  const db = await getDb();
  await db.collection<Tournament>("tournaments").updateOne({ slug }, { $set: patch });
}

export async function listChampions(limit = 50): Promise<Tournament[]> {
  const db = await getDb();
  return db
    .collection<Tournament>("tournaments")
    .find({ status: "finished", championPlayerId: { $exists: true } }, { projection: { _id: 0 } })
    .sort({ endedAt: -1 })
    .limit(limit)
    .toArray();
}

/* ----------------------------- Entries ----------------------------- */

export async function registerEntry(e: TournamentEntry): Promise<void> {
  const db = await getDb();
  await db.collection<TournamentEntry>("tournamentEntries").insertOne(e);
}

export async function listEntries(tournamentId: string): Promise<TournamentEntry[]> {
  const db = await getDb();
  return db
    .collection<TournamentEntry>("tournamentEntries")
    .find({ tournamentId }, { projection: { _id: 0 } })
    .toArray();
}

export async function entryFor(tournamentId: string, playerId: string): Promise<TournamentEntry | null> {
  const db = await getDb();
  return db
    .collection<TournamentEntry>("tournamentEntries")
    .findOne({ tournamentId, playerId }, { projection: { _id: 0 } });
}

export async function updateEntry(
  tournamentId: string,
  playerId: string,
  patch: Partial<TournamentEntry>,
): Promise<void> {
  const db = await getDb();
  await db
    .collection<TournamentEntry>("tournamentEntries")
    .updateOne({ tournamentId, playerId }, { $set: patch });
}

/* ----------------------------- Payouts ----------------------------- */

export async function insertPayouts(rows: TournamentPayout[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await getDb();
  await db.collection<TournamentPayout>("tournamentPayouts").insertMany(rows, { ordered: false });
}

export async function listPayouts(tournamentId?: string): Promise<TournamentPayout[]> {
  const db = await getDb();
  const q: Record<string, unknown> = {};
  if (tournamentId) q.tournamentId = tournamentId;
  return db.collection<TournamentPayout>("tournamentPayouts")
    .find(q, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(300).toArray();
}

export async function updatePayout(id: string, patch: Partial<TournamentPayout>): Promise<void> {
  const db = await getDb();
  await db.collection<TournamentPayout>("tournamentPayouts").updateOne({ id }, { $set: patch });
}

/** Total prize money already PAID to a player in a calendar year. */
export async function prizeIncomeMinorForYear(playerId: string, year: number): Promise<number> {
  const db = await getDb();
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const rows = await db.collection<TournamentPayout>("tournamentPayouts")
    .find({ playerId, status: "paid", paidAt: { $gte: from, $lt: to } })
    .project<{ amountMinor: number }>({ amountMinor: 1 })
    .toArray();
  return rows.reduce((n, r) => n + (r.amountMinor ?? 0), 0);
}

/** Entries that have actually secured a seat (free, or fee paid). */
export async function listConfirmedEntries(tournamentId: string): Promise<TournamentEntry[]> {
  const entries = await listEntries(tournamentId);
  return entries.filter(
    (e) => e.status !== "withdrawn" &&
      (!e.payment || e.payment === "not-required" || e.payment === "paid"),
  );
}

export async function findEntryByPaymentIntent(
  intentId: string,
): Promise<TournamentEntry | null> {
  const db = await getDb();
  return db.collection<TournamentEntry>("tournamentEntries")
    .findOne({ stripePaymentIntentId: intentId }, { projection: { _id: 0 } });
}
