import "server-only";
import { randomUUID } from "crypto";
import { findPlayerById, updatePlayer } from "@/lib/db/collections/players";
import {
  activeSanctions, appealForSanction, decideAppeal as decideAppealRow,
  ensureTrustIndexes, findSanction, insertAppeal, insertSanction, liftSanction, strikeCount,
  type PlayerSanction, type SanctionKind, type SanctionAppeal,
} from "@/lib/db/collections/trust";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { sanctionEndsCalls } from "@/lib/video/policy";
import { pushNotification } from "@/lib/notifications";
import { sanctionMessage } from "./policy";
import { sendEmail } from "@/lib/email/send";

/* =================================================================== *
 * Issuing, lifting and appealing sanctions.
 *
 * The one rule: a sanction row is the ONLY thing that restricts an
 * account. A report resolution of "suspension" that does not create a
 * sanction row restricts nothing — which is exactly the bug this
 * module exists to make impossible.
 * =================================================================== */

/** Default strike weight per sanction kind. */
const STRIKE_WEIGHT: Record<SanctionKind, number> = {
  warning: 1,
  "chat-mute": 1,
  "video-ban": 2,
  "match-ban": 2,
  "tournament-ban": 2,
  suspension: 3,
  ban: 5,
};

export interface IssueSanctionInput {
  playerId: string;
  kind: SanctionKind;
  reason: string;
  /** Duration in days; omit for an indefinite sanction. `ban` ignores it. */
  days?: number;
  reportId?: string;
  issuedByAdminId: string;
  /** Override the default strike weight. */
  strikes?: number;
  /** Skip the player email (used for bulk back-fills). */
  silent?: boolean;
}

export async function issueSanction(input: IssueSanctionInput): Promise<PlayerSanction> {
  await ensureTrustIndexes().catch(() => {});
  const now = new Date();
  const indefinite = input.kind === "ban" || input.days === undefined;
  const sanction: PlayerSanction = {
    id: randomUUID(),
    playerId: input.playerId,
    kind: input.kind,
    reason: input.reason.trim().slice(0, 1000),
    reportId: input.reportId,
    issuedByAdminId: input.issuedByAdminId,
    issuedAt: now.toISOString(),
    expiresAt: indefinite
      ? undefined
      : new Date(now.getTime() + (input.days as number) * 86400_000).toISOString(),
    strikes: input.strikes ?? STRIKE_WEIGHT[input.kind],
  };
  await insertSanction(sanction);
  await syncAccountStatus(input.playerId);

  // A restriction that does not reach a call already in progress is not
  // a restriction. child-safety.md §6 puts live A/V reports in the
  // one-hour urgent lane precisely because the call is probably still
  // happening when the moderator acts.
  let callsEnded = 0;
  if (sanctionEndsCalls(sanction.kind)) {
    const { endCallsForPlayer } = await import("@/lib/video/sessions");
    callsEnded = await endCallsForPlayer(input.playerId, "reported").catch(() => 0);
  }

  await recordAuditEvent({
    actor: { kind: "admin-session", id: input.issuedByAdminId },
    action: `sanction.${input.kind}`,
    target: { collection: "playerSanctions", id: sanction.id },
    summary: `Issued ${input.kind} to player ${input.playerId}${
      sanction.expiresAt ? ` until ${sanction.expiresAt}` : " (indefinite)"
    }`,
    details: {
      playerId: input.playerId,
      reason: sanction.reason,
      reportId: input.reportId ?? null,
      strikes: sanction.strikes,
      callsEnded,
      totalStrikes: await strikeCount(input.playerId).catch(() => 0),
    },
  }).catch(() => {});

  await pushNotification({
    recipientId: input.playerId,
    kind: "sanction-issued",
    payload: { sanctionId: sanction.id, kind: sanction.kind },
  });

  if (!input.silent) {
    const player = await findPlayerById(input.playerId).catch(() => null);
    if (player?.emailLower) {
      await sendEmail({
        to: player.emailLower,
        subject: `A moderation decision on your Sphere of Kings account`,
        html: `
          <p>Hello ${escapeHtml(player.displayName)},</p>
          <p>${escapeHtml(sanctionMessage(sanction))}</p>
          <p><strong>Reason given by the moderator:</strong><br/>${escapeHtml(sanction.reason)}</p>
          <p>If you believe this decision is wrong, you can reply to it here:
            <a href="${siteUrl()}/me/appeal?sanction=${sanction.id}">${siteUrl()}/me/appeal</a>.
            Appeals are read by a person, not a script.</p>
          <p>— Sphere of Kings Trust &amp; Safety</p>`,
      }).catch(() => {});
    }
  }

  return sanction;
}

