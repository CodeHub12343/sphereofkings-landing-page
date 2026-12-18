/* =================================================================== *
 * The legal shape of a competitive event.
 *
 * None of this is legal advice and none of it is a substitute for an
 * opinion from counsel in each market you operate in. What it does is
 * make the compliance decisions EXPLICIT, VERSIONED and ENFORCED in
 * code, so an operator can hand a lawyer one file and get a yes or a
 * list of changes — instead of discovering the policy was only ever in
 * someone's head.
 *
 * Three ideas carry the whole model:
 *
 *   1. SKILL, NOT CHANCE. A paid-entry event with a prize is a lottery
 *      in most jurisdictions if the outcome turns on chance. Every
 *      Sphere of Kings event is decided by play: seeding is by rating,
 *      byes go to the higher seed, and ties are broken by another game,
 *      never a coin toss or a draw.
 *
 *   2. ELIGIBILITY IS CHECKED BEFORE MONEY MOVES. Age, identity,
 *      jurisdiction and self-exclusion are evaluated at registration,
 *      and the decision is snapshotted onto the entry.
 *
 *   3. PRIZES ARE ACCOUNTED FOR. Pool, split, withholding thresholds
 *      and payment state are records, not spreadsheets.
 *
 * Pure module — safe to import on the client so the rules page and the
 * server agree to the letter.
 * =================================================================== */

import type {
  Eligibility, PrizeSlot, Region, Tournament,
} from "@/lib/db/collections/tournaments";
import { defaultAwardTable, NO_CASH_SENTENCE, prizeLines } from "./awards";

/** Bump when the standard rules text changes in any material way. */
export const CURRENT_RULESET_VERSION = "2026.11-r1";
export const CURRENT_TERMS_VERSION = "2026.11-t1";

/**
 * Countries where we do not offer PAID-entry prize competition by
 * default. Starting posture is deliberately conservative: comprehensive
 * sanctions regimes, plus markets where paid skill contests need a
 * local gambling licence we do not hold.
 *
 * This is a configurable default, not a legal conclusion. Review with
 * counsel per market before relaxing any entry.
 */
export const PAID_ENTRY_EXCLUDED_COUNTRIES: string[] = [
  // Comprehensive sanctions / embargo.
  "CU", "IR", "KP", "SY", "RU", "BY",
  // Paid skill-prize competition requires local licensing.
  "AU", "BE", "GR", "IT", "NL", "NO", "PL", "PT", "TR", "SG", "MY", "TH", "IN",
  "AE", "SA", "QA", "KW", "BH", "OM", "EG", "PK", "ID", "BR", "MX",
];

/**
 * US states that restrict paid-entry skill contests with prizes. This is
 * the conservative union of the lists commonly excluded by paid skill
 * contests in the US; several are arguable, and narrowing them is a
 * legal decision, not an engineering one.
 */
export const PAID_ENTRY_EXCLUDED_US_STATES: string[] = [
  "AZ", "AR", "CT", "DE", "FL", "LA", "MD", "MT", "SC", "SD", "TN", "WA",
];

/** Minimum age for a paid-entry or prize-bearing event. */
export const PAID_ENTRY_MIN_AGE = 18;
/** Minimum age to enter a free, prize-free event (with consent if minor). */
export const FREE_ENTRY_MIN_AGE = 13;

/** US 1099-MISC reporting threshold for prize income, in minor units. */
export const US_TAX_FORM_THRESHOLD_MINOR = 60_000; // $600.00

/** Default platform rake on fee-funded pools, in basis points. */
export const DEFAULT_RAKE_BPS = 1000; // 10%

/* ----------------------------- Prize tables ------------------------ */

/**
 * Standard payout ladders by field size. Top-heavy enough to be worth
 * winning, flat enough that a deep run is still rewarded.
 */
export function defaultPrizeTable(size: number): PrizeSlot[] {
  if (size <= 4) {
    return [
      { place: 1, shareBps: 7000 },
      { place: 2, shareBps: 3000 },
    ];
  }
  if (size <= 8) {
    return [
      { place: 1, shareBps: 5000 },
      { place: 2, shareBps: 3000 },
      { place: 3, shareBps: 2000 },
    ];
  }
  if (size <= 16) {
    return [
      { place: 1, shareBps: 4500 },
      { place: 2, shareBps: 2500 },
      { place: 3, shareBps: 1500 },
      { place: 4, shareBps: 1000 },
      { place: 5, shareBps: 500 },
    ];
  }
  return [
    { place: 1, shareBps: 4000 },
    { place: 2, shareBps: 2200 },
    { place: 3, shareBps: 1300 },
    { place: 4, shareBps: 900 },
    { place: 5, shareBps: 600 },
    { place: 6, shareBps: 500 },
    { place: 7, shareBps: 300 },
    { place: 8, shareBps: 200 },
  ];
}

