import type { Metadata } from "next";
import Link from "next/link";
import { listReports, listReportsAgainst } from "@/lib/db/collections/safety-io";
import { strikeCount } from "@/lib/db/collections/trust";
import { recommendedSanction } from "@/lib/trust/policy";
import type { ModerationReport, ReportPriority } from "@/lib/db/collections/safety";
import {
  CATEGORY_LABELS, isOverdue, PRIORITY_RESPONSE_HOURS, SYSTEM_REPORTER_ID,
  type ReportCategory,
} from "@/lib/trust/moderation-policy";
import ResolveControls from "./ResolveControls";

export const metadata: Metadata = { title: "Reports · Admin · Sphere of Kings" };
export const dynamic = "force-dynamic";

const PRIORITY_ORDER: Record<ReportPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
const PRIORITY_COLOR: Record<ReportPriority, string> = {
  urgent: "#ff6b7a", high: "#ffb347", normal: "#c9a227", low: "#6b7a85",
};

export default async function AdminReportsPage() {
  const [openRaw, reviewing, resolved] = await Promise.all([
    listReports("open"),
    listReports("reviewing"),
    listReports("resolved").then((r) => r.slice(0, 30)),
  ]);

  // Triage order: child-safety and live-call reports first, then age.
  const queue = [...reviewing, ...openRaw].sort((a, b) => {
    const p = PRIORITY_ORDER[a.priority ?? "normal"] - PRIORITY_ORDER[b.priority ?? "normal"];
    return p !== 0 ? p : a.createdAt.localeCompare(b.createdAt);
  });

  // Per-offender context the moderator needs before deciding: how many
  // strikes they already carry, and how many other reports are open.
  const context = new Map<string, { strikes: number; priorReports: number }>();
  for (const r of queue) {
    if (!r.offenderId || context.has(r.offenderId)) continue;
    const [strikes, prior] = await Promise.all([
      strikeCount(r.offenderId).catch(() => 0),
      listReportsAgainst(r.offenderId).catch(() => [] as ModerationReport[]),
    ]);
    context.set(r.offenderId, { strikes, priorReports: prior.length });
  }

  const urgent = queue.filter((r) => (r.priority ?? "normal") === "urgent").length;
  // Past the response-time commitment and still unclaimed. The number
  // the rota is judged on; see docs/moderation.md.
  const overdue = queue.filter((r) =>
    isOverdue({ createdAt: r.createdAt, status: r.status, priority: r.priority ?? "normal" })).length;

  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 1180, margin: "0 auto" }}>
      <header style={{ marginBottom: 20 }}>
        <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                    textTransform: "uppercase", margin: "0 0 6px" }}>Trust &amp; safety</p>
        <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 24 }}>
          Moderation queue <OpenBadge count={queue.length} />
        </h1>
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13, marginTop: 8 }}>
          {urgent > 0 && (
            <strong style={{ color: "#ff6b7a" }}>{urgent} urgent · </strong>
          )}
          {overdue > 0 && (
            <strong style={{ color: "#ffb347" }}>{overdue} past the response target · </strong>
          )}
          Applying a restriction creates an enforced sanction on the account and emails the player
          the reason, with a link to appeal.{" "}
          <Link href="/admin/trust/sanctions" style={{ color: "var(--gold-light,#f0c040)" }}>
            Live sanctions
          </Link>
          {" · "}
          <Link href="/admin/trust/appeals" style={{ color: "var(--gold-light,#f0c040)" }}>
            Appeals
          </Link>
          {" · "}
          <Link href="/admin/trust" style={{ color: "var(--gold-light,#f0c040)" }}>
            Verifications
          </Link>
          {" · "}
          <Link href="/admin/trust/calls" style={{ color: "var(--gold-light,#f0c040)" }}>
            Video calls
          </Link>
        </p>
      </header>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>
          Needs a decision ({queue.length})
        </h2>
        {queue.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>Nothing waiting. Queue is clear.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex",
                        flexDirection: "column", gap: 10 }}>
            {queue.map((r) => {
              const ctx = r.offenderId ? context.get(r.offenderId) : undefined;
              const priority = (r.priority ?? "normal") as ReportPriority;
              return (
                <li key={r.id} style={{
                  padding: 14, background: "var(--bg2,#0d0b08)",
                  borderLeft: `3px solid ${PRIORITY_COLOR[priority]}`,
                  border: "1px solid var(--border,#2a2218)", borderRadius: 8,
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                    <div style={{ minWidth: 300, flex: 1 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{
                          fontSize: 10.5, fontWeight: 700, letterSpacing: ".08em",
                          textTransform: "uppercase", color: "#000", borderRadius: 4,
                          padding: "2px 6px", background: PRIORITY_COLOR[priority],
                        }}>{priority}</span>
                        <span style={{ fontSize: 12, color: "var(--text-muted,#a89880)",
                                       textTransform: "uppercase", letterSpacing: ".08em" }}>
                          {r.subjectKind} · {r.category ? CATEGORY_LABELS[r.category as ReportCategory] : "no category"}
                          {r.status === "reviewing" && " · claimed"}
                        </span>
                        {isOverdue({ createdAt: r.createdAt, status: r.status, priority }) && (
                          <span style={{
                            fontSize: 10.5, fontWeight: 700, letterSpacing: ".08em",
                            textTransform: "uppercase", color: "#ffb347", borderRadius: 4,
                            padding: "2px 6px", border: "1px solid #ffb347",
                          }}>
                            overdue · {PRIORITY_RESPONSE_HOURS[priority]}h target
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)", marginTop: 8 }}>
                        <strong>About:</strong>{" "}
                        {r.offenderUsername ? (
                          <Link href={`/u/${r.offenderUsername}`} style={{ color: "var(--gold-light,#f0c040)" }}>
                            @{r.offenderUsername}
                          </Link>
                        ) : (
                          <em style={{ color: "#ff6b7a" }}>no account resolved</em>
                        )}
                        {ctx && (
                          <span style={{ color: "var(--text-muted,#a89880)", fontSize: 12.5 }}>
                            {" "}· {ctx.strikes} strike{ctx.strikes === 1 ? "" : "s"} · {ctx.priorReports} report
                            {ctx.priorReports === 1 ? "" : "s"} on file
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)", marginTop: 4 }}>
                        <strong>Reason given:</strong> {r.reason}
                      </div>

                      {r.context && Object.keys(r.context).length > 0 && (
                        <div style={{ fontSize: 12, color: "var(--text-muted,#a89880)", marginTop: 6 }}>
                          {Object.entries(r.context).map(([k, v]) => (
                            <span key={k} style={{ marginRight: 10 }}>
                              {k}: <code>{v}</code>
                            </span>
                          ))}
                        </div>
                      )}

                      {r.evidence && r.evidence.length > 0 && (
                        <details style={{ marginTop: 8 }}>
                          <summary style={{ cursor: "pointer", fontSize: 12,
                                            color: "var(--gold-light,#f0c040)" }}>
                            Evidence snapshot ({r.evidence.length} line{r.evidence.length === 1 ? "" : "s"})
                          </summary>
                          <pre style={{
                            marginTop: 8, padding: 10, maxHeight: 220, overflow: "auto",
                            background: "var(--bg3,#111009)", border: "1px solid var(--border,#2a2218)",
                            borderRadius: 6, fontSize: 11.5, color: "var(--text-muted,#a89880)",
                            whiteSpace: "pre-wrap",
                          }}>{r.evidence.join("\n")}</pre>
                        </details>
                      )}

                      <div style={{ fontSize: 12, color: "var(--text-muted,#a89880)", marginTop: 6 }}>
                        {r.reporterId === SYSTEM_REPORTER_ID
                          ? "Queued automatically — child-safety policy §6"
                          : <>Reported by <code>{r.reporterId}</code></>}
                        {" · "}{new Date(r.createdAt).toLocaleString()}
                      </div>
                    </div>

                    <ResolveControls
                      reportId={r.id}
                      subjectKind={r.subjectKind}
                      offenderId={r.offenderId ?? null}
                      recommended={recommendedSanction(ctx?.strikes ?? 0)}
                      claimed={r.status === "reviewing"}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Recently resolved</h2>
        {resolved.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>None yet.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {resolved.map((r) => (
              <li key={r.id} style={{
                padding: "10px 12px", background: "var(--bg2,#0d0b08)",
                border: "1px solid var(--border,#2a2218)", borderRadius: 6,
                fontSize: 13, color: "var(--text,#f5f0e8)",
              }}>
                <strong style={{ color: "var(--gold-light,#f0c040)" }}>{r.resolution}</strong>
                {" · "}{r.subjectKind}
                {r.offenderUsername ? ` · @${r.offenderUsername}` : ""}
                {(r.sanctionIds?.length ?? 0) > 0 && (
                  <span style={{ color: "#8fd18f", fontSize: 11.5 }}> · enforced</span>
                )}
                <div style={{ fontSize: 12, color: "var(--text-muted,#a89880)" }}>
                  {r.resolutionNote} — resolved {r.resolvedAt && new Date(r.resolvedAt).toLocaleString()}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function OpenBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span style={{
      marginLeft: 10, padding: "2px 8px", fontSize: 12, verticalAlign: "middle",
      background: "var(--status-urgent,#ff6b7a)", color: "#000", borderRadius: 10, fontWeight: 700,
    }}>{count}</span>
  );
}