export async function liftSanctionWithAudit(opts: {
  sanctionId: string;
  adminId: string;
  reason: string;
}): Promise<PlayerSanction | null> {
  const sanction = await findSanction(opts.sanctionId);
  if (!sanction) return null;
  await liftSanction(opts.sanctionId, { adminId: opts.adminId, reason: opts.reason });
  await syncAccountStatus(sanction.playerId);

  await recordAuditEvent({
    actor: { kind: "admin-session", id: opts.adminId },
    action: "sanction.lifted",
    target: { collection: "playerSanctions", id: opts.sanctionId },
    summary: `Lifted ${sanction.kind} on player ${sanction.playerId}`,
    details: { playerId: sanction.playerId, reason: opts.reason },
  }).catch(() => {});

  await pushNotification({
    recipientId: sanction.playerId,
    kind: "sanction-lifted",
    payload: { sanctionId: sanction.id, kind: sanction.kind },
  });
  return sanction;
}

/* -------------------------------- Appeals -------------------------- */

export async function fileAppeal(opts: {
  sanctionId: string;
  playerId: string;
  body: string;
}): Promise<{ ok: true; appeal: SanctionAppeal } | { ok: false; error: string }> {
  const sanction = await findSanction(opts.sanctionId);
  if (!sanction) return { ok: false, error: "That decision could not be found." };
  if (sanction.playerId !== opts.playerId) {
    return { ok: false, error: "That decision is not on your account." };
  }
  if (sanction.liftedAt) {
    return { ok: false, error: "That restriction has already been removed." };
  }
  const existing = await appealForSanction(opts.sanctionId);
  if (existing) {
    return {
      ok: false,
      error:
        existing.status === "open"
          ? "You have already appealed this decision. A moderator will reply by email."
          : "This decision has already been through an appeal.",
    };
  }
  const body = opts.body.trim();
  if (body.length < 20) return { ok: false, error: "Please tell us a little more — at least 20 characters." };
  if (body.length > 4000) return { ok: false, error: "Please keep your appeal under 4000 characters." };

  const appeal: SanctionAppeal = {
    id: randomUUID(),
    sanctionId: opts.sanctionId,
    playerId: opts.playerId,
    body,
    status: "open",
    createdAt: new Date().toISOString(),
  };
  await insertAppeal(appeal);

  await recordAuditEvent({
    actor: { kind: "player", id: opts.playerId },
    action: "appeal.filed",
    target: { collection: "sanctionAppeals", id: appeal.id },
    summary: `Player appealed a ${sanction.kind}`,
    details: { sanctionId: opts.sanctionId, playerId: opts.playerId },
  }).catch(() => {});

  const notify = process.env.MODERATION_NOTIFY_EMAIL;
  if (notify) {
    await sendEmail({
      to: notify,
      subject: `Appeal filed · ${sanction.kind} · player ${opts.playerId}`,
      html: `<p>A player has appealed a <strong>${sanction.kind}</strong>.</p>
        <p><strong>Original reason:</strong> ${escapeHtml(sanction.reason)}</p>
        <p><strong>Appeal:</strong><br/>${escapeHtml(body).replace(/\n/g, "<br/>")}</p>
        <p><a href="${siteUrl()}/admin/trust/appeals">Review in the admin console</a></p>`,
    }).catch(() => {});
  }

  return { ok: true, appeal };
}

