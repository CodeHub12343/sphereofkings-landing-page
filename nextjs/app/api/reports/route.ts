import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { fileReport } from "@/lib/trust/reports";
import type { ReportSubject } from "@/lib/db/collections/safety";
import { isReportCategory, type ReportCategory } from "@/lib/trust/moderation-policy";

export const runtime = "nodejs";

const SUBJECTS: ReportSubject[] = [
  "player", "message", "match", "conversation", "profile", "video-session", "creation",
];

export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: {
    subjectKind?: ReportSubject;
    subjectId?: string;
    reason?: string;
    category?: ReportCategory;
    alsoBlock?: boolean;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!body.subjectKind || !SUBJECTS.includes(body.subjectKind)) {
    return NextResponse.json({ error: "bad subject kind" }, { status: 400 });
  }
  if (!body.subjectId) return NextResponse.json({ error: "subject id required" }, { status: 400 });
  if (!body.reason || body.reason.trim().length < 3) {
    return NextResponse.json({ error: "Tell us briefly what happened." }, { status: 400 });
  }
  if (body.category && !isReportCategory(body.category)) {
    return NextResponse.json({ error: "bad category" }, { status: 400 });
  }

  const result = await fileReport({
    reporterId: me.id,
    subjectKind: body.subjectKind,
    subjectId: body.subjectId,
    reason: body.reason,
    category: body.category,
    alsoBlock: !!body.alsoBlock,
  });

  if (!result.ok) {
    const status = result.code === "rate-limited" ? 429 : 409;
    return NextResponse.json({ error: result.error, code: result.code }, { status });
  }

  return NextResponse.json({
    ok: true,
    reportId: result.report.id,
    priority: result.report.priority,
    escalated: result.escalated,
  });
}
