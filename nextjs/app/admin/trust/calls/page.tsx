import type { Metadata } from "next";
import Link from "next/link";
import { listVideoSessions } from "@/lib/db/collections/trust";
import { findPlayerById } from "@/lib/db/collections/players";
import {
  isOpen, METADATA_RETENTION_DAYS, RECORDS_MEDIA, videoRecordExpired,
  type CallStatus,
} from "@/lib/video/policy";
import { flag } from "@/lib/feature-flags";
import { hasTurn } from "@/lib/video/ice";

export const metadata: Metadata = { title: "Calls · Trust · Sphere of Kings" };
export const dynamic = "force-dynamic";

/* child-safety.md §6 puts live A/V reports in the one-hour urgent lane.
 * A moderator given an hour to act on a call needs to be able to see
 * whether it is still running and who is in it — there is no transcript
 * and, by design, no recording. Before this page the data existed and
 * nothing read it. */

const STATUS_COLOR: Record<CallStatus, string> = {
  live: "#4fb07d",
  connecting: "#ffb347",
  requested: "#c9a227",
  ended: "#6b7a85",
  declined: "#6b7a85",
  failed: "#ff6b7a",
};

function duration(s: { startedAt?: string; endedAt?: string }): string {
  if (!s.startedAt) return "never connected";
  const end = s.endedAt ? Date.parse(s.endedAt) : Date.now();
  const secs = Math.max(0, Math.round((end - Date.parse(s.startedAt)) / 1000));
  const m = Math.floor(secs / 60);
  return m > 0 ? `${m}m ${secs % 60}s` : `${secs}s`;
}

export default async function AdminCallsPage() {
  const sessions = await listVideoSessions(120).catch(() => []);
  const open = sessions.filter((s) => isOpen(s.status));
  const past = sessions.filter((s) => !isOpen(s.status));
  const expiring = past.filter((s) => videoRecordExpired(s)).length;

  const names = new Map<string, string>();
  for (const s of sessions) {
    for (const id of s.participantIds) {
      if (names.has(id)) continue;
      const p = await findPlayerById(id).catch(() => null);
      names.set(id, p ? `@${p.username}` : id);
    }
  }
  const who = (id: string) => names.get(id) ?? id;

  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 1100, margin: "0 auto" }}>
      <header style={{ marginBottom: 20 }}>
        <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                    textTransform: "uppercase", margin: "0 0 6px" }}>Trust &amp; safety</p>
        <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 24 }}>Video calls</h1>
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13, marginTop: 8, lineHeight: 1.7 }}>
          {RECORDS_MEDIA ? null : (
            <>
              <strong>Nothing is recorded.</strong> The stream is peer-to-peer and never reaches our
              servers, so there is no media, no transcript and no still frame to review — only who,
              when, how long, and how it ended. A report filed from inside a call ends the call
              immediately and files as urgent.{" "}
            </>
          )}
          <Link href="/admin/reports" style={{ color: "var(--gold-light,#f0c040)" }}>Moderation queue</Link>
          {" · "}
          <Link href="/admin/trust/sanctions" style={{ color: "var(--gold-light,#f0c040)" }}>Sanctions</Link>
        </p>
        <p style={{ fontSize: 12.5, color: "var(--text-muted,#a89880)", marginTop: 6 }}>
          Calling is <strong style={{ color: flag("videoCalls") ? "#4fb07d" : "#ffb347" }}>
            {flag("videoCalls") ? "enabled" : "disabled by feature flag"}
          </strong>
          {" · relay: "}
          <strong style={{ color: hasTurn() ? "#4fb07d" : "#ffb347" }}>
            {hasTurn() ? "configured" : "none — some networks cannot connect"}
          </strong>
          {" · metadata kept "}{METADATA_RETENTION_DAYS}{" days"}
          {expiring > 0 && <> · <strong style={{ color: "#ffb347" }}>{expiring} record{expiring === 1 ? "" : "s"} past retention</strong></>}
        </p>
      </header>

      <section style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>
          In progress ({open.length})
        </h2>
        {open.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>No calls open right now.</p>
        ) : (
          <Rows sessions={open} who={who} />
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Recent ({past.length})</h2>
        {past.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>Nothing yet.</p>
        ) : (
          <Rows sessions={past} who={who} />
        )}
      </section>
    </main>
  );
}

function Rows({
  sessions, who,
}: {
  sessions: Awaited<ReturnType<typeof listVideoSessions>>;
  who: (id: string) => string;
}) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex",
                  flexDirection: "column", gap: 8 }}>
      {sessions.map((s) => {
        const status = s.status as CallStatus;
        const consented = s.participantIds.filter((p) => !!s.consent?.[p]).length;
        return (
          <li key={s.id} style={{
            padding: "11px 13px", background: "var(--bg2,#0d0b08)",
            borderLeft: `3px solid ${STATUS_COLOR[status]}`,
            border: "1px solid var(--border,#2a2218)", borderRadius: 7,
            fontSize: 13, color: "var(--text,#f5f0e8)",
          }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{
                fontSize: 10.5, fontWeight: 700, letterSpacing: ".08em",
                textTransform: "uppercase", color: "#000", borderRadius: 4,
                padding: "2px 6px", background: STATUS_COLOR[status],
              }}>{status}</span>
              <span>{who(s.participantIds[0])} ↔ {who(s.participantIds[1])}</span>
              {(s.reportIds?.length ?? 0) > 0 && (
                <span style={{ color: "#ff6b7a", fontSize: 11.5, fontWeight: 700 }}>
                  REPORTED ({s.reportIds!.length})
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted,#a89880)", marginTop: 5 }}>
              consent {consented}/2 · {duration(s)}
              {s.endReason && ` · ended: ${s.endReason}`}
              {s.endedBy && ` by ${who(s.endedBy)}`}
              {" · match "}
              <Link href={`/match/${s.matchId}`} style={{ color: "var(--gold-light,#f0c040)" }}>
                {s.matchId.slice(0, 8)}
              </Link>
              {" · "}{new Date(s.createdAt).toLocaleString()}
              {videoRecordExpired(s) && (
                <strong style={{ color: "#ffb347" }}> · past retention</strong>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
