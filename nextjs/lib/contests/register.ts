import "server-only";
import { createElement } from "react";
import { sendEmail } from "@/lib/email/send";
import ContestVerifyEmail from "@/components/emails/ContestVerifyEmail";
import { currentPlayer } from "@/lib/auth/player-session";
import {
  type Contest, type ContestEntrant, upsertEntrant,
} from "@/lib/db/collections/contests";
import { requestFingerprint } from "./service";

/* =================================================================== *
 * Registering an entrant.
 *
 * One function both contests go through, so the eligibility rules, the
 * anti-fraud flags and the confirmation email cannot drift apart.
 *
 * An entry is RECORDED immediately but only COUNTS once the email is
 * confirmed: every public tally and the winner draw filter on
 * `emailVerifiedAt`. That is what makes "one verified entry per person"
 * true rather than aspirational.
 * =================================================================== */

export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RegisterResult =
  | { ok: true; entrant: ContestEntrant; created: boolean; emailSent: boolean; emailError?: string }
  | { ok: false; error: string; status: number };

export async function registerEntrant(input: {
  contest: Contest;
  email: string;
  displayName?: string;
  country?: string;
}): Promise<RegisterResult> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Enter a valid email address.", status: 400 };
  }

  const fp = await requestFingerprint();

  // A signed-in player enters as that player, so they cannot also enter
  // again under a second address from the same account.
  const player = await currentPlayer().catch(() => null);

  const { entrant, created } = await upsertEntrant({
    contestId: input.contest.id,
    playerId: player?.id,
    email: player?.emailLower ?? email,
    displayName: input.displayName?.trim().slice(0, 80) || player?.displayName,
    country: input.country?.trim().slice(0, 2).toUpperCase() || undefined,
    visitorHash: fp.visitorHash,
    ipHash: fp.ipHash,
    userAgent: fp.userAgent.slice(0, 300),
    // A player whose address is already confirmed on their account does
    // not have to confirm it a second time.
    emailAlreadyVerified: Boolean(player?.emailConfirmedAt),
    flagged: fp.botLike,
    flagReason: fp.botLike ? "bot-user-agent" : undefined,
  });

  // Already confirmed: nothing to send.
  if (entrant.emailVerifiedAt) {
    return { ok: true, entrant, created, emailSent: false };
  }
  if (!entrant.verifyToken) {
    return { ok: true, entrant, created, emailSent: false };
  }

  const base = siteUrl();
  const result = await sendEmail({
    to: entrant.email,
    subject: `Confirm your entry — ${input.contest.title}`,
    react: createElement(ContestVerifyEmail, {
      contestTitle: input.contest.title,
      kind: input.contest.kind,
      verifyUrl: `${base}/contests/verify/${entrant.verifyToken}`,
      rulesUrl: `${base}/contests/rules`,
    }),
  });

  return {
    ok: true, entrant, created,
    emailSent: result.ok,
    emailError: result.ok ? undefined : result.reason,
  };
}
