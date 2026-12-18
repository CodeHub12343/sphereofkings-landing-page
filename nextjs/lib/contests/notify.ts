import "server-only";
import { createElement } from "react";
import { sendEmail } from "@/lib/email/send";
import ContestWinnerEmail from "@/components/emails/ContestWinnerEmail";
import {
  getContest, latestDraw, entrantsByIds, getSubmission,
  claimDrawNotification, setDrawNotifiedCount,
} from "@/lib/db/collections/contests";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { CLAIM_WINDOW_DAYS } from "./config";
import { flag } from "@/lib/feature-flags";

/* =================================================================== *
 * Winner notification.
 *
 * Sending twice is the failure that matters here: a winner who gets
 * two "you won" emails has reason to doubt the whole result. So the
 * draw row carries a notifiedAt that is claimed atomically before the
 * first email goes out. A second caller — a retried cron, an admin
 * clicking twice — loses that claim and sends nothing.
 * =================================================================== */

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
}

export interface NotifyResult {
  sent: number;
  failed: number;
  /** True when another caller had already claimed the notification. */
  skipped: boolean;
  /** True when the draw was marked notified but no email was sent. */
  suppressed?: boolean;
}

export async function notifyWinners(
  contestId: string,
): Promise<NotifyResult | { error: string }> {
  const contest = await getContest(contestId);
  if (!contest) return { error: "No such contest." };

  const draw = await latestDraw(contestId);
  if (!draw) return { error: "No winners have been selected yet." };

  // Claim the right to send. Whoever loses this race does nothing.
  const claimed = await claimDrawNotification(draw.id);
  if (!claimed) return { sent: 0, failed: 0, skipped: true };

  // A rehearsal marks the draw notified without emailing anybody, so
  // the once-only guarantee still holds and no real entrant is written
  // to during a test run.
  if (!flag("contestWinnerEmails")) {
    await setDrawNotifiedCount(draw.id, 0);
    return { sent: 0, failed: 0, skipped: false, suppressed: true };
  }

  const winners = await entrantsByIds(draw.winnerEntrantIds);
  const base = siteUrl();
  const prize = contest.kind === "vote"
    ? "One Sphere of Kings spherical game board"
    : "Concept development, 3D modelling and one physical prototype of your invention";

  let sent = 0, failed = 0;
  for (const w of winners) {
    // An invention winner's email names their entry.
    let gameName: string | undefined;
    if (contest.kind === "invention" && draw.winnerSubmissionIds) {
      for (const sid of draw.winnerSubmissionIds) {
        const s = await getSubmission(sid);
        if (s?.entrantId === w.id) { gameName = s.gameName; break; }
      }
    }

    const res = await sendEmail({
      to: w.email,
      subject: contest.kind === "vote"
        ? "You won a Sphere of Kings game board"
        : "Your invention is a Sphere of Kings winner",
      react: createElement(ContestWinnerEmail, {
        contestTitle: contest.title,
        kind: contest.kind,
        prize,
        gameName,
        claimUrl: `${base}/contests/winners`,
        rulesUrl: `${base}/contests/rules`,
        poolHash: draw.poolHash,
        poolSize: draw.poolSize,
        respondByDays: CLAIM_WINDOW_DAYS,
      }),
    });
    if (res.ok) sent += 1;
    else {
      failed += 1;
      await recordAuditEvent({
        actor: { kind: "system" },
        action: "contest.notify.failed",
        target: { collection: "contestEntrants", id: w.id },
        summary: `Winner email to ${w.email} failed`,
        details: { drawId: draw.id, reason: res.reason ?? "unknown" },
      });
    }
  }

  await setDrawNotifiedCount(draw.id, sent);
  return { sent, failed, skipped: false };
}
