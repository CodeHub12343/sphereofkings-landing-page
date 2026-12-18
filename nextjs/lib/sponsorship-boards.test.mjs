/**
 * Phase 6 rules: the three-board sponsorship benefit, and the
 * twenty-video campaign.
 *
 * The benefit was ADDED to the package. The test that matters is that
 * nothing else was removed to make room for it, so it is checked
 * against the benefit list as it stood before this change.
 */
import {
  allTiers, tier, SPONSOR_BOARD_COUNT, KICKSTARTER_LAUNCH_DATE,
} from "./sponsorship.ts";
import {
  CAMPAIGN_SLOTS, CAMPAIGN_SIZE, campaignStatus, campaignProgress,
  PURPOSE_LABEL, WINDOW_LABEL,
} from "./video-campaign.ts";
import { ballot } from "./contests/config.ts";

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
};

console.log("\nsponsorship: three boards added, nothing lost");

const t = tier("silver");
const everything = JSON.stringify(t);

ok("the package is still the $1,500 Official Annual Sponsorship",
   t.name === "Official Annual Sponsorship" && t.priceDisplay === "$1,500",
   `${t.name} ${t.priceDisplay}`);
ok("three boards are included", SPONSOR_BOARD_COUNT === 3);

/* --- the benefit appears wherever the package is described --- */
ok("in the summary", /three game boards of your choice/i.test(t.summary));
ok("in the highlights", t.highlights.some((h) => /three sphere of kings game boards/i.test(h)));
ok("it is the first highlight, so the 4-item band shows it",
   /three/i.test(t.highlights[0]), t.highlights[0]);
ok("in the 'What You Receive' list",
   t.benefits.find((b) => /What You Receive/i.test(b.heading))
     ?.items.some((i) => /three sphere of kings game boards of your choice/i.test(i)));
ok("in the annual deliverables",
   t.benefits.find((b) => /Deliverables/i.test(b.heading))
     ?.items.some((i) => /game boards of your choice — 3/i.test(i)));
ok("in the terms", t.benefits.find((b) => /Terms/i.test(b.heading))
     ?.items.some((i) => /three included game boards/i.test(i)));

/* --- nothing was removed --- */
// Every benefit the package carried before this change, verbatim.
const PRE_EXISTING = [
  "Official Sponsor recognition as a supporter of Sphere of Kings Game Boards.",
  "Your business logo displayed on our official website and designated promotional materials.",
  "A dedicated business description introducing your products and services to our audience.",
  "A direct, clickable link to your website or online store.",
  "Promotional video content featuring your business across our active social media platforms.",
  "Sponsor shoutouts across Facebook, Instagram, TikTok, YouTube, LinkedIn and other active channels.",
  "Inclusion in our online sponsor directory, where visitors can discover and support participating businesses.",
  "Opportunities to showcase your products, services, special offers and discounts.",
  "A digital sponsorship certificate and an official sponsor badge for your own website and social media.",
  "Year-round brand exposure across the full 12-month sponsorship term.",
  "Website logo placement — 365 days.",
  "Business description and website link — 365 days.",
  "Promotional videos — 4 per year.",
  "Social media shoutouts — 12 per year.",
  "Product or service spotlights — 4 per year.",
  "Digital sponsorship certificate — 1.",
  "Official sponsor badge — 1.",
  "Promotional performance reports — 4 per year.",
];
const allItems = t.benefits.flatMap((b) => b.items);
for (const item of PRE_EXISTING) {
  ok(`kept: ${item.slice(0, 48)}…`, allItems.includes(item));
}
const PRE_EXISTING_HEADINGS = [
  "What You Receive for $1,500 / Year",
  "Proposed Annual Deliverables (Minimum Commitments)",
  "Recognition Through Our Kickstarter Campaign",
  "Who Can Become a Sponsor",
  "What Your Sponsorship Supports",
  "Sponsorship Terms",
];
ok("every benefit section is still there",
   PRE_EXISTING_HEADINGS.every((h) => t.benefits.some((b) => b.heading === h)));
ok("the pre-existing highlights are still there",
   ["Official sponsor recognition for a full 12 months",
    "Listing in the official Sphere of Kings sponsor directory",
    "Founding Sponsor recognition when you join before the Kickstarter launch"]
     .every((h) => t.highlights.includes(h)));
