import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { currentPlayer } from "@/lib/auth/player-session";
import { findPlayerByUsername } from "@/lib/db/collections/players";
import { ensureSafetyIndexes, Message } from "@/lib/db/collections/safety";
import {
  createReport, duplicateReport, findOrCreateConversation, insertMessage,
  listConversations, updateConversation,
} from "@/lib/db/collections/safety-io";
import { guardPlayer } from "@/lib/trust/guard";
import { evaluate } from "@/lib/trust/policy";
import { loadTrustState } from "@/lib/trust/state";
import { isBlockedEitherWay } from "@/lib/db/collections/trust";
import { moderateText } from "@/lib/moderation";
import { minorAdultMessageReview, REPORT_WINDOW_MS, SYSTEM_REPORTER_ID } from "@/lib/trust/moderation-policy";
import { pushNotification } from "@/lib/notifications";

export const runtime = "nodejs";

export async function GET() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  const conversations = await listConversations(me.id);
  return NextResponse.json({ conversations });
}

export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  // Sender gates: parental consent, chat-mute sanctions, trust level.
  const g = await guardPlayer(me, "direct-message");
  if (!g.ok) return g.response;

  let body: { toUsername?: string; body?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!body.toUsername || !body.body) {
    return NextResponse.json({ error: "toUsername and body required" }, { status: 400 });
  }
  const other = await findPlayerByUsername(body.toUsername);
  if (!other) return NextResponse.json({ error: "recipient not found" }, { status: 404 });
  if (other.id === me.id) {
    return NextResponse.json({ error: "cannot message yourself" }, { status: 400 });
  }
  const otherTrust = await loadTrustState(other);
  if (evaluate(otherTrust, "direct-message")) {
    return NextResponse.json(
      { error: "That player is not accepting messages right now." }, { status: 403 },
    );
  }
  if (await isBlockedEitherWay(me.id, other.id)) {
    return NextResponse.json(
      { error: "That player is not accepting messages right now." }, { status: 403 },
    );
  }

  const verdict = await moderateText(body.body);
  if (verdict.status === "blocked") {
    return NextResponse.json({ error: `Message blocked: ${verdict.reason}` }, { status: 400 });
  }

  await ensureSafetyIndexes();

  const convo = await findOrCreateConversation({
    initiatorId: me.id, initiatorUsername: me.username, initiatorDisplayName: me.displayName,
    otherId: other.id, otherUsername: other.username, otherDisplayName: other.displayName,
  });

  const now = new Date().toISOString();
  const msg: Message = {
    id: randomUUID(),
    conversationId: convo.id,
    senderId: me.id,
    body: body.body.trim(),
    createdAt: now,
    moderationStatus: verdict.status,
    moderationReason: verdict.status === "flagged" ? verdict.reason : undefined,
    moderationScore: "score" in verdict ? verdict.score : undefined,
  };
  await insertMessage(msg);
  await updateConversation(convo.id, { lastMessageAt: now });

  // child-safety.md §6: "Any text message between a minor and an adult
  // triggers an automatic review." A clean toxicity score does not
  // excuse it — the risk the sentence is about reads as polite to a
  // classifier — so the trigger is who is talking, not what was said.
  const review = minorAdultMessageReview({
    senderIsMinor: g.trust.isMinor,
    recipientIsMinor: otherTrust.isMinor,
    moderationStatus: verdict.status,
  });
  if (review) {
    // One queue item per conversation per day, carrying the thread as
    // evidence, rather than one per message — a moderator reads the
    // conversation either way, and a flood is a queue nobody reads.
    const since = new Date(Date.now() - REPORT_WINDOW_MS).toISOString();
    const already = await duplicateReport(
      SYSTEM_REPORTER_ID, "conversation", convo.id, since,
    );
    if (!already) {
      await createReport({
        reporterId: SYSTEM_REPORTER_ID,
        subjectKind: "conversation",
        subjectId: convo.id,
        reason: review.reason,
        offenderId: g.trust.isMinor ? other.id : me.id,
        offenderUsername: g.trust.isMinor ? other.username : me.username,
        priority: review.priority,
        context: { conversationId: convo.id, trigger: "minor-adult-message" },
        evidence: [`[${now}] ${me.username}: ${msg.body}`],
      }).catch(() => {});
    }
  }

  // Notify the other side (unless muted).
  const muted = (convo.muted as Record<string, boolean>)[other.id];
  if (!muted) {
    await pushNotification({
      recipientId: other.id,
      kind: "message-received",
      payload: { conversationId: convo.id, fromDisplayName: me.displayName, fromUsername: me.username },
    });
  }

  return NextResponse.json({ message: msg, conversationId: convo.id });
}
