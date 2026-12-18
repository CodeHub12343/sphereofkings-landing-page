import {
  TRUST_RANK, type SanctionKind, type SanctionView, type TrustLevel,
} from "./model";

/* =================================================================== *
 * The ONE place that decides what a player may do.
 *
 * Every API route, server action and server component asks this module
 * instead of re-deriving policy from PlayerProfile fields. Three inputs
 * compose into one answer:
 *
 *   1. age + parental consent   (child-safety policy, pre-existing)
 *   2. identity verification    (Persona)
 *   3. live sanctions           (moderation outcomes)
 *
 * lib/safety-gates.ts remains for the consent-only predicates it
 * already serves; this module supersedes it for anything that must
 * also respect verification or sanctions.
 *
 * PURE. No database, no "server-only": the capability tables below are
 * the operating standard in content/policy/child-safety.md expressed as
 * code, and they are exercised directly by lib/trust/conformance.test.mjs.
 * Loading a player's state is lib/trust/state.ts, which is server-only.
 * =================================================================== */

export type Capability =
  | "sign-in"
  | "play-online"
  | "send-challenge"
  | "accept-challenge"
  | "chat"
  | "direct-message"
  | "video-call"
  | "enter-tournament"
  | "enter-paid-tournament"
  | "receive-prize"
  | "publish-public-profile"
  | "appear-on-leaderboard"
  | "publish-creation"
  /**
   * Entering either public contest (the board vote or the invention
   * challenge). Separate from "receive-prize": entering is open to a
   * consented minor, collecting a prize is not.
   */
  | "enter-contest"
  /** Any payment form: digital store, merch checkout, prize entry. */
  | "make-purchase"
  /** A tournament whose scope is worldwide, as opposed to state or national. */
  | "enter-worldwide-tournament";

export interface TrustState {
  playerId: string;
  level: TrustLevel;
  isMinor: boolean;
  consentGranted: boolean;
  /** The live approved verification, if any. Shape kept loose on purpose. */
  verification: { approvedAt?: string; expiresAt?: string;
                  derived?: { countryCode?: string; ageOver18?: boolean } } | null;
  /**
   * Which capability scopes the parent approved (child-safety.md §3,
   * clarified 2026-11-30). Absent on a consent granted before scopes
   * existed, which is read as LEGACY_CONSENT_SCOPES.
   */
  consentScopes?: readonly ConsentScope[];
  /** Latest attempt even if not approved — drives the /me/verify UI. */
  latestAttempt: { status: string; reason?: string; createdAt: string } | null;
  sanctions: SanctionView[];
  strikes: number;
}

/** Minimum trust level each capability requires, independent of age. */
const LEVEL_REQUIRED: Record<Capability, TrustLevel> = {
  "sign-in": "registered",
  "play-online": "registered",
  "send-challenge": "registered",
  "accept-challenge": "registered",
  chat: "registered",
  "direct-message": "registered",
  // A/V with a stranger is the highest-risk surface on the platform:
  // both sides must have passed government-ID verification.
  "video-call": "identity",
  "enter-tournament": "registered",
  // Money in, money out: identity is mandatory for both, which is also
  // what the payout rails and tax reporting need.
  "enter-paid-tournament": "identity",
  "receive-prize": "identity",
  "publish-public-profile": "registered",
  "appear-on-leaderboard": "registered",
  // A confirmed email address. Publishing to a public gallery is the
  // first thing that needs a reachable person behind the account, and
  // since 2026-11-30 an adult can actually get here: confirming the
  // address at signup raises the level. Before that, this level was
  // only reachable through parental consent — which no adult ever does
  // — so gating anything here closed it to every adult on the platform.
  "publish-creation": "email",
  // A contest entry has to be reachable: the winner is notified by
  // email, and one-entry-per-person is only meaningful against a
  // confirmed address.
  "enter-contest": "email",
  "make-purchase": "registered",
  "enter-worldwide-tournament": "registered",
};