export function prizeTableIsValid(table: PrizeSlot[]): boolean {
  if (table.length === 0) return false;
  const sum = table.reduce((n, s) => n + s.shareBps, 0);
  const places = new Set(table.map((s) => s.place));
  return sum === 10_000 && places.size === table.length && table.every((s) => s.place >= 1);
}

/** Prize pool from fee income after rake, in minor units. */
export function poolFromFees(opts: {
  entryFeeMinor: number;
  paidEntries: number;
  rakeBps?: number;
}): number {
  const gross = opts.entryFeeMinor * opts.paidEntries;
  const rake = Math.round((gross * (opts.rakeBps ?? DEFAULT_RAKE_BPS)) / 10_000);
  return Math.max(0, gross - rake);
}

/** Split a pool across a prize table. Rounding remainder goes to 1st. */
export function splitPool(poolMinor: number, table: PrizeSlot[]): Array<{ place: number; amountMinor: number; inKind?: string }> {
  const rows = table
    .slice()
    .sort((a, b) => a.place - b.place)
    .map((slot) => ({
      place: slot.place,
      amountMinor: Math.floor((poolMinor * slot.shareBps) / 10_000),
      inKind: slot.inKind,
    }));
  const allocated = rows.reduce((n, r) => n + r.amountMinor, 0);
  const remainder = poolMinor - allocated;
  if (remainder > 0 && rows.length > 0) rows[0].amountMinor += remainder;
  return rows;
}

/* ----------------------------- Eligibility ------------------------- */

export function defaultEligibility(opts: {
  paid: boolean;
  regions?: Region[];
}): Eligibility {
  return {
    minAge: opts.paid ? PAID_ENTRY_MIN_AGE : FREE_ENTRY_MIN_AGE,
    verifiedOnly: opts.paid,
    regions: opts.regions ?? [],
    excludedCountryCodes: opts.paid ? [...PAID_ENTRY_EXCLUDED_COUNTRIES] : [],
    excludedUsStates: opts.paid ? [...PAID_ENTRY_EXCLUDED_US_STATES] : [],
  };
}

export function isPaidEvent(t: Tournament): boolean {
  return (t.entryFeeMinor ?? 0) > 0;
}

export function hasPrizes(t: Tournament): boolean {
  return (t.prizePoolMinor ?? 0) > 0 || !!t.prizeDescription;
}

export interface EligibilityInput {
  tournament: Tournament;
  player: {
    id: string;
    isMinor: boolean;
    consentGranted: boolean;
    region?: string;
    yearOfBirth: number;
  };
  /** From the live identity verification, when one exists. */
  verified: boolean;
  countryCode?: string;
  usState?: string;
  rating?: number;
  /** Live sanction kinds on the account. */
  sanctions: string[];
}

export interface EligibilityVerdict {
  eligible: boolean;
  /** Player-facing blockers, in the order they should be fixed. */
  blockers: string[];
  /** Machine codes for the entry snapshot and analytics. */
  codes: string[];
}

/**
 * The single eligibility decision. Called at registration, and again
 * before a prize is paid — a player who was eligible on entry but has
 * since been banned does not collect.
 */