ok("only one tier is sold publicly", allTiers().length === 1);
ok("the launch date is unchanged", KICKSTARTER_LAUNCH_DATE === "January 19, 2027");

/* --- no delivery promise --- */
ok("the boards are stated as conditional on the campaign",
   /after a successful Kickstarter campaign/i.test(everything));
ok("the terms say what happens if it does not fund",
   t.benefits.find((b) => /Terms/i.test(b.heading))
     ?.items.some((i) => /does not fund/i.test(i)));
ok("no board delivery date is promised",
   !/boards?[^.]{0,80}\b(delivered|shipped|arrive)[^.]{0,40}\b(February|March|April|20\d\d)\b/i
     .test(everything));

/* --- the boards a sponsor can choose are real --- */
const cat = ballot();
ok("there are more boards than a sponsor must pick",
   cat.length > SPONSOR_BOARD_COUNT, `${cat.length} boards`);
ok("every board has an id and a name",
   cat.every((b) => !!b.boardId && !!b.name));

console.log("\nthe twenty-video campaign");

ok(`there are exactly ${CAMPAIGN_SIZE} slots`, CAMPAIGN_SLOTS.length === CAMPAIGN_SIZE,
   String(CAMPAIGN_SLOTS.length));
ok("they are numbered 1..20 with no gaps or repeats",
   CAMPAIGN_SLOTS.map((s) => s.order).sort((a, b) => a - b)
     .every((n, i) => n === i + 1));
ok("every slot says what it is for, who for, and what to do",
   CAMPAIGN_SLOTS.every((s) => !!s.title && !!s.audience && !!s.callToAction && !!s.needs));
ok("every purpose has a label",
   CAMPAIGN_SLOTS.every((s) => !!PURPOSE_LABEL[s.purpose]));
ok("every window has a label",
   CAMPAIGN_SLOTS.every((s) => !!WINDOW_LABEL[s.window]));
ok("the run is ordered through the campaign windows",
   (() => {
     const rank = { "pre-launch": 0, "launch-week": 1, during: 2, closing: 3 };
     return CAMPAIGN_SLOTS.every((s, i) =>
       i === 0 || rank[s.window] >= rank[CAMPAIGN_SLOTS[i - 1].window]);
   })());
ok("the contests are supported by more than one video",
   CAMPAIGN_SLOTS.filter((s) => s.purpose === "contest").length >= 3);
ok("the campaign ends by asking for a pledge",
   CAMPAIGN_SLOTS[CAMPAIGN_SIZE - 1].purpose === "call-to-back");
ok("no slot invents a video id that is not in the gallery",
   campaignStatus().every((s) => !s.videoId || s.published || s.listedNotPlayable));

/* The honesty rule: the board may not claim a video is live unless
   something actually plays. */
const status = campaignStatus();
const prog = campaignProgress();
ok("published + planned equals the whole run",
   prog.published + prog.planned === prog.total && prog.total === CAMPAIGN_SIZE);
ok("nothing counts as published without a playable file",
   status.filter((s) => s.published).length === prog.published);
/*
 * The owner supplied the contest video on 2026-12-17, so this slot is
 * now playable. It previously asserted `listedNotPlayable === true`,
 * which was a statement about one day's content rather than about the
 * rule being tested — it failed the moment the file arrived.
 *
 * What must stay true is the caveat: the narration still describes the
 * superseded "first 50 voters" mechanic, so the campaign board has to
 * keep saying so until the video is re-cut. That is asserted whether
 * the slot is published or not.
 */
const contestSlot = status.find((s) => s.videoId === "contest-challenge");
ok("the contest slot resolves to a real gallery entry",
   !!contestSlot && (contestSlot.published || contestSlot.listedNotPlayable));
ok("the superseded rule is still flagged against that slot",
   /first 50/i.test(contestSlot?.needs ?? ""),
   contestSlot?.needs ?? "(no note)");
ok("no slot promises a date",
   CAMPAIGN_SLOTS.every((s) => !/\b20\d\d\b/.test(`${s.title} ${s.callToAction}`)));

console.log(`\nsponsorship + campaign: ${pass} checks passed${fail ? `, ${fail} FAILED` : ""}`);
if (fail) process.exitCode = 1;
