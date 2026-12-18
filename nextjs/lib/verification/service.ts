import "server-only";
import { randomUUID } from "crypto";
import { findPlayerById } from "@/lib/db/collections/players";
import {
  ensureTrustIndexes, findVerification, findVerificationByInquiry, insertVerification,
  latestVerification, updateVerification,
  type PlayerVerification, type VerificationStatus,
} from "@/lib/db/collections/trust";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { pushNotification } from "@/lib/notifications";
import { createInquiry, VERIFICATION_TTL_DAYS, hasPersona, personaTemplateId } from "./persona";

/* =================================================================== *
 * Verification lifecycle. The only module allowed to flip a
 * verification row's status, so audit + notification can never be
 * forgotten by a caller.
 * =================================================================== */

/** Statuses that mean "an attempt is already in flight". */
const IN_FLIGHT: VerificationStatus[] = ["created", "pending", "processing", "needs-review"];

export interface StartResult {
  verification: PlayerVerification;
  hostedUrl: string;
  mock: boolean;
  /** True when an existing in-flight attempt was reused. */
  reused: boolean;
}

/**
 * Begin (or resume) identity verification for a player. Resuming
 * matters: a player who closes the tab mid-flow must not strand a
 * half-finished inquiry and must not be able to spam new ones.
 */
export async function startVerification(opts: {
  playerId: string;
  origin: string;
}): Promise<StartResult> {
  await ensureTrustIndexes().catch(() => {});
  const existingActive = await latestVerification(opts.playerId);
  if (existingActive?.status === "approved") {
    return {
      verification: existingActive,
      hostedUrl: "/me/verify",
      mock: !hasPersona(),
      reused: true,
    };
  }

  const nowIso = new Date().toISOString();
  let row: PlayerVerification;

  if (existingActive && IN_FLIGHT.includes(existingActive.status)) {
    row = existingActive;
  } else {
    row = {
      id: randomUUID(),
      playerId: opts.playerId,
      provider: "persona",
      templateId: personaTemplateId(),
      status: "created",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await insertVerification(row);
  }

  const started = await createInquiry({
    playerId: opts.playerId,
    verificationId: row.id,
    redirectUrl: `${opts.origin.replace(/\/$/, "")}/me/verify?returned=1`,
  });

  await updateVerification(row.id, {
    inquiryId: started.inquiryId,
    status: "pending",
  });

  await recordAuditEvent({
    actor: { kind: "system" },
    action: "verification.started",
    target: { collection: "playerVerifications", id: row.id },
    summary: `Identity verification started${started.mock ? " (mock provider)" : ""}`,
    details: { playerId: opts.playerId, inquiryId: started.inquiryId, mock: started.mock },
  }).catch(() => {});

  return {
    verification: { ...row, inquiryId: started.inquiryId, status: "pending" },
    hostedUrl: started.hostedUrl,
    mock: started.mock,
    reused: existingActive ? IN_FLIGHT.includes(existingActive.status) : false,
  };
}

export interface Outcome {
  status: VerificationStatus;
  reason?: string;
  derived?: PlayerVerification["derived"];
  /** For `manual` decisions. */
  adminId?: string;
}

/**
 * Apply a provider (or admin) verdict to a verification row. Idempotent:
 * replaying the same webhook will not double-notify or re-audit, which
 * matters because Persona retries on any non-2xx.
 */
export async function applyOutcome(
  lookup: { verificationId?: string; inquiryId?: string },
  outcome: Outcome,
): Promise<PlayerVerification | null> {
  const row = lookup.verificationId
    ? await findVerification(lookup.verificationId)
    : lookup.inquiryId
      ? await findVerificationByInquiry(lookup.inquiryId)
      : null;
  if (!row) return null;
  if (row.status === outcome.status && outcome.status !== "needs-review") {
    return row; // already applied
  }

  const now = new Date().toISOString();
  const patch: Partial<PlayerVerification> = {
    status: outcome.status,
    reason: outcome.reason,
    derived: outcome.derived ?? row.derived,
    decidedByAdminId: outcome.adminId,
  };

  if (outcome.status === "approved") {
    patch.approvedAt = now;
    patch.expiresAt = new Date(Date.now() + VERIFICATION_TTL_DAYS * 86400_000).toISOString();
  }

  await updateVerification(row.id, patch);

  await recordAuditEvent({
    actor: outcome.adminId ? { kind: "admin-session", id: outcome.adminId } : { kind: "system" },
    action: `verification.${outcome.status}`,
    target: { collection: "playerVerifications", id: row.id },
    summary: `Identity verification ${outcome.status}${outcome.reason ? ` — ${outcome.reason}` : ""}`,
    details: {
      playerId: row.playerId,
      inquiryId: row.inquiryId ?? null,
      countryCode: outcome.derived?.countryCode ?? null,
      ageOver18: outcome.derived?.ageOver18 ?? null,
    },
  }).catch(() => {});

  if (outcome.status === "approved" || outcome.status === "declined") {
    await pushNotification({
      recipientId: row.playerId,
      kind: "verification-updated",
      payload: { status: outcome.status, verificationId: row.id },
    });
  }

  return { ...row, ...patch };
}

/**
 * Cross-check the ID age against the self-declared year of birth. A
 * mismatch is not an automatic decline — it is a review signal, because
 * a player who lied about being an adult must lose adult capabilities
 * while a typo should not nuke the account.
 */
export async function ageConsistencyFlag(
  playerId: string,
  derived: PlayerVerification["derived"],
): Promise<"consistent" | "claimed-adult-but-minor" | "unknown"> {
  if (derived?.ageOver18 === undefined) return "unknown";
  const player = await findPlayerById(playerId);
  if (!player) return "unknown";
  const claimsAdult = !player.isMinor;
  if (claimsAdult && derived.ageOver18 === false) return "claimed-adult-but-minor";
  return "consistent";
}
