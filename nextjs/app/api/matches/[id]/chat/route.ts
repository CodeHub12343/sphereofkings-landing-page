// In-match chat endpoint — append-only ring buffer (last 50 messages)
// stored on the match document. Only the two players can send.
// Anyone with the match URL can read.

import { NextResponse, type NextRequest } from "next/server";
import { getMatch, updateMatch } from "@/lib/db/collections/matches";
import { currentPlayer } from "@/lib/auth/player-session";
import { guardPlayer } from "@/lib/trust/guard";
import { moderateText } from "@/lib/moderation";

export const runtime = "nodejs";

const MAX_MESSAGES = 50;
const MAX_LEN = 240;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const match = await getMatch(id);
  if (!match) return NextResponse.json({ error: "not-found" }, { status: 404 });
  return NextResponse.json({ messages: match.chatMessages ?? [] });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "signed-out" }, { status: 401 });
  const match = await getMatch(id);
  if (!match) return NextResponse.json({ error: "not-found" }, { status: 404 });
  // Only match participants can chat.
  if (match.challenger.playerId !== me.id && match.opponent.playerId !== me.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  // Chat-mute sanctions and the under-18 consent gate apply to
  // in-match chat exactly as they do to direct messages.
  const g = await guardPlayer(me, "chat");
  if (!g.ok) return g.response;

  const body = (await req.json().catch(() => ({}))) as { text?: unknown };
  const text = String(body.text ?? "").trim().slice(0, MAX_LEN);
  if (!text) return NextResponse.json({ error: "empty" }, { status: 400 });

  // Same moderation pipeline as direct messages — in-match chat was the
  // one text surface that was shipping unscreened.
  const verdict = await moderateText(text);
  if (verdict.status === "blocked") {
    return NextResponse.json(
      { error: `Message blocked: ${verdict.reason}`, code: "moderation" },
      { status: 400 },
    );
  }

  const nextMessages = [
    ...(match.chatMessages ?? []),
    {
      playerId: me.id,
      displayName: me.displayName,
      text,
      iso: new Date().toISOString(),
    },
  ].slice(-MAX_MESSAGES);
  await updateMatch(id, { chatMessages: nextMessages });

  // Broadcast via Pusher if configured — reusing the match channel so
  // the opponent sees the new message without needing to poll.
  try {
    const { broadcast, matchChannel } = await import("@/lib/realtime/pusher");
    await broadcast(matchChannel(id), "chat", {
      playerId: me.id,
      displayName: me.displayName,
      text,
      iso: nextMessages[nextMessages.length - 1].iso,
    });
  } catch {
    // Non-fatal — the client falls back to its periodic refetch.
  }

  return NextResponse.json({ ok: true });
}
