"use server";

import { createElement } from "react";
import { sendEmail } from "@/lib/email/send";
import { currentAdminActor } from "@/lib/auth/current-actor";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import LaunchAnnouncement from "@/components/emails/LaunchAnnouncement";
import OrderConfirmationEmail from "@/components/emails/OrderConfirmationEmail";
import DispatchNotice from "@/components/emails/DispatchNotice";
import AffiliatePayoutStatement from "@/components/emails/AffiliatePayoutStatement";
import SponsorshipPitch from "@/components/emails/SponsorshipPitch";
import SponsorshipInvite from "@/components/emails/SponsorshipInvite";
import EducationalOutreach from "@/components/emails/EducationalOutreach";

export type EmailTemplate =
  | "launch"
  | "order"
  | "dispatch"
  | "payout"
  | "sponsorship-pitch"
  | "sponsorship-invite"
  | "educational-outreach";

export type SendTestResult =
  | { ok: true; id: string; to: string }
  | { ok: false; error: string };

const SUBJECTS: Record<EmailTemplate, string> = {
  launch: "[TEST] Christmas Early Bird preorders are open — Sphere of Kings",
  order: "[TEST] Order confirmed · Sphere of Kings",
  dispatch: "[TEST] Your Sphere is on its way · Sphere of Kings",
  payout: "[TEST] Your earnings statement · Sphere of Kings affiliate",
  "sponsorship-pitch":
    "[TEST] James Scott Bowser · SOK massive Kickstarter campaign!",
  "sponsorship-invite":
    "[TEST] Partnership & Sponsorship Opportunity — Sphere of Kings · Starting at $1,000",
  "educational-outreach":
    "[TEST] What if your students invented the next revolutionary board game?",
};

/** Live subjects (no [TEST] prefix) used by sendLiveEmailAction. */
const LIVE_SUBJECTS: Record<EmailTemplate, string> = {
  launch: "Christmas Early Bird preorders are open — Sphere of Kings",
  order: "Order confirmed · Sphere of Kings",
  dispatch: "Your Sphere is on its way · Sphere of Kings",
  payout: "Your earnings statement · Sphere of Kings affiliate",
  "sponsorship-pitch":
    "James Scott Bowser · SOK massive Kickstarter campaign!",
  "sponsorship-invite":
    "Partnership & Sponsorship Opportunity — Sphere of Kings · Starting at $1,000",
  "educational-outreach":
    "What if your students invented the next revolutionary board game?",
};

/**
 * Templates that must never go to the subscriber list.
 *
 * The educational outreach letter is addressed to named organisations
 * an operator chooses, not to people who signed up for product news.
 * Broadcasting it to consented subscribers would be the wrong message
 * to the wrong audience, so the broadcast path refuses it outright
 * rather than relying on an operator not to pick it.
 */
const NEVER_BROADCAST: EmailTemplate[] = ["educational-outreach"];

