import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import {
  attachVideo, getPartnershipByPlayer, videoAlreadyClaimed,
  ensureBoardPartnershipIndexes, StageError,
} from "@/lib/db/collections/board-partnerships";
import { parsePostUrl, PostParseError } from "@/lib/creator-kingdom/post-verification";
import { refusalFor, submittableVideo } from "@/lib/creator-kingdom/board-programme";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Submit a video link.
 *
 * The stage decides which video is expected; the client does not. A
 * request for video 2 before the board has been recorded as fulfilled
 * is refused here, and would be refused again by the stage guard in
 * `attachVideo` even if this check were removed.
 */
export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const limit = await rateLimit("partner-video", { visitorHash: me.id });
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url) return NextResponse.json({ error: "Paste the link to your video." }, { status: 400 });

  await ensureBoardPartnershipIndexes();
  const p = await getPartnershipByPlayer(me.id);
  if (!p) {
    return NextResponse.json({ error: "You are not in the programme yet." }, { status: 404 });
  }

  const expected = submittableVideo(p.stage);
  if (!expected) {
    // Report the refusal for whichever video the partner is most
    // likely to have meant, so the message is about their situation.
    const asked = body.n === 2 ? 2 : 1;
    return NextResponse.json(
      { error: refusalFor(p.stage, asked) ?? "Not the next step." },
      { status: 409 },
    );
  }
  if (body.n !== undefined && Number(body.n) !== expected) {
    return NextResponse.json(
      { error: refusalFor(p.stage, Number(body.n) === 2 ? 2 : 1) ?? "Not the next step." },
      { status: 409 },
    );
  }

  let parsed;
  try { parsed = parsePostUrl(url); }
  catch (e) {
    if (e instanceof PostParseError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    throw e;
  }

  if (await videoAlreadyClaimed(parsed.platform, parsed.canonicalId)) {
    return NextResponse.json(
      { error: "That video has already been submitted to the programme." },
      { status: 409 },
    );
  }

  const from = p.stage;
  const to = expected === 1 ? "video1_submitted" as const : "video2_submitted" as const;

  try {
    const updated = await attachVideo(p.id, from, to, {
      n: expected,
      url,
      normalizedUrl: parsed.normalizedUrl,
      platform: parsed.platform,
      canonicalId: parsed.canonicalId,
      submittedAt: new Date().toISOString(),
    }, me.id);
    return NextResponse.json({ ok: true, stage: updated.stage, n: expected });
  } catch (e) {
    if (e instanceof StageError) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    throw e;
  }
}
