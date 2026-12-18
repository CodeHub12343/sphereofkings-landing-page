/* =================================================================== *
 * The two-video board programme.
 *
 * A creator publishes one video about the contests, receives a game
 * board of their choice after a successful campaign, and publishes a
 * second video about the board itself.
 *
 * This runs ALONGSIDE Creator Kingdom's credits-for-assignments track,
 * not instead of it (Q5). Nothing here reads or writes a credit
 * balance, an assignment or a tier: a creator can be in both, and an
 * existing creator's balance cannot be changed by anything in this
 * module.
 *
 * Pure: no database, no server-only. The rules live here so they can
 * be tested without a connection.
 * =================================================================== */

/** The agreement a partner accepts. Bump when the wording changes. */
export const PARTNER_AGREEMENT_VERSION = "1.0-draft";

/** One board per approved partner. Stated in the agreement and enforced. */
export const BOARDS_PER_PARTNER = 1;
/** Both videos are required before the partnership is complete. */
export const VIDEOS_REQUIRED = 2;

export type PartnerStage =
  | "applied"              // waiting for review
  | "approved"             // approved; board recorded; video 1 can be submitted
  | "video1_submitted"     // link in, waiting for review
  | "video1_approved"      // accepted
  | "video1_boosting"      // promotional support running
  | "awaiting_fulfilment"  // board owed, campaign and manufacturing pending
  | "fulfilled"            // board dispatched — ONLY now may video 2 be submitted
  | "video2_submitted"
  | "video2_approved"
  | "video2_boosting"
  | "complete"
  // Terminal, off the happy path.
  | "rejected"
  | "withdrawn"
  | "suspended";

/** The happy path, in order. Index position is the progress measure. */
export const STAGE_ORDER: PartnerStage[] = [
  "applied",
  "approved",
  "video1_submitted",
  "video1_approved",
  "video1_boosting",
  "awaiting_fulfilment",
  "fulfilled",
  "video2_submitted",
  "video2_approved",
  "video2_boosting",
  "complete",
];

export const TERMINAL_STAGES: PartnerStage[] = ["rejected", "withdrawn", "suspended"];

export function stageIndex(stage: PartnerStage): number {
  return STAGE_ORDER.indexOf(stage);
}

/**
 * Every legal move. A stage not listed as a source has no moves, which
 * is what makes the terminal stages terminal.
 *
 * Read the gate that matters: video2_submitted is reachable only from
 * "fulfilled". A partner cannot post a video about a board they have
 * not been sent, however the request reaches us.
 */
const TRANSITIONS: Record<PartnerStage, PartnerStage[]> = {
  applied:             ["approved", "rejected", "withdrawn"],
  approved:            ["video1_submitted", "withdrawn", "suspended"],
  video1_submitted:    ["video1_approved", "approved", "withdrawn", "suspended"],
  video1_approved:     ["video1_boosting", "awaiting_fulfilment", "withdrawn", "suspended"],
  video1_boosting:     ["awaiting_fulfilment", "withdrawn", "suspended"],
  awaiting_fulfilment: ["fulfilled", "withdrawn", "suspended"],
  fulfilled:           ["video2_submitted", "withdrawn", "suspended"],
  video2_submitted:    ["video2_approved", "fulfilled", "withdrawn", "suspended"],
  video2_approved:     ["video2_boosting", "complete", "withdrawn", "suspended"],
  video2_boosting:     ["complete", "withdrawn", "suspended"],
  complete:            [],
  rejected:            [],
  withdrawn:           [],
  suspended:           [],
};

export function canTransition(from: PartnerStage, to: PartnerStage): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function nextStages(from: PartnerStage): PartnerStage[] {
  return TRANSITIONS[from] ?? [];
}

/** Which video, if any, the partner may submit right now. */
export function submittableVideo(stage: PartnerStage): 1 | 2 | null {
  if (stage === "approved") return 1;
  // A rejected first video returns the partner to "approved", so this
  // one condition covers resubmission too.
  if (stage === "fulfilled") return 2;
  return null;
}

/**
 * Why a submission was refused, in words the partner reads. Null when
 * the submission is allowed.
 */
export function refusalFor(stage: PartnerStage, video: 1 | 2): string | null {
  if (submittableVideo(stage) === video) return null;
  if (video === 2 && stageIndex(stage) >= 0 && stageIndex(stage) < stageIndex("fulfilled")) {
    return "Your second video comes after your board arrives. We will tell you when it is on its way.";
  }
  if (video === 2 && stage === "video2_submitted") {
    return "Your second video is already with us for review.";
  }
  if (video === 1 && stage === "video1_submitted") {
    return "Your first video is already with us for review.";
  }
  if (TERMINAL_STAGES.includes(stage)) {
    return "This partnership is closed.";
  }
  return "That is not the next step in your partnership.";
}

/* ----------------------- The dashboard steps ---------------------- */

export type StepState = "done" | "current" | "todo";

export interface PartnerStep {
  key: string;
  label: string;
  detail: string;
  state: StepState;
}

/**
 * The seven steps a partner sees. Derived from the stage so the
 * dashboard cannot disagree with the database.
 */
export function stepsFor(stage: PartnerStage, boardName?: string): PartnerStep[] {
  const at = stageIndex(stage);
  const closed = TERMINAL_STAGES.includes(stage);

  const step = (
    key: string, label: string, detail: string,
    doneFrom: PartnerStage, currentAt: PartnerStage[],
  ): PartnerStep => {
    if (closed) return { key, label, detail, state: "todo" };
    const state: StepState =
      at >= stageIndex(doneFrom) ? "done"
      : currentAt.includes(stage) ? "current"
      : "todo";
    return { key, label, detail, state };
  };

  return [
    step("approved", "Application approved",
         "We have reviewed your channels and welcomed you in.",
         "approved", ["applied"]),
    step("board", "Game board selected",
         boardName ? `Your choice: ${boardName}.` : "Choose the board you would like.",
         "applied", []),
    step("video1", "First video approved",
         "Introduce the contests to your audience, then send us the link.",
         "video1_approved", ["approved", "video1_submitted"]),
    step("boost1", "First video boosting",
         "We put promotional support behind your video.",
         "video1_boosting", ["video1_approved"]),
    step("fulfil", "Awaiting your board",
         "Your board is sent after a successful campaign and manufacturing.",
         "fulfilled", ["video1_boosting", "awaiting_fulfilment"]),
    step("video2", "Second video submitted",
         "Unbox it, play it, review it honestly — then send us the link.",
         "video2_approved", ["fulfilled", "video2_submitted"]),
    step("boost2", "Second video boosting",
         "We put promotional support behind your second video too.",
         "video2_boosting", ["video2_approved"]),
  ];
}

/** 0–1, for a progress bar. Terminal stages report 0. */
export function progressFraction(stage: PartnerStage): number {
  if (TERMINAL_STAGES.includes(stage)) return 0;
  const i = stageIndex(stage);
  if (i < 0) return 0;
  return i / (STAGE_ORDER.length - 1);
}

export const STAGE_LABEL: Record<PartnerStage, string> = {
  applied: "Application received",
  approved: "Approved — first video next",
  video1_submitted: "First video in review",
  video1_approved: "First video approved",
  video1_boosting: "First video boosting",
  awaiting_fulfilment: "Awaiting your board",
  fulfilled: "Board on its way",
  video2_submitted: "Second video in review",
  video2_approved: "Second video approved",
  video2_boosting: "Second video boosting",
  complete: "Partnership complete",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
  suspended: "Suspended",
};
