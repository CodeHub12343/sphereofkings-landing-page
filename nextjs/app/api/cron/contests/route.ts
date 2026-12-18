import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import {
  listContests, updateContest, latestDraw, ensureContestIndexes,
} from "@/lib/db/collections/contests";
import { runSelection } from "@/lib/contests/draw";
import { notifyWinners } from "@/lib/contests/notify";
import { recordAuditEvent } from "@/lib/db/collections/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* =================================================================== *
 * The contest scheduler.
 *
 * Runs on a timer (Vercel cron, see vercel.json) and does three things,
 * each only when it is due:
 *
 *   1. closes a contest once its closing date has passed;
 *   2. selects winners once the selection date — close + 15 days — has
 *      passed;
 *   3. emails those winners, once.
 *
 * Every step is idempotent, because a cron WILL fire twice eventually:
 * a retry, an overlapping run, a manual curl. Closing is a no-op on an
 * already-closed contest; runSelection returns the existing draw rather
 * than making a second one; notifyWinners claims the draw row before
 * sending and the loser of that race sends nothing.
 * =================================================================== */

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  // Without a configured secret the route refuses everything rather
  // than running the draw for anyone who finds the URL.
  if (!secret) return false;
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : header;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!authorised(req)) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }

  await ensureContestIndexes().catch(() => {});
  const now = Date.now();
  const steps: Record<string, unknown>[] = [];

  for (const contest of await listContests()) {
    const closesAt = contest.closesAt ? Date.parse(contest.closesAt) : NaN;
    const selectAt = contest.selectionAt ? Date.parse(contest.selectionAt) : NaN;

    // 1. Close entries.
    if (contest.status === "open" && Number.isFinite(closesAt) && now >= closesAt) {
      await updateContest(contest.id, { status: "closed" });
      await recordAuditEvent({
        actor: { kind: "system", label: "cron" },
        action: "contest.status",
        target: { collection: "contests", id: contest.id },
        summary: `Entries closed automatically at ${contest.closesAt}`,
        details: { from: "open", to: "closed", trigger: "cron" },
      });
      steps.push({ contest: contest.id, did: "closed" });
      contest.status = "closed";
    }

    // 2. Select winners, 15 days after close.
    const selectable = contest.status === "closed" || contest.status === "sealed";
    if (selectable && Number.isFinite(selectAt) && now >= selectAt) {
      try {
        const { draw, alreadyRun } = await runSelection(contest, "cron");
        if (!alreadyRun) {
          await recordAuditEvent({
            actor: { kind: "system", label: "cron" },
            action: "contest.select",
            target: { collection: "contests", id: contest.id },
            summary: `Selected ${draw.winnerEntrantIds.length} winners from a pool of ${draw.poolSize}`,
            details: { drawId: draw.id, poolHash: draw.poolHash, poolSize: draw.poolSize,
                       method: draw.method, trigger: "cron", shortfall: draw.shortfall ?? 0 },
          });
        }
        steps.push({
          contest: contest.id,
          did: alreadyRun ? "selection-already-done" : "selected",
          winners: draw.winnerEntrantIds.length, poolHash: draw.poolHash,
        });
      } catch (err) {
        steps.push({
          contest: contest.id, did: "selection-failed",
          reason: err instanceof Error ? err.message : "unknown",
        });
      }
    }

    // 3. Email the winners, once.
    const draw = await latestDraw(contest.id);
    if (draw && !draw.notifiedAt) {
      const res = await notifyWinners(contest.id);
      if ("error" in res) {
        steps.push({ contest: contest.id, did: "notify-failed", reason: res.error });
      } else if (res.suppressed) {
        steps.push({ contest: contest.id, did: "notify-suppressed",
                     why: "FEATURE_CONTEST_WINNER_EMAILS is off" });
      } else if (!res.skipped) {
        await recordAuditEvent({
          actor: { kind: "system", label: "cron" },
          action: "contest.notify",
          target: { collection: "contests", id: contest.id },
          summary: `Emailed ${res.sent} winners`,
          details: { drawId: draw.id, sent: res.sent, failed: res.failed, trigger: "cron" },
        });
        steps.push({ contest: contest.id, did: "notified", sent: res.sent, failed: res.failed });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    ranAt: new Date().toISOString(),
    steps: steps.length ? steps : [{ did: "nothing-due" }],
  });
}