export async function sendTestEmailAction(
  template: EmailTemplate,
  to: string,
): Promise<SendTestResult> {
  if (!/.+@.+\..+/.test(to)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  const subject = SUBJECTS[template];
  if (!subject) return { ok: false, error: "Unknown template." };

  const react = sampleFor(template);
  const result = await sendEmail({ to, subject, react }).catch(
    (e) => ({ ok: false, reason: (e as Error).message } as const),
  );

  const actor = await currentAdminActor();
  await recordAuditEvent({
    actor,
    action: result.ok ? "email.test.sent" : "email.test.failed",
    target: { collection: "emails", id: template },
    summary: result.ok
      ? `Sent ${template} test to ${to}`
      : `Test ${template} NOT sent to ${to}: ${result.reason}`,
    details: {
      template,
      to,
      resendId: result.ok ? result.id : null,
      reason: result.ok ? null : result.reason,
    },
  }).catch(() => {});

  if (!result.ok) return { ok: false, error: result.reason };
  return { ok: true, id: result.id, to };
}

export type BroadcastTemplateResult =
  | { ok: true; sent: number; failed: number; total: number }
  | { ok: false; error: string };

/**
 * Fan the chosen template out to every CONSENTED subscriber. Requires
 * the operator to type the exact consented count as confirmation so a
 * stray click can't nuke the whole list. Serial dispatch to respect
 * Resend rate limits; audit-logged as a single email.broadcast.sent /
 * email.broadcast.failed event.
 */
export async function broadcastTemplateToConsentedAction(
  template: EmailTemplate,
  confirmationCount: number,
): Promise<BroadcastTemplateResult> {
  const subject = LIVE_SUBJECTS[template];
  if (!subject) return { ok: false, error: "Unknown template." };
  if (NEVER_BROADCAST.includes(template)) {
    return {
      ok: false,
      error:
        "This template is not for the subscriber list. The educational outreach letter " +
        "goes to organisations you choose, one at a time — send it from your own mail " +
        "client, or use the test-send box to reach a single named address.",
    };
  }

  const { listSubscribers } = await import("@/lib/store/subscribers-store");
  const subs = await listSubscribers().catch(() => []);
  const consented = subs.filter((s) => s.status === "consented");
  if (consented.length === 0) {
    return { ok: false, error: "No consented subscribers to send to." };
  }
  if (confirmationCount !== consented.length) {
    return {
      ok: false,
      error: `Confirmation mismatch — you entered ${confirmationCount}, the real list is ${consented.length}. The number keeps you from accidentally emailing the whole list.`,
    };
  }

  const actor = await currentAdminActor();
  let sent = 0;
  let failed = 0;
  const failures: { to: string; reason: string }[] = [];

  for (const sub of consented) {
    const react = sampleFor(template);
    const result = await sendEmail({ to: sub.email, subject, react }).catch(
      (e) => ({ ok: false, reason: (e as Error).message } as const),
    );
    if (result.ok) sent++;
    else {
      failed++;
      failures.push({ to: sub.email, reason: result.reason });
    }
  }

  await recordAuditEvent({
    actor,
    action: failed === 0 ? "email.broadcast.sent" : "email.broadcast.partial",
    target: { collection: "emails", id: template },
    summary: `Broadcast ${template}: ${sent}/${consented.length} sent (${failed} failed)`,
    details: { template, sent, failed, total: consented.length, failures },
  }).catch(() => {});

  return { ok: true, sent, failed, total: consented.length };
}

/**
 * Send ONE email live (no [TEST] prefix) to an arbitrary recipient.
 * Backs the "Send live" button on /admin/emails for one-off outreach
 * (e.g. the Exploding Kittens sponsorship pitch). Every send is
 * audit-logged so there's a paper trail for who dispatched what.
 */
export async function sendLiveEmailAction(
  template: EmailTemplate,
  to: string,
): Promise<SendTestResult> {
  if (!/.+@.+\..+/.test(to)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  const subject = LIVE_SUBJECTS[template];
  if (!subject) return { ok: false, error: "Unknown template." };

  const react = sampleFor(template);
  const result = await sendEmail({ to, subject, react }).catch(
    (e) => ({ ok: false, reason: (e as Error).message } as const),
  );

  const actor = await currentAdminActor();
  await recordAuditEvent({
    actor,
    action: result.ok ? "email.live.sent" : "email.live.failed",
    target: { collection: "emails", id: template },
    summary: result.ok
      ? `Live-sent ${template} to ${to}`
      : `Live send of ${template} to ${to} failed: ${result.reason}`,
    details: {
      template,
      to,
      resendId: result.ok ? result.id : null,
      reason: result.ok ? null : result.reason,
    },
  }).catch(() => {});

  if (!result.ok) return { ok: false, error: result.reason };
  return { ok: true, id: result.id, to };
}

function sampleFor(template: EmailTemplate) {
  switch (template) {
    case "educational-outreach":
      return createElement(EducationalOutreach, {
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com",
      });
    case "sponsorship-invite":
      return createElement(SponsorshipInvite, {});
    case "sponsorship-pitch":
      return createElement(SponsorshipPitch, {});
    case "launch":
      return createElement(LaunchAnnouncement, { firstName: "Marion" });
    case "order":
      return createElement(OrderConfirmationEmail, {
        firstName: "Marion",
        orderRef: "SOK-TEST-001",
        lines: [
          { name: "Complete Game Boards Set", qty: 1, totalDisplay: "$179.00" },
          { name: "Royal Checkers refill", qty: 2, totalDisplay: "$158.00" },
        ],
        subtotalDisplay: "$337.00",
        shippingDisplay: "$—",
        taxDisplay: "$—",
        totalDisplay: "$337.00",
        shipTo:
          "Marion Clarke\n12 Grove Lane, Flat 3\nLondon SW1A 1AA\nUnited Kingdom",
        affiliateCode: "POSTER-247",
      });
    case "dispatch":
      return createElement(DispatchNotice, {
        firstName: "Marion",
        orderRef: "SOK-TEST-001",
        carrier: "DHL Express",
        trackingNumber: "1Z999AA10123456784",
        trackingUrl: "https://www.dhl.com/track",
        itemsSummary: "1 × Complete Game Boards Set and 2 × Royal Checkers refill",
        shipTo:
          "Marion Clarke\n12 Grove Lane, Flat 3\nLondon SW1A 1AA\nUnited Kingdom",
      });
    case "payout":
      return createElement(AffiliatePayoutStatement, {
        firstName: "Benjamin",
        code: "POSTER-247",
        periodLabel: "September 2026",
        tierName: "Gold",
        tierRate: 15,
        approvedCount: 176,
        payoutDisplay: "$2,640.00",
        payoutMethod: "Bank transfer · test send",
        lines: [
          {
            dateDisplay: "Sep 28",
            orderRef: "SOK-004218",
            type: "approved",
            commissionDisplay: "$26.85",
          },
          {
            dateDisplay: "Sep 27",
            orderRef: "SOK-004210",
            type: "approved",
            commissionDisplay: "$33.75",
          },
          {
            dateDisplay: "Sep 24",
            orderRef: "SOK-004193",
            type: "refunded",
            commissionDisplay: "− $26.85",
          },
          {
            dateDisplay: "Sep 22",
            orderRef: "SOK-004177",
            type: "cancelled",
            commissionDisplay: "$—",
          },
        ],
      });
  }
}
