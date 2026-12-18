import { NextResponse } from "next/server";
import { entryGate, requestFingerprint } from "@/lib/contests/service";
import { registerEntrant } from "@/lib/contests/register";
import { INVENTION_CONTEST_ID } from "@/lib/contests/config";
import {
  castConceptVote, conceptOwner, conceptVoteBy,
} from "@/lib/db/collections/contests";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";
import { flag } from "@/lib/feature-flags";

export const runtime = "nodejs";

/**
 * Cast one public vote for a shortlisted invention concept.
 *
 * Body: { submissionId, email, displayName?, country?, agreeRules, age13Plus }
 *
 * Mirrors the board ballot deliberately: the vote is written at once
 * and the voter is emailed a confirmation link, but it does not count
 * toward any public tally until that link is clicked. Every tally
 * filters on a confirmed email.
 *
 * One vote per person is a UNIQUE INDEX on (contestId, entrantId) in
 * `conceptVotes`, so two racing requests cannot both be accepted.
 */
export async function POST(req: Request) {
  if (!flag("conceptVoting")) {
    return NextResponse.json(
      { error: "Voting on the concepts is not open yet." }, { status: 503 });
  }

  const gate = await entryGate(INVENTION_CONTEST_ID);
  if (!gate.open) {
    return NextResponse.json({ error: gate.reason }, { status: 503 });
  }

  let body: {
    submissionId?: string; email?: string; displayName?: string;
    country?: string; agreeRules?: boolean; age13Plus?: boolean;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  if (!body.submissionId) {
    return NextResponse.json({ error: "Choose a concept to vote for." }, { status: 400 });
  }
  if (!body.email) {
    return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
  }
  if (!body.age13Plus) {
    return NextResponse.json(
      { error: "You must be 13 or older to take part." }, { status: 400 });
  }
  if (!body.agreeRules) {
    return NextResponse.json(
      { error: "Please agree to the official rules." }, { status: 400 });
  }

  // The concept must exist, belong to this contest, and be published.
  // An unpublished submission is private: accepting a vote for one
  // would also confirm to a stranger that it exists.
  const owner = await conceptOwner(body.submissionId);
  if (!owner || owner.contestId !== INVENTION_CONTEST_ID || !owner.showcased) {
    return NextResponse.json(
      { error: "That concept is not in the gallery." }, { status: 404 });
  }

  const reg = await registerEntrant({
    contest: gate.contest,
    email: body.email,
    displayName: body.displayName,
    country: body.country,
  });
  if (!reg.ok) return NextResponse.json({ error: reg.error }, { status: reg.status });

  // An inventor cannot vote for their own concept. Without this the
  // contest is decided by who is most willing to vote for themselves.
  if (owner.entrantId === reg.entrant.id) {
    return NextResponse.json({
      error: "This is your own concept. You can vote for any of the others.",
    }, { status: 400 });
  }

  const existing = await conceptVoteBy(INVENTION_CONTEST_ID, reg.entrant.id);
  if (existing) {
    return NextResponse.json({
      ok: true,
      alreadyVoted: true,
      submissionId: existing.submissionId,
      needsConfirmation: !reg.entrant.emailVerifiedAt,
      message: reg.entrant.emailVerifiedAt
        ? "You have already voted for a concept. One vote per person."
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

  const cast = await castConceptVote({
    contestId: INVENTION_CONTEST_ID,
    entrantId: reg.entrant.id,
    submissionId: body.submissionId,
    visitorHash: fp.visitorHash,
    ipHash: fp.ipHash,
  });

  if (!cast.ok) {
    // The unique index refused it: a vote landed for this entrant
    // between our read above and this write.
    return NextResponse.json({
      ok: true, alreadyVoted: true,
      message: "You have already voted for a concept. One vote per person.",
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