export function evaluateEligibility(input: EligibilityInput): EligibilityVerdict {
  const { tournament: t, player } = input;
  const rules = t.eligibility ?? defaultEligibility({ paid: isPaidEvent(t) });
  const blockers: string[] = [];
  const codes: string[] = [];

  const age = new Date().getUTCFullYear() - player.yearOfBirth;

  if (input.sanctions.includes("ban") || input.sanctions.includes("suspension")) {
    blockers.push("Your account is restricted and cannot enter competitive events.");
    codes.push("sanctioned");
  }
  if (input.sanctions.includes("tournament-ban")) {
    blockers.push("Tournament entry is disabled on your account.");
    codes.push("tournament-ban");
  }

  if (age < rules.minAge) {
    blockers.push(`This event is restricted to players aged ${rules.minAge} and over.`);
    codes.push("under-age");
  }
  if (player.isMinor && !player.consentGranted) {
    blockers.push("A parent or guardian must confirm consent before you can enter a tournament.");
    codes.push("needs-consent");
  }
  // child-safety.md §3: "Tournament entry (worldwide scope) — Blocked —
  // Not available until 18." The registration route has enforced this
  // since Phase 3, but this function did not, so the rules page and the
  // register button told a consented 15-year-old they were eligible and
  // the route then refused them. Both paths now read the same rule.
  if (player.isMinor && t.region === "global") {
    blockers.push(
      "Worldwide events are open to players aged 18 and over. Events in your own region are open to you.",
    );
    codes.push("worldwide-adults-only");
  }

  if (rules.verifiedOnly && !input.verified) {
    blockers.push(
      "This event requires a verified identity. Verification takes about two minutes and uses a government ID plus a selfie.",
    );
    codes.push("needs-verification");
  }

  if (rules.regions.length > 0) {
    const region = (player.region ?? "global") as Region;
    if (!rules.regions.includes(region)) {
      blockers.push("This event is limited to players in another region.");
      codes.push("region-restricted");
    }
  }

  const country = (input.countryCode ?? "").toUpperCase();
  if (country && rules.excludedCountryCodes.includes(country)) {
    blockers.push(
      "Paid-entry prize competition is not currently offered in your country. Free events remain open to you.",
    );
    codes.push("country-excluded");
  }
  const state = (input.usState ?? "").toUpperCase();
  if (country === "US" && state && rules.excludedUsStates.includes(state)) {
    blockers.push(
      "Paid-entry prize competition is not currently offered in your state. Free events remain open to you.",
    );
    codes.push("state-excluded");
  }
  // A paid event we cannot place geographically is a refusal, not a
  // guess: entering the wrong jurisdiction is the expensive mistake.
  if (isPaidEvent(t) && !country) {
    blockers.push(
      "We could not confirm which country you are entering from. Complete identity verification to enter paid events.",
    );
    codes.push("jurisdiction-unknown");
  }

  if (rules.minRating !== undefined && (input.rating ?? 0) < rules.minRating) {
    blockers.push(`This event has a minimum rating of ${Math.round(rules.minRating)}.`);
    codes.push("below-rating-floor");
  }
  if (rules.maxRating !== undefined && (input.rating ?? 0) > rules.maxRating) {
    blockers.push(`This event has a rating ceiling of ${Math.round(rules.maxRating)}.`);
    codes.push("above-rating-cap");
  }

  if (isPaidEvent(t) && t.skillBasedOnly === false) {
    blockers.push("This event is not open for paid entry.");
    codes.push("not-skill-based");
  }

  return { eligible: blockers.length === 0, blockers, codes };
}

/** Whether a prize payment needs a tax form before it can be released. */
export function needsTaxForm(opts: {
  countryCode?: string;
  yearToDatePaidMinor: number;
  thisPayoutMinor: number;
}): boolean {
  if ((opts.countryCode ?? "").toUpperCase() !== "US") return false;
  return opts.yearToDatePaidMinor + opts.thisPayoutMinor >= US_TAX_FORM_THRESHOLD_MINOR;
}

/* ------------------------------ Rules text -------------------------- */

export interface RulesSection {
  heading: string;
  body: string[];
}

/**
 * The event rules, generated from the tournament's own configuration so
 * the published text can never drift from what the software enforces.
 * This is the document an entrant accepts, and the version string on it
 * is stored on the entry.
 */
