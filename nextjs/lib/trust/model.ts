/* The vocabulary the trust policy is written in.
 *
 * Pure data and types only — no database, no "server-only" — so the
 * policy module that reads it can be exercised by a test suite the way
 * the game engines are. content/policy/child-safety.md is the document
 * this vocabulary serves.
 */

/**
 * Trust levels are ordered — a gate asks for a MINIMUM level.
 *
 *   0 anonymous   no account
 *   1 registered  email + password, nothing proven
 *   2 email       email round-trip proven (consent mail)
 *   3 identity    government ID + selfie matched by the provider
 *   4 trusted     identity + clean record + minimum activity
 */
export type TrustLevel = "anonymous" | "registered" | "email" | "identity" | "trusted";

export const TRUST_RANK: Record<TrustLevel, number> = {
  anonymous: 0, registered: 1, email: 2, identity: 3, trusted: 4,
};

/** The enforceable half of a moderation decision. */
export type SanctionKind =
  | "warning"        // recorded, surfaced once, no capability loss
  | "chat-mute"      // cannot send chat / DMs
  | "video-ban"      // cannot start or join A/V calls
  | "match-ban"      // cannot start or accept matches
  | "tournament-ban"
  | "suspension"     // cannot sign in for the duration
  | "ban";           // permanent account termination

export const SANCTION_LABELS: Record<SanctionKind, string> = {
  warning: "Warning",
  "chat-mute": "Chat muted",
  "video-ban": "Video disabled",
  "match-ban": "Matchmaking disabled",
  "tournament-ban": "Tournaments disabled",
  suspension: "Account suspended",
  ban: "Account banned",
};

/** The part of a sanction the policy actually reads. */
export interface SanctionView {
  id: string;
  kind: SanctionKind;
  reason: string;
  expiresAt?: string;
}
