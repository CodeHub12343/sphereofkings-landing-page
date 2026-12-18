import "server-only";
import { randomUUID } from "crypto";
import {
  findPlayerById, updatePlayer, type PlayerProfile,
} from "@/lib/db/collections/players";
import { getDb } from "@/lib/db/mongo";
import { sendEmail } from "@/lib/email/send";
import { recordAuditEvent } from "@/lib/db/collections/audit";

/* =================================================================== *
 * Email confirmation — the route to the "email" trust level.
 *
 * content/rules/DECISIONS-PENDING.md item 8: the level existed and was
 * reachable only by completing parental consent, which no adult ever
 * does. Anything gated there was therefore closed to every adult on the
 * platform, permanently and silently. The recommended fix, adopted
 * 2026-11-30, was to add the confirmation step the subscriber list has
 * had all along and make the level mean something.
 *
 * Deliberately NOT a barrier to signing in or playing. A player who
 * never opens the email keeps a full account; what they do not get is
 * the handful of capabilities that need a reachable address behind
 * them — publishing to a public gallery being the first.
 * =================================================================== */

const TOKEN_TTL_HOURS = 72;
/** Do not re-send more than once in this window. */
const RESEND_COOLDOWN_MINUTES = 10;

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
}

export function confirmHref(token: string): string {
  return `${siteUrl()}/confirm-email/${encodeURIComponent(token)}`;
}

export type SendOutcome =
  | { ok: true; sent: boolean; reason?: string }
  | { ok: false; reason: string };

/**
 * Issue a fresh token and send the link. Safe to call on signup and
 * again from the account page.
 */
export async function sendConfirmationEmail(player: PlayerProfile): Promise<SendOutcome> {
  if (player.emailConfirmedAt) return { ok: true, sent: false, reason: "already confirmed" };

  const last = player.emailConfirmSentAt ? Date.parse(player.emailConfirmSentAt) : 0;
  if (last && Date.now() - last < RESEND_COOLDOWN_MINUTES * 60_000) {
    return { ok: true, sent: false, reason: "a link was sent very recently" };
  }

  const token = `${randomUUID()}${randomUUID()}`.replace(/-/g, "");
  await updatePlayer(player.id, {
    emailConfirmToken: token,
    emailConfirmSentAt: new Date().toISOString(),
  });

  const res = await sendEmail({
    to: player.emailLower,
    subject: "Confirm your email · Sphere of Kings",
    html: `<p>Hello ${escapeHtml(player.displayName)},</p>
      <p>Please confirm this is your address:</p>
      <p><a href="${confirmHref(token)}">${confirmHref(token)}</a></p>
      <p>The link works for ${TOKEN_TTL_HOURS} hours. You can carry on playing either way — this
        unlocks publishing your designs to the public gallery, and lets us reach you about a
        moderation decision or a prize.</p>
      <p>If you did not create this account, ignore this email and nothing happens.</p>
      <p>— Sphere of Kings</p>`,
  });

  // A missing mail provider is not an error the player should see: the
  // account works, and the link can be re-requested later.
  return res.ok
    ? { ok: true, sent: true }
    : { ok: true, sent: false, reason: res.reason ?? "mail provider unavailable" };
}

export type ConfirmResult =
  | { ok: true; player: PlayerProfile; alreadyDone: boolean }
  | { ok: false; reason: "unknown-token" | "expired" };

/** Spend a confirmation token. Idempotent for an already-confirmed account. */
export async function confirmEmailByToken(token: string): Promise<ConfirmResult> {
  const clean = token.trim();
  if (!clean) return { ok: false, reason: "unknown-token" };

  const db = await getDb();
  const found = await db.collection<PlayerProfile>("players").findOne(
    { emailConfirmToken: clean }, { projection: { _id: 0 } },
  );
  if (!found) return { ok: false, reason: "unknown-token" };
  if (found.emailConfirmedAt) return { ok: true, player: found, alreadyDone: true };

  const sent = found.emailConfirmSentAt ? Date.parse(found.emailConfirmSentAt) : 0;
  if (!sent || Date.now() - sent > TOKEN_TTL_HOURS * 3_600_000) {
    return { ok: false, reason: "expired" };
  }

  const now = new Date().toISOString();
  await updatePlayer(found.id, {
    emailConfirmedAt: now,
    // Spent. A confirmation link must not work twice.
    emailConfirmToken: undefined,
  });

  await recordAuditEvent({
    actor: { kind: "player", id: found.id },
    action: "account.email-confirmed",
    target: { collection: "players", id: found.id },
    summary: `${found.username} confirmed their email address`,
  }).catch(() => {});

  const fresh = (await findPlayerById(found.id)) ?? { ...found, emailConfirmedAt: now };
  return { ok: true, player: fresh, alreadyDone: false };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
