import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/mongo";
import { SANCTION_LABELS, type PlayerSanction } from "@/lib/db/collections/trust";
import { findPlayerById } from "@/lib/db/collections/players";
import AdminTrustShell, { cardStyle, listStyle, metaStyle } from "../AdminShell";
import { IssueSanctionForm, LiftSanction } from "../AdminTrustControls";

export const metadata: Metadata = { title: "Sanctions · Admin · Sphere of Kings" };
export const dynamic = "force-dynamic";

async function recentSanctions(limit = 120): Promise<PlayerSanction[]> {
  const db = await getDb();
  return db.collection<PlayerSanction>("playerSanctions")
    .find({}, { projection: { _id: 0 } })
    .sort({ issuedAt: -1 }).limit(limit).toArray();
}

export default async function AdminSanctionsPage() {
  const all = await recentSanctions();
  const now = Date.now();
  const isLive = (s: PlayerSanction) =>
    !s.liftedAt && (!s.expiresAt || Date.parse(s.expiresAt) > now);
  const live = all.filter(isLive);
  const past = all.filter((s) => !isLive(s)).slice(0, 40);

  const names = new Map<string, string>();
  for (const s of all) {
    if (names.has(s.playerId)) continue;
    const p = await findPlayerById(s.playerId).catch(() => null);
    names.set(s.playerId, p?.username ?? s.playerId);
  }

  return (
    <AdminTrustShell
      title="Sanctions"
      active="sanctions"
      intro={
        <>
          These rows are the enforcement itself: a suspension or ban here ends the player&rsquo;s
          open session immediately and blocks the next sign-in. Lifting a sanction restores access
          on the player&rsquo;s next request.
        </>
      }
    >
      <section style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Issue a sanction directly</h2>
        <IssueSanctionForm />
      </section>

      <section style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>
          Live restrictions ({live.length})
        </h2>
        {live.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>No account is currently restricted.</p>
        ) : (
          <ul style={listStyle}>
            {live.map((s) => (
              <li key={s.id} style={cardStyle}>
                <div>
                  <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)" }}>
                    <strong style={{ color: "#ff6b7a" }}>{SANCTION_LABELS[s.kind]}</strong>
                    {" · "}
                    <Link href={`/u/${names.get(s.playerId)}`} style={{ color: "var(--gold-light,#f0c040)" }}>
                      @{names.get(s.playerId)}
                    </Link>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text,#f5f0e8)", marginTop: 4 }}>{s.reason}</div>
                  <div style={metaStyle}>
                    {s.strikes} strike{s.strikes === 1 ? "" : "s"} · issued{" "}
                    {new Date(s.issuedAt).toLocaleString()}
                    {s.expiresAt ? ` · ends ${new Date(s.expiresAt).toLocaleString()}` : " · no end date"}
                    {s.reportId ? ` · from report ${s.reportId.slice(0, 8)}` : " · issued directly"}
                  </div>
                </div>
                <LiftSanction sanctionId={s.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Expired or lifted</h2>
        {past.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>Nothing yet.</p>
        ) : (
          <ul style={listStyle}>
            {past.map((s) => (
              <li key={s.id} style={{ ...cardStyle, padding: "10px 12px" }}>
                <div style={{ fontSize: 13, color: "var(--text-muted,#a89880)" }}>
                  {SANCTION_LABELS[s.kind]} · @{names.get(s.playerId)} ·{" "}
                  {s.liftedAt ? `lifted ${new Date(s.liftedAt).toLocaleDateString()}` : "expired"}
                  {s.liftReason ? ` — ${s.liftReason}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminTrustShell>
  );
}
