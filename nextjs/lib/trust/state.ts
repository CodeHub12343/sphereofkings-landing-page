import "server-only";
import type { PlayerProfile } from "@/lib/db/collections/players";
import {
  activeSanctions, activeVerification, latestVerification, strikeCount,
  type PlayerVerification,
} from "@/lib/db/collections/trust";
import type { TrustLevel } from "./model";
import { evaluate, type Capability, type Denial, type TrustState } from "./policy";

/* Loading a player's trust state from the database.
 *
 * Split from policy.ts so the policy itself — the capability tables
 * that encode content/policy/child-safety.md — stays pure and testable.
 */

const TRUSTED_MIN_STRIKE_FREE_DAYS = 90;

export async function loadTrustState(p: PlayerProfile): Promise<TrustState> {
  const [verification, latestAttempt, sanctions, strikes] = await Promise.all([
    activeVerification(p.id),
    latestVerification(p.id),
    activeSanctions(p.id),
    strikeCount(p.id),
  ]);
  return {
    playerId: p.id,
    level: deriveLevel(p, verification, strikes),
    isMinor: !!p.isMinor,
    consentGranted: p.consentStatus === "parental-granted",
    consentScopes: p.consentScopes as TrustState["consentScopes"],
    verification: verification
      ? {
          approvedAt: verification.approvedAt,
          expiresAt: verification.expiresAt,
          derived: verification.derived,
        }
      : null,
    latestAttempt: latestAttempt
      ? {
          status: latestAttempt.status,
          reason: latestAttempt.reason,
          createdAt: latestAttempt.createdAt,
        }
      : null,
    sanctions: sanctions.map((s) => ({
      id: s.id, kind: s.kind, reason: s.reason, expiresAt: s.expiresAt,
    })),
    strikes,
  };
}

function deriveLevel(
  p: PlayerProfile,
  verification: PlayerVerification | null,
  strikes: number,
): TrustLevel {
  if (verification && verification.status === "approved") {
    const approvedAt = verification.approvedAt ? Date.parse(verification.approvedAt) : Date.now();
    const seasoned = Date.now() - approvedAt > TRUSTED_MIN_STRIKE_FREE_DAYS * 86400_000;
    return strikes === 0 && seasoned ? "trusted" : "identity";
  }
  // A confirmed email address — the account holder followed a link sent
  // to it — or a granted parental consent, which is the same round trip
  // made by a parent. Until the confirmation step existed only the
  // second route could reach this level, so every adult was stuck at
  // "registered" and anything gated here was closed to all of them.
  if (p.emailConfirmedAt) return "email";
  if (p.consentStatus === "parental-granted") return "email";
  return "registered";
}

/** Load state + evaluate in one call. */
export async function can(p: PlayerProfile, cap: Capability): Promise<Denial | null> {
  return evaluate(await loadTrustState(p), cap);
}
