import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { getMatch } from "@/lib/db/collections/matches";
import { authResponse, hasPusher } from "@/lib/realtime/pusher";
import { guardPlayer } from "@/lib/trust/guard";

export const runtime = "nodejs";

/**
 * Pusher auth endpoint for private + presence channels.
 *
 * Channel naming in use:
 *   match-<id>            match state fan-out (both players + spectators)
 *   presence-match-<id>   presence roster for a match
 *   private-rtc-<id>      WebRTC signalling for a match's video call
 *   private-user-<id>     per-player notification channel
 *
 * Every branch verifies that the signed-in player is entitled to the
 * channel BEFORE signing. The RTC channel additionally requires the
 * video capability, so an unverified or video-banned account cannot
 * subscribe to signalling at all.
 */
export async function POST(req: Request) {
  if (!hasPusher()) {
    return NextResponse.json({ error: "pusher not configured" }, { status: 503 });
  }
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  const form = await req.formData();
  const socketId = String(form.get("socket_id") ?? "");
  const channel = String(form.get("channel_name") ?? "");
  if (!socketId || !channel) {
    return NextResponse.json({ error: "missing socket_id or channel_name" }, { status: 400 });
  }

  // Per-player notification channel: only its owner may subscribe.
  const userMatch = /^private-user-(.+)$/.exec(channel);
  if (userMatch) {
    if (userMatch[1] !== me.id) {
      return NextResponse.json({ error: "not your channel" }, { status: 403 });
    }
    const auth = authResponse(socketId, channel, {
      user_id: me.id,
      user_info: { username: me.username },
    });
    if (!auth) return NextResponse.json({ error: "auth failed" }, { status: 500 });
    return NextResponse.json({ auth });
  }

  const isRtc = channel.startsWith("private-rtc-");
  const matchId = channel
    .replace(/^private-rtc-/, "")
    .replace(/^presence-/, "")
    .replace(/^match-/, "");

  const match = await getMatch(matchId);
  if (!match) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parties = [match.challenger.playerId, match.opponent.playerId];
  if (!parties.includes(me.id)) {
    return NextResponse.json({ error: "not a party" }, { status: 403 });
  }

  if (isRtc) {
    const g = await guardPlayer(me, "video-call");
    if (!g.ok) return g.response;
  }

  const auth = authResponse(socketId, channel, {
    user_id: me.id,
    user_info: { username: me.username, displayName: me.displayName },
  });
  if (!auth) return NextResponse.json({ error: "auth failed" }, { status: 500 });
  return NextResponse.json({ auth });
}