export function rulesDocument(t: Tournament): { version: string; sections: RulesSection[] } {
  const paid = isPaidEvent(t);
  const rules = t.eligibility ?? defaultEligibility({ paid });
  const fee = paid ? money(t.entryFeeMinor ?? 0) : "free";
  const pool = (t.prizePoolMinor ?? 0) > 0 ? money(t.prizePoolMinor ?? 0) : null;
  const table = t.prizeTable ?? (pool ? defaultPrizeTable(t.size) : []);

  const sections: RulesSection[] = [
    {
      heading: "1. The competition",
      body: [
        `${t.name} is a ${t.size}-player single-elimination ${t.game.replace(/-/g, " ")} competition run by Sphere of Kings.`,
        `Registration opens ${fmt(t.registrationOpensAt)} and closes ${fmt(t.registrationClosesAt)}. Play begins ${fmt(t.startsAt)}.`,
        "All times are shown in your own time zone and stored in UTC.",
      ],
    },
    {
      heading: "2. Skill, not chance",
      body: [
        "Every result in this competition is determined by play. The bracket is seeded by each entrant's current rating, a bye in an incomplete round goes to the higher seed, and a tie is resolved by playing again — never by a draw, a toss or any other element of chance.",
        "No wager is placed on any outcome. An entry fee, where one applies, pays for participation in the competition and is not a stake.",
      ],
    },
    {
      heading: "3. Who may enter",
      body: [
        `Entry is open to players aged ${rules.minAge} and over.`,
        rules.verifiedOnly
          ? "Entrants must hold a completed identity verification on their Sphere of Kings account before the bracket is drawn."
          : "No identity verification is required for this event.",
        rules.regions.length > 0
          ? `Entry is limited to the following regions: ${rules.regions.join(", ")}.`
          : "Entry is open worldwide, subject to the exclusions below.",
        t.region === "global"
          ? "A worldwide event is open to players aged 18 and over. Players aged 13 to 17 may enter events in their own region."
          : "",
        paid
          ? "Paid entry is not offered where local law restricts paid skill competition with prizes. Residents of excluded jurisdictions may enter free events and may not enter this one."
          : "No jurisdiction is excluded from this free event.",
        "Employees of Sphere of Kings, their immediate families and anyone involved in running the event may not enter a prize-bearing competition.",
        "One account per person. Entering with more than one account voids every entry and any prize.",
      ],
    },
    {
      heading: "4. Entry fee",
      body: paid
        ? [
            `The entry fee is ${fee} per player, taken at registration.`,
            "A seat is reserved only once payment has cleared. If an event is cancelled, or if you withdraw before registration closes, the fee is refunded in full to the original payment method.",
            "Once the bracket is drawn the fee is non-refundable, because the field has been set around your entry.",
            t.freeEntryAvailable
              ? "A free alternative method of entry is available on request to anyone eligible to compete; a free entrant has exactly the same chance of winning and the same prize entitlement as a paying one."
              : "",
          ].filter(Boolean)
        : ["This event is free to enter. No purchase is necessary and no purchase improves your chance of winning."],
    },
    {
      heading: "5. Prizes",
      body: pool
        ? [
            `The advertised prize pool is ${pool}.`,
            ...table.map(
              (slot) =>
                `Place ${slot.place}: ${money(Math.floor(((t.prizePoolMinor ?? 0) * slot.shareBps) / 10_000))}${slot.inKind ? ` plus ${slot.inKind}` : ""}.`,
            ),
            t.prizeSponsor ? `Prizes for this event are supported by ${t.prizeSponsor}.` : "",
            "A prize is paid to the verified account holder only, and cannot be transferred, assigned or exchanged.",
            "Prizes are paid within thirty days of the final, once identity is confirmed and any tax documentation required in your country has been provided. Winners are responsible for any tax due on a prize.",
            "A prize is withheld while an investigation into cheating, multi-accounting or account sharing is open, and is forfeited if the investigation is upheld.",
          ].filter(Boolean)
        : [
            // ADR-0003: the launch prize model. Generated from the
            // event's own award table so the published promise and the
            // ledger that delivers it cannot drift apart.
            ...prizeLines(t.awardTable ?? defaultAwardTable(t.size)),
            t.prizeDescription ?? "",
            NO_CASH_SENTENCE,
            "A prize is awarded to the account holder only and cannot be transferred, assigned or exchanged for money.",
            "A posted prize won by a player under 18 is held until a parent or guardian confirms the delivery address.",
            "A prize is withheld while an investigation into cheating, multi-accounting or account sharing is open, and is forfeited if the investigation is upheld.",
          ].filter(Boolean),
    },
    {
      heading: "6. Playing your matches",
      body: [
        "Each round has a published window. A player who has not completed their match inside the window forfeits it; if neither player has moved, the higher seed advances.",
        "Each turn has a time limit, enforced by the server. Letting a turn clock expire loses the game.",
        "Outside assistance of any kind — another person, an engine, a solver, or a second account — is cheating and voids your entry.",
        "A disconnection does not forfeit your match while time remains on your clock. Reconnect and continue.",
      ],
    },
    {
      heading: "7. Conduct",
      body: [
        "The community rules apply inside a tournament exactly as they do everywhere else on the platform.",
        "Abuse, harassment, stalling, collusion or deliberately losing to affect another player's standing results in removal from the event and forfeiture of any prize.",
        "Decisions on conduct are made by the tournament organiser. You may appeal any decision that restricts your account.",
      ],
    },
    {
      heading: "8. Changes, cancellation and disputes",
      body: [
        "We may postpone or cancel an event for technical or safety reasons. If a paid event is cancelled before the bracket is drawn, every fee is refunded. If it is cancelled after play has begun, the prize pool is divided among the players still active, in proportion to the published prize table.",
        "The rules in force for your entry are the version you accepted at registration. Later changes do not apply to an entry already made.",
        `This document is version ${t.rulesetVersion ?? CURRENT_RULESET_VERSION}.`,
        "Questions, corrections and disputes go to the tournament organiser through the support address on the site, and are answered by a person.",
      ],
    },
  ];

  return { version: t.rulesetVersion ?? CURRENT_RULESET_VERSION, sections };
}

export function money(minor: number, currency: "USD" = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100);
  } catch {
    return `$${(minor / 100).toFixed(2)}`;
  }
}

function fmt(iso: string): string {
  try {
    return new Date(iso).toUTCString().replace("GMT", "UTC");
  } catch {
    return iso;
  }
}