/** Which sanction kinds block which capabilities. */
const SANCTION_BLOCKS: Record<SanctionKind, Capability[]> = {
  warning: [],
  "chat-mute": ["chat", "direct-message"],
  "video-ban": ["video-call"],
  "match-ban": ["play-online", "send-challenge", "accept-challenge"],
  "tournament-ban": [
    "enter-tournament", "enter-worldwide-tournament", "enter-paid-tournament", "receive-prize",
  ],
  suspension: [
    "sign-in", "play-online", "send-challenge", "accept-challenge", "chat",
    "direct-message", "video-call", "enter-tournament", "enter-worldwide-tournament",
    "enter-paid-tournament", "publish-public-profile", "appear-on-leaderboard",
    "publish-creation", "make-purchase", "enter-contest",
  ],
  ban: [
    "sign-in", "play-online", "send-challenge", "accept-challenge", "chat",
    "direct-message", "video-call", "enter-tournament", "enter-worldwide-tournament",
    "enter-paid-tournament", "receive-prize", "publish-public-profile",
    "appear-on-leaderboard", "publish-creation", "make-purchase", "enter-contest",
  ],
};

/**
 * Capabilities a minor never gets, even with parental consent.
 *
 * This list IS the "Not available until 18" column of
 * content/policy/child-safety.md §3. Read them side by side:
 *
 *   Tournament entry (worldwide)        → enter-worldwide-tournament
 *   Payment forms (shop, prize entry)   → make-purchase
 *   In-app purchases                    → make-purchase
 *   Puzzle uploads to public gallery    → publish-creation
 *   Replay publishing to public gallery → publish-creation
 *
 * plus video calling and paid competition, which the ADRs put at 18+.
 */
const ADULT_ONLY: Capability[] = [
  "video-call",
  "enter-paid-tournament",
  "receive-prize",
  "make-purchase",
  "enter-worldwide-tournament",
  "publish-creation",
];

/** Capabilities a minor only gets once a parent has granted consent. */
const CONSENT_REQUIRED: Capability[] = [
  "play-online", "send-challenge", "accept-challenge", "chat", "direct-message",
  "enter-tournament", "publish-public-profile", "appear-on-leaderboard",
  // A minor may enter a contest only with recorded parental consent.
  // Prize receipt stays adults-only via "receive-prize".
  "enter-contest",
];

/* ================= per-capability parental consent ================= *
 *
 * child-safety.md §3, as clarified 2026-11-30: consent is recorded per
 * capability, not as one switch. A parent who approved online play has
 * not thereby approved private messaging, and §4 step 3 shows them each
 * capability being requested — so the record has to match what they
 * were shown.
 *
 * Consent "scopes" are coarser than capabilities on purpose: a parent
 * reads four plain choices, not fourteen engineering terms.
 * ===================================================================== */

export type ConsentScope = "play" | "messaging" | "challenges" | "visibility";

export const CONSENT_SCOPES: readonly ConsentScope[] = [
  "play", "messaging", "challenges", "visibility",
];

/** What a parent is actually agreeing to, in their words. */
export const CONSENT_SCOPE_LABELS: Record<ConsentScope, string> = {
  play: "Play matches online against other people",
  messaging: "Send and receive private messages",
  challenges: "Accept challenges from players they have not played before",
  visibility: "Appear on public leaderboards and have a public profile",
};

/** Which scope each consent-gated capability belongs to. */
const CAPABILITY_SCOPE: Partial<Record<Capability, ConsentScope>> = {
  "play-online": "play",
  chat: "play",               // in-match chat travels with playing
  "enter-tournament": "play",
  "direct-message": "messaging",
  "send-challenge": "challenges",
  "accept-challenge": "challenges",
  "publish-public-profile": "visibility",
  "appear-on-leaderboard": "visibility",
  // Entering a public contest puts a name and an entry in front of
  // other people, which is what the "visibility" scope describes to a
  // parent.
  "enter-contest": "visibility",
};

/**
 * The scopes a granted consent covers when the record does not say.
 *
 * A consent granted before scopes existed has no list on it. Treating
 * that as "everything" would silently widen what those parents agreed
 * to; treating it as "nothing" would cut off minors who are already
 * playing. So it means what the §4 flow actually described at the time:
 * play and challenges — and NOT messaging, which §3 has always had at
 * `none` pending specific approval.
 */
export const LEGACY_CONSENT_SCOPES: readonly ConsentScope[] = ["play", "challenges"];

export function scopeFor(cap: Capability): ConsentScope | null {
  return CAPABILITY_SCOPE[cap] ?? null;
}

export function consentCovers(
  state: Pick<TrustState, "consentGranted" | "consentScopes">,
  cap: Capability,
): boolean {
  if (!state.consentGranted) return false;
  const scope = scopeFor(cap);
  if (!scope) return true;
  const granted = state.consentScopes ?? LEGACY_CONSENT_SCOPES;
  return granted.includes(scope);
}

