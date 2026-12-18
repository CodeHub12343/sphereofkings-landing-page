// Feature flags for Phase 9 demand-gated features. Default to OFF —
// no code path reads a flag that is not declared here. Flip via env
// so a redeploy toggles them without touching source.

export const FEATURE_FLAGS = {
  // F27 — AI-generated video rendering of a match. Deferred until
  // F26 replay telemetry shows meaningful demand (goal: >5% of
  // finished matches viewed via replay in a week).
  videoRendering: process.env.FEATURE_VIDEO_RENDERING === "1",

  // F28 — AI narration over the video output. Depends on F27.
  aiNarration: process.env.FEATURE_AI_NARRATION === "1",

  // F19 — paid tournament entry. Deferred until the legal review
  // listed in ADR-0003 completes.
  paidTournaments: process.env.FEATURE_PAID_TOURNAMENTS === "1",

  // Player-to-player video calling. content/policy/child-safety.md has
  // no audio/video section yet. No A/V ships to a platform with minors
  // on it until that policy is written and signed.
  videoCalls: process.env.FEATURE_VIDEO_CALLS === "1",

  // F33 — public activity feed. Scoped out of Phase 8 (comments only
  // on official posts); re-enabled here when community moderation
  // ratio holds steady for 30 days.
  publicFeed: process.env.FEATURE_PUBLIC_FEED === "1",

  // Custom-image sphere uploads. Image moderation gate must pass
  // AWS Rekognition / Hive integration first.
  customImageSpheres: process.env.FEATURE_CUSTOM_IMAGE_SPHERES === "1",

  // Referral sweepstakes. Rules are counsel-approved as of
  // 2026-10-20, so entries are OPEN by default. Set
  // FEATURE_SWEEPSTAKES_ENTRIES=0 to kill-switch public entry
  // without redeploying (e.g. to pause between rounds); any other
  // value keeps the public /sweepstakes form live.
  sweepstakesEntries: process.env.FEATURE_SWEEPSTAKES_ENTRIES !== "0",

  // Public entry to the two contests (the People's Choice board vote
  // and the Spherical Game Invention Challenge).
  //
  // The official rules are NOT counsel-signed yet, so public entry is
  // CLOSED in production until an operator sets FEATURE_CONTEST_ENTRIES=1.
  // In local development it defaults open so the whole flow — register,
  // confirm email, vote, submit an invention — can actually be exercised.
  // Set FEATURE_CONTEST_ENTRIES=0 to force it closed anywhere.
  //
  // This is only the kill switch. Each contest ALSO has to be "open" in
  // the database and inside its entry window; see lib/contests/service.ts.
  contestEntries:
    process.env.FEATURE_CONTEST_ENTRIES === "1" ||
    (process.env.NODE_ENV !== "production" && process.env.FEATURE_CONTEST_ENTRIES !== "0"),

  // Winner notification emails.
  //
  // Drawing the winners and telling them are deliberately separate
  // switches. A rehearsal — of the cron, of the admin button, of the
  // smoke test — must be able to run the draw end to end WITHOUT
  // emailing anyone, so this defaults CLOSED outside production. The
  // draw still records that notification was handled, so the "emailed
  // once" guarantee is exercised either way.
  //
  // Set FEATURE_CONTEST_WINNER_EMAILS=1 to send from a local machine.
  contestWinnerEmails:
    process.env.FEATURE_CONTEST_WINNER_EMAILS === "1" ||
    (process.env.NODE_ENV === "production" &&
     process.env.FEATURE_CONTEST_WINNER_EMAILS !== "0"),

  // Designer licensing marketplace. The $5,000 Stripe charge + NDA
  // generation cannot fire until the license agreement template is
  // signed off by counsel.
  licensingMarketplace: process.env.FEATURE_LICENSING_MARKETPLACE === "1",

  // The Royal Sphere Giveaway — the promotion that predates the two
  // contests.
  //
  // Switched OFF while the contests run: it competes with them for the
  // same visitor and the same screen. This HIDES it; it deletes
  // nothing. The band, /sweepstakes, the AMOE form, the admin screen
  // and every stored entry are all untouched, so bringing it back is
  // one environment variable and nobody who already entered loses
  // their entry.
  //
  // Set NEXT_PUBLIC_GIVEAWAY_VISIBLE=1 to show it again.
  //
  // NEXT_PUBLIC_, unlike every other flag here, because the footer link
  // lives in a client component. A plain FEATURE_ variable is undefined
  // in the browser, so the flag would hide the link and then never be
  // able to bring it back — the band would return while the footer link
  // stayed missing. FEATURE_GIVEAWAY_VISIBLE is still honoured so a
  // server-only deployment can set either.
  giveawayVisible:
    process.env.NEXT_PUBLIC_GIVEAWAY_VISIBLE === "1" ||
    process.env.FEATURE_GIVEAWAY_VISIBLE === "1",

  // Public voting on the shortlisted invention concepts. Entry to the
  // invention contest and voting on its concepts are separate switches:
  // the gallery has to be reviewable before anyone can vote on it, and
  // a concept is only public once an administrator publishes it.
  conceptVoting:
    process.env.FEATURE_CONCEPT_VOTING === "1" ||
    (process.env.NODE_ENV !== "production" &&
     process.env.FEATURE_CONCEPT_VOTING !== "0"),
} as const;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;

export function flag(name: FeatureFlag): boolean {
  return FEATURE_FLAGS[name];
}
