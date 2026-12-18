import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { headers } from "next/headers";
import { currentPlayer } from "@/lib/auth/player-session";
import { ballot } from "@/lib/contests/config";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";
import {
  createPartnership, ensureBoardPartnershipIndexes, getPartnershipByPlayer,
} from "@/lib/db/collections/board-partnerships";

export const runtime = "nodejs";

const PLATFORMS = ["tiktok", "instagram", "facebook", "youtube", "twitch", "x", "other"];

/**
 * Apply to the two-video board programme.
 *
 * Writes only to boardPartnerships. A Creator Kingdom balance, tier or
 * assignment cannot be affected by this route, which is what lets the
 * two programmes run side by side (Q5).
 */
export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) {
    return NextResponse.json(
      { error: "Sign in first so we can attach the partnership to your account." },
      { status: 401 },
    );
  }

  // Keyed on the account, not a cookie: a signed-in caller cannot
  // rotate their way out of it.
  const limit = await rateLimit("partner-apply", { visitorHash: me.id });
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  const str = (k: string) => typeof body[k] === "string" ? (body[k] as string).trim() : "";

  const platform = str("platform").toLowerCase();
  if (!PLATFORMS.includes(platform)) {
    return NextResponse.json({ error: "Choose where you publish." }, { status: 400 });
  }

  const profileUrl = str("profileUrl");
  if (!/^https?:\/\/\S+\.\S+/.test(profileUrl)) {
    return NextResponse.json(
      { error: "Enter the full address of your profile, starting with https://" },
      { status: 400 },
    );
  }

  // Followers are self-reported and optional — the programme has no
  // minimum, so an empty answer must not block an application.
  let followers: number | null = null;
  if (body.followers !== null && body.followers !== undefined && body.followers !== "") {
    const n = Number(body.followers);
    if (!Number.isFinite(n) || n < 0 || n > 1e10) {
      return NextResponse.json({ error: "Follower count does not look right." }, { status: 400 });
    }
    followers = Math.floor(n);
  }

  const boardId = str("boardId");
  const board = ballot().find((b) => b.boardId === boardId);
  if (!board) {
    return NextResponse.json({ error: "Choose the board you would like." }, { status: 400 });
  }

  if (body.agreed !== true) {
    return NextResponse.json(
      { error: "Please accept the partner agreement, including the disclosure requirement." },
      { status: 400 },
    );
  }

  await ensureBoardPartnershipIndexes();
  const existing = await getPartnershipByPlayer(me.id);
  if (existing) {
    return NextResponse.json(
      { error: "You have already applied.", redirect: "/influencers/boards/dashboard" },
      { status: 409 },
    );
  }

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ipHash = ip ? createHash("sha256").update(ip).digest("hex").slice(0, 32) : undefined;

  const email = me.emailLower ?? "";
  if (!email) {
    return NextResponse.json(
      { error: "Your account has no email address. Add one before applying." },
      { status: 400 },
    );
  }

  try {
    const row = await createPartnership({
      playerId: me.id,
      email,
      displayName: me.displayName || me.username || "Creator",
      platform,
      profileUrl,
      followers,
      boardId: board.boardId,
      boardName: board.name,
      ipHash,
    });
    return NextResponse.json({ ok: true, id: row.id, referralCode: row.referralCode });
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (msg.includes("E11000")) {
      return NextResponse.json(
        { error: "You have already applied.", redirect: "/influencers/boards/dashboard" },
        { status: 409 },
      );
    }
    throw e;
  }
}