export interface Denial {
  capability: Capability;
  code:
    | "sanctioned" | "needs-consent" | "adults-only"
    | "needs-verification" | "needs-email-confirmation" | "needs-account";
  /** Player-facing sentence. Safe to render verbatim. */
  message: string;
  /** Where to send the player to fix it, when fixable. */
  remedyHref?: string;
  sanction?: SanctionView;
}

/**
 * The core predicate. Returns null when allowed, or a Denial that the
 * caller can turn into a 403 body or an inline explanation.
 */
export function evaluate(state: TrustState, cap: Capability): Denial | null {
  // 1. Sanctions win over everything else.
  for (const s of state.sanctions) {
    if (SANCTION_BLOCKS[s.kind].includes(cap)) {
      return {
        capability: cap,
        code: "sanctioned",
        message: sanctionMessage(s),
        remedyHref: `/me/appeal?sanction=${s.id}`,
        sanction: s,
      };
    }
  }

  // 2. Hard age wall.
  if (state.isMinor && ADULT_ONLY.includes(cap)) {
    return {
      capability: cap,
      code: "adults-only",
      message:
        "This feature is limited to players aged 18 and over. It will unlock on your account automatically once your birth year makes you eligible.",
    };
  }

  // 3. Parental consent for minors — per capability, not one switch.
  if (state.isMinor && CONSENT_REQUIRED.includes(cap) && !consentCovers(state, cap)) {
    const scope = scopeFor(cap);
    const specific = state.consentGranted && scope;
    return {
      capability: cap,
      code: "needs-consent",
      message: specific
        ? `A parent or guardian has approved some things on this account but not this one. Ask them to approve "${CONSENT_SCOPE_LABELS[scope]}".`
        : "This account is under 18 and still needs a parent or guardian to confirm consent before this is available.",
      remedyHref: "/me/consent",
    };
  }

  // 4. Trust level.
  const need = LEVEL_REQUIRED[cap];
  if (TRUST_RANK[state.level] < TRUST_RANK[need]) {
    if (need === "identity" || need === "trusted") {
      return {
        capability: cap,
        code: "needs-verification",
        message:
          "Verify your identity to unlock this. Verification takes about two minutes and uses a government ID plus a selfie, handled by our verification partner.",
        remedyHref: "/me/verify",
      };
    }
    if (need === "email") {
      return {
        capability: cap,
        code: "needs-email-confirmation",
        message:
          "Confirm your email address to unlock this. We sent a link when you signed up — you can ask for a fresh one on your account page.",
        remedyHref: "/me#email",
      };
    }
    return {
      capability: cap,
      code: "needs-account",
      message: "Sign in to unlock this.",
      remedyHref: "/signin",
    };
  }

  return null;
}

export function sanctionMessage(s: SanctionView): string {
  const until = s.expiresAt
    ? ` until ${new Date(s.expiresAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`
    : " indefinitely";
  switch (s.kind) {
    case "ban":
      return "This account has been permanently closed for breaching the community rules. You can appeal this decision.";
    case "suspension":
      return `This account is suspended${until}. You can appeal this decision.`;
    case "chat-mute":
      return `Chat and messages are disabled on this account${until}.`;
    case "video-ban":
      return `Video calling is disabled on this account${until}.`;
    case "match-ban":
      return `Online matchmaking is disabled on this account${until}.`;
    case "tournament-ban":
      return `Tournament entry is disabled on this account${until}.`;
    case "warning":
      return "A moderator has issued a warning on this account.";
  }
}

/** True when the player holds a live, approved identity verification. */
export function isIdentityVerified(state: TrustState): boolean {
  return TRUST_RANK[state.level] >= TRUST_RANK.identity;
}

/**
 * Escalation ladder. A moderator can override, but this is the default
 * the admin UI pre-selects so outcomes stay consistent between people.
 */
export function recommendedSanction(strikes: number): { kind: SanctionKind; days?: number } {
  if (strikes <= 0) return { kind: "warning" };
  if (strikes === 1) return { kind: "chat-mute", days: 3 };
  if (strikes === 2) return { kind: "suspension", days: 7 };
  if (strikes === 3) return { kind: "suspension", days: 30 };
  return { kind: "ban" };
}
