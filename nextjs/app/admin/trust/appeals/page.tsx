import type { Metadata } from "next";
import Link from "next/link";
import { findSanction, listAppeals, SANCTION_LABELS } from "@/lib/db/collections/trust";
import { findPlayerById } from "@/lib/db/collections/players";
import AdminTrustShell, { cardStyle, listStyle, metaStyle } from "../AdminShell";
import { AppealDecision } from "../AdminTrustControls";

export const metadata: Metadata = { title: "Appeals · Admin · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function AdminAppealsPage() {
  const [open, decided] = await Promise.all([
    listAppeals("open"),
    listAppeals().then((a) => a.filter((x) => x.status !== "open").slice(0, 30)),
  ]);

  const enrich = async (playerId: string, sanctionId: string) => {
    const [p, s] = await Promise.all([
      findPlayerById(playerId).catch(() => null),
      findSanction(sanctionId).catch(() => null),
    ]);
    return {
      username: p?.username ?? playerId,
      kind: s ? SANCTION_LABELS[s.kind] : "unknown restriction",
      reason: s?.reason ?? "",
      lifted: !!s?.liftedAt,
    };
  };

  const openRows = await Promise.all(
    open.map(async (a) => ({ a, extra: await enrich(a.playerId, a.sanctionId) })),
  );
  const decidedRows = await Promise.all(
    decided.map(async (a) => ({ a, extra: await enrich(a.playerId, a.sanctionId) })),
  );

  return (
    <AdminTrustShell
      title="Appeals"
      active="appeals"
      intro={
        <>
          Overturning an appeal lifts the underlying sanction in the same step and emails the player.
          Upholding it leaves the restriction in place and still sends a reply — every appeal gets an
          answer.
        </>
      }
    >
      <section style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>
          Waiting for a reply ({openRows.length})
        </h2>
        {openRows.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>No open appeals.</p>
        ) : (
          <ul style={listStyle}>
            {openRows.map(({ a, extra }) => (
              <li key={a.id} style={cardStyle}>
                <div style={{ flex: 1, minWidth: 300 }}>
                  <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)" }}>
                    <strong>{extra.kind}</strong>{" · "}
                    <Link href={`/u/${extra.username}`} style={{ color: "var(--gold-light,#f0c040)" }}>
                      @{extra.username}
                    </Link>
                    {extra.lifted && <span style={{ color: "#8fd18f", fontSize: 12 }}> · already lifted</span>}
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--text-muted,#a89880)", marginTop: 4 }}>
                    Original reason: {extra.reason}
                  </div>
                  <blockquote style={{
                    margin: "10px 0 0", padding: "10px 12px", borderLeft: "2px solid var(--gold,#c9a227)",
                    background: "var(--bg3,#111009)", fontSize: 13, lineHeight: 1.6,
                    color: "var(--text,#f5f0e8)", whiteSpace: "pre-wrap",
                  }}>{a.body}</blockquote>
                  <div style={metaStyle}>Filed {new Date(a.createdAt).toLocaleString()}</div>
                </div>
                <AppealDecision appealId={a.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Answered</h2>
        {decidedRows.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>Nothing yet.</p>
        ) : (
          <ul style={listStyle}>
            {decidedRows.map(({ a, extra }) => (
              <li key={a.id} style={{ ...cardStyle, padding: "10px 12px" }}>
                <div style={{ fontSize: 13, color: "var(--text,#f5f0e8)" }}>
                  <strong style={{ color: a.status === "overturned" ? "#8fd18f" : "#ff6b7a" }}>
                    {a.status}
                  </strong>
                  {" · "}{extra.kind}{" · @"}{extra.username}
                  <div style={metaStyle}>
                    {a.decidedAt && new Date(a.decidedAt).toLocaleString()}
                    {a.decisionNote ? ` — ${a.decisionNote}` : ""}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminTrustShell>
  );
}
