import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { findPlayerByUsername } from "@/lib/db/collections/players";
import { addBlock, listBlockedIds, removeBlock } from "@/lib/db/collections/trust";
import { recordAuditEvent } from "@/lib/db/collections/audit";

export const runtime = "nodejs";

/** Block or unblock another player. Blocks are self-service and instant. */
export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { username?: string; playerId?: string; action?: "block" | "unblock" };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  let targetId = body.playerId;
  if (!targetId && body.username) {
    const p = await findPlayerByUsername(body.username);
    if (!p) return NextResponse.json({ error: "no such player" }, { status: 404 });
    targetId = p.id;
  }
  if (!targetId) return NextResponse.json({ error: "username or playerId required" }, { status: 400 });
  if (targetId === me.id) return NextResponse.json({ error: "you cannot block yourself" }, { status: 400 });

  const action = body.action ?? "block";
  if (action === "block") await addBlock(me.id, targetId);
  else await removeBlock(me.id, targetId);

  await recordAuditEvent({
    actor: { kind: "player", id: me.id },
    action: `player.${action}`,
    target: { collection: "playerBlocks", id: `${me.id}:${targetId}` },
    summary: `${me.username} ${action === "block" ? "blocked" : "unblocked"} ${targetId}`,
  }).catch(() => {});

  return NextResponse.json({ ok: true, action });
}

export async function GET() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  return NextResponse.json({ blocked: await listBlockedIds(me.id) });
}
