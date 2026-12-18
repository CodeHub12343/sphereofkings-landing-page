import type { Metadata } from "next";
import Link from "next/link";
import { listPayouts, listTournaments } from "@/lib/db/collections/tournaments";
import { isPaidEvent, money } from "@/lib/tournaments/legal";
import { flag } from "@/lib/feature-flags";
import TournamentCreateForm from "./TournamentCreateForm";
import AdminControls from "./AdminControls";
import { AWARD_LABELS } from "@/lib/tournaments/awards";
import { GeneratePayouts, PayoutRowControls } from "./PayoutControls";

export const metadata: Metadata = { title: "Tournaments · Admin · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function AdminTournamentsPage() {
  const all = await listTournaments();
  const payouts = await listPayouts().catch(() => []);
  const owed = payouts.filter((p) => p.status === "owed" || p.status === "withheld");
  const settled = payouts.filter((p) => p.status === "paid" || p.status === "forfeited").slice(0, 25);
  // Finished events with a pool but no ledger yet — usually an event
  // that finished before the prize code shipped.
  const needLedger = all.filter(
    (t) => t.status === "finished" && (t.prizePoolMinor ?? 0) > 0 &&
      !payouts.some((p) => p.tournamentId === t.slug),
  );
  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 980, margin: "0 auto" }}>
      <header style={{ marginBottom: 24 }}>
        <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                    textTransform: "uppercase", margin: "0 0 6px" }}>Admin</p>
        <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 24 }}>Tournaments</h1>
      </header>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Create tournament</h2>
        <TournamentCreateForm paidAllowed={flag("paidTournaments")} />
      </section>

      <section>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>All tournaments</h2>
        {all.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>None yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse",
                           background: "var(--bg2,#0d0b08)",
                           border: "1px solid var(--border,#2a2218)", borderRadius: 8 }}>
            <thead>
              <tr style={{ background: "var(--bg3,#111009)",
                            color: "var(--text-muted,#a89880)", fontSize: 12,
                            textAlign: "left" }}>
                <th style={th}>Name</th><th style={th}>Game</th><th style={th}>Status</th>
                <th style={th}>Size</th><th style={th}>Starts</th><th style={th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {all.map((t) => (
                <tr key={t.slug} style={{ borderTop: "1px solid var(--border,#2a2218)" }}>
                  <td style={td}>
                    <Link href={`/tournaments/${t.slug}`} style={{ color: "var(--text,#f5f0e8)" }}>
                      {t.name}
                    </Link>
                  </td>
                  <td style={td}>
                    {t.game.replace("-", " ")}
                    {isPaidEvent(t) && (
                      <span style={{ display: "block", fontSize: 11.5, color: "var(--gold,#c9a227)" }}>
                        {money(t.entryFeeMinor ?? 0)} entry
                        {(t.prizePoolMinor ?? 0) > 0 ? ` · ${money(t.prizePoolMinor ?? 0)} pool` : ""}
                      </span>
                    )}
                  </td>
                  <td style={td}><strong style={{ color: "var(--gold-light,#f0c040)" }}>{t.status}</strong></td>
                  <td style={td}>{t.size}</td>
                  <td style={td}>{new Date(t.startsAt).toLocaleString()}</td>
                  <td style={td}><AdminControls slug={t.slug} status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section style={{ marginTop: 40 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>
          Prizes to pay ({owed.length})
        </h2>
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: 12.5, maxWidth: "80ch" }}>
          Nothing here is paid automatically. A prize marked <strong>withheld</strong> has a reason
          attached — usually missing verification or tax documentation — and must not be released
          until it is cleared.
        </p>

        {needLedger.length > 0 && (
          <div style={{ margin: "12px 0" }}>
            {needLedger.map((t) => (
              <div key={t.slug} style={{
                padding: 12, marginBottom: 8, borderRadius: 8,
                background: "var(--bg2,#0d0b08)", border: "1px solid #ffb34744",
                display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
              }}>
                <div style={{ fontSize: 13, color: "var(--text,#f5f0e8)" }}>
                  <strong>{t.name}</strong> finished{" "}
                  {(t.prizePoolMinor ?? 0) > 0
                    ? `with a ${money(t.prizePoolMinor ?? 0)} pool`
                    : "with non-cash prizes (ADR-0003)"}
                  {" "}and has no prize ledger yet.
                </div>
                <GeneratePayouts slug={t.slug} />
              </div>
            ))}
          </div>
        )}

        {owed.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13 }}>No prizes outstanding.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex",
                       flexDirection: "column", gap: 10 }}>
            {owed.map((p) => (
              <li key={p.id} style={{
                padding: 14, background: "var(--bg2,#0d0b08)",
                border: "1px solid var(--border,#2a2218)",
                borderLeft: `3px solid ${p.status === "withheld" ? "#ffb347" : "#8fd18f"}`,
                borderRadius: 8, display: "flex", justifyContent: "space-between",
                gap: 16, flexWrap: "wrap",
              }}>
                <div style={{ minWidth: 260, flex: 1 }}>
                  <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)" }}>
                    <strong style={{ color: "var(--gold-light,#f0c040)" }}>
                      {/* A non-cash award row has no amount; showing
                          $0.00 would read as "this prize is worth
                          nothing". Show what was actually won. */}
                      {p.amountMinor > 0
                        ? money(p.amountMinor)
                        : (p.awards ?? []).map((a) => AWARD_LABELS[a.kind]).join(" + ") || "Non-cash prize"}
                    </strong>
                    {" · "}
                    <Link href={`/u/${p.username}`} style={{ color: "var(--gold-light,#f0c040)" }}>
                      @{p.username}
                    </Link>
                    {" · place "}{p.place}
                    {" · "}
                    <Link href={`/tournaments/${p.tournamentId}`} style={{ color: "var(--text-muted,#a89880)" }}>
                      {p.tournamentId}
                    </Link>
                  </div>
                  <div style={{ fontSize: 12, color: p.status === "withheld" ? "#ffb347" : "var(--text-muted,#a89880)", marginTop: 4 }}>
                    {p.status}
                    {p.withheldReason ? ` — ${p.withheldReason}` : ""}
                    {p.taxFormRequired ? " · tax form required" : ""}
                    {p.inKind ? ` · plus ${p.inKind}` : ""}
                  </div>
                </div>
                <PayoutRowControls
                  payoutId={p.id}
                  parentHold={p.status === "withheld" && (p.awards ?? []).some((a) => a.kind === "product")}
                />
              </li>
            ))}
          </ul>
        )}

        {settled.length > 0 && (
          <>
            <h3 style={{ fontSize: 13.5, color: "var(--text-muted,#a89880)", marginTop: 24 }}>
              Settled
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 5 }}>
              {settled.map((p) => (
                <li key={p.id} style={{ fontSize: 12.5, color: "var(--text-muted,#a89880)" }}>
                  {p.amountMinor > 0
                    ? money(p.amountMinor)
                    : (p.awards ?? []).map((a) => AWARD_LABELS[a.kind]).join(" + ") || "non-cash"}
                  {" · @"}{p.username} · {p.tournamentId} ·{" "}
                  <span style={{ color: p.status === "paid" ? "#8fd18f" : "#ff6b7a" }}>{p.status}</span>
                  {p.method ? ` via ${p.method}` : ""}
                  {p.paidAt ? ` on ${new Date(p.paidAt).toLocaleDateString()}` : ""}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}

const th = { padding: "10px 12px", fontWeight: 600 };
const td = { padding: "10px 12px", fontSize: 13, color: "var(--text,#f5f0e8)" };