/**
 * Decide an appeal. "overturned" lifts the sanction in the same step —
 * an overturned appeal that left the restriction in place would be the
 * worst possible outcome for the player and for us.
 */
export async function resolveAppeal(opts: {
  appealId: string;
  status: "upheld" | "overturned";
  adminId: string;
  note?: string;
}): Promise<void> {
  const appeal = await decideAppealRow(opts.appealId, {
    status: opts.status,
    adminId: opts.adminId,
    note: opts.note,
  });
  if (!appeal) return;

  if (opts.status === "overturned") {
    await liftSanctionWithAudit({
      sanctionId: appeal.sanctionId,
      adminId: opts.adminId,
      reason: `Appeal ${appeal.id} upheld in the player's favour${opts.note ? `: ${opts.note}` : ""}`,
    });
  }

  await recordAuditEvent({
    actor: { kind: "admin-session", id: opts.adminId },
    action: `appeal.${opts.status}`,
    target: { collection: "sanctionAppeals", id: opts.appealId },
    summary: `Appeal ${opts.status} for player ${appeal.playerId}`,
    details: { sanctionId: appeal.sanctionId, note: opts.note ?? null },
  }).catch(() => {});

  await pushNotification({
    recipientId: appeal.playerId,
    kind: "appeal-decided",
    payload: { appealId: appeal.id, status: opts.status },
  });

  const player = await findPlayerById(appeal.playerId).catch(() => null);
  if (player?.emailLower) {
    await sendEmail({
      to: player.emailLower,
      subject:
        opts.status === "overturned"
          ? "Your appeal was successful — restriction removed"
          : "Your appeal has been reviewed",
      html:
        opts.status === "overturned"
          ? `<p>Hello ${escapeHtml(player.displayName)},</p>
             <p>We reviewed your appeal and have removed the restriction on your account. Thank you for
             taking the time to explain.</p>
             ${opts.note ? `<p>${escapeHtml(opts.note)}</p>` : ""}
             <p>— Sphere of Kings Trust &amp; Safety</p>`
          : `<p>Hello ${escapeHtml(player.displayName)},</p>
             <p>We reviewed your appeal and the original decision stands.</p>
             ${opts.note ? `<p>${escapeHtml(opts.note)}</p>` : ""}
             <p>— Sphere of Kings Trust &amp; Safety</p>`,
    }).catch(() => {});
  }
}

/**
 * Recompute the denormalised accountStatus/restrictedUntil pair on the
 * player profile from the live sanction rows. Called after every issue
 * and lift so the zero-read session check in currentPlayer() can never
 * drift from the authoritative rows.
 */
export async function syncAccountStatus(playerId: string): Promise<void> {
  const live = await activeSanctions(playerId);
  const banned = live.find((s) => s.kind === "ban");
  if (banned) {
    await updatePlayer(playerId, { accountStatus: "banned", restrictedUntil: undefined });
    return;
  }
  const suspensions = live.filter((s) => s.kind === "suspension");
  if (suspensions.length > 0) {
    // The latest-expiring suspension wins; an indefinite one has no end.
    const indefinite = suspensions.some((s) => !s.expiresAt);
    const until = indefinite
      ? undefined
      : suspensions
          .map((s) => s.expiresAt as string)
          .sort()
          .at(-1);
    await updatePlayer(playerId, { accountStatus: "suspended", restrictedUntil: until });
    return;
  }
  await updatePlayer(playerId, { accountStatus: "active", restrictedUntil: undefined });
}

/** Sanctions that block sign-in outright. */
export async function signInBlocker(playerId: string): Promise<PlayerSanction | null> {
  const live = await activeSanctions(playerId);
  return live.find((s) => s.kind === "ban" || s.kind === "suspension") ?? null;
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
