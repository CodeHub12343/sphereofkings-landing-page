import { NextResponse } from "next/server";
import { entryGate, requestFingerprint } from "@/lib/contests/service";
import { registerEntrant } from "@/lib/contests/register";
import { VOTE_CONTEST_ID, isBallotBoard } from "@/lib/contests/config";
import { castVote, voteFor } from "@/lib/db/collections/contests";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Cast one vote in the People's Choice board contest.
 *
 * Body: { boardId, email, displayName?, country?, agreeRules, age13Plus }
 *
 * The vote is written immediately and the entrant is emailed a
 * confirmation link. It does not count toward the public tally or the
 * winner draw until that link is clicked — every tally filters on a
 * verified email.
 *
 * Duplicate prevention is a UNIQUE INDEX on (contestId, entrantId), so a
 * second vote is refused by the database even if two requests race.
 */
export async function POST(req: Request) {
  const gate = await entryGate(VOTE_CONTEST_ID);
  if (!gate.open) {
    return NextResponse.json({ error: gate.reason }, { status: 503 });
  }

  let body: {
    boardId?: string; email?: string; displayName?: string; country?: string;
    agreeRules?: boolean; age13Plus?: boolean;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  if (!body.boardId || !isBallotBoard(body.boardId)) {
    return NextResponse.json({ error: "Choose a game board to vote for." }, { status: 400 });
  }
  if (!body.email) {
    return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
  }
  if (!body.age13Plus) {
    return NextResponse.json(
      { error: "You must be 13 or older to enter." }, { status: 400 });
  }
  if (!body.agreeRules) {
    return NextResponse.json(
      { error: "Please agree to the official rules." }, { status: 400 });
  }

  const reg = await registerEntrant({
    contest: gate.contest,
    email: body.email,
    displayName: body.displayName,
    country: body.country,
  });
  if (!reg.ok) return NextResponse.json({ error: reg.error }, { status: reg.status });

  const existing = await voteFor(VOTE_CONTEST_ID, reg.entrant.id);
  if (existing) {
    return NextResponse.json({
      ok: true,
      alreadyVoted: true,
      boardId: existing.boardId,
      needsConfirmation: !reg.entrant.emailVerifiedAt,
      message: reg.entrant.emailVerifiedAt
        ? "You have already voted in this contest. One vote per person."
        : "You have already voted. Check your inbox and confirm your email to make it count.",
    });
  }

  const fp = await requestFingerprint();

  const limit = await rateLimit("contest-vote", fp);
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }
  const cast = await castVote({
    contestId: VOTE_CONTEST_ID,
    entrantId: reg.entrant.id,
    boardId: body.boardId,
    visitorHash: fp.visitorHash,
    ipHash: fp.ipHash,
  });

  if (!cast.ok) {
    // The unique index refused it — someone voted on this entrant in
    // the time between our read and our write.
    return NextResponse.json({
      ok: true, alreadyVoted: true,
      message: "You have already voted in this contest. One vote per person.",
    });
  }

  return NextResponse.json({
    ok: true,
    alreadyVoted: false,
    needsConfirmation: !reg.entrant.emailVerifiedAt,
    emailSent: reg.emailSent,
    message: reg.entrant.emailVerifiedAt
      ? "Your vote has been counted. Thank you."
      : "Your vote is recorded. Check your inbox and click the confirmation link to make it count.",
  });
}
