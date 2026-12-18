import type { Metadata } from "next";
import Link from "next/link";
import { listVerifications } from "@/lib/db/collections/trust";
import { findPlayerById } from "@/lib/db/collections/players";
import { hasPersona } from "@/lib/verification/persona";
import AdminTrustShell, { cardStyle, listStyle, metaStyle } from "./AdminShell";
import { VerificationDecision } from "./AdminTrustControls";

export const metadata: Metadata = { title: "Verifications · Admin · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function AdminVerificationsPage() {
  const [review, recent] = await Promise.all([
    listVerifications("needs-review", 50),
    listVerifications(undefined, 60),
  ]);

  const names = new Map<string, string>();
  for (const v of [...review, ...recent]) {
    if (names.has(v.playerId)) continue;
    const p = await findPlayerById(v.playerId).catch(() => null);
    names.set(v.playerId, p?.username ?? v.playerId);
  }

  return (
    <AdminTrustShell
      title="Identity verifications"
      active="verifications"
      intro={
        hasPersona() ? (
          <>
            Live provider. Decisions arrive by webhook; anything the provider cannot decide on its
            own lands in the review list below. Document images stay with the provider — only the
            derived facts are stored here.
          </>
        ) : (
          <>
            <strong style={{ color: "#ffb347" }}>Provider not configured.</strong> Verification runs
            in simulation mode on this environment: set <code>PERSONA_API_KEY</code>,{" "}
            <code>PERSONA_TEMPLATE_ID</code> and <code>PERSONA_WEBHOOK_SECRET</code> to go live.
          </>
        )
      }
    >
      <section style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>
          Waiting on a human ({review.length})
        </h2>
        {review.length === 0 ? (
          <p style={{ color: "var(--text-muted,#a89880)" }}>Nothing held for review.</p>
        ) : (
          <ul style={listStyle}>
            {review.map((v) => (
              <li key={v.id} style={cardStyle}>
                <div>
                  <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)" }}>
                    <Link href={`/u/${names.get(v.playerId)}`} style={{ color: "var(--gold-light,#f0c040)" }}>
                      @{names.get(v.playerId)}
                    </Link>
                  </div>
                  {v.reason && (
                    <div style={{ fontSize: 13, color: "#ffb347", marginTop: 4 }}>{v.reason}</div>
                  )}
                  <div style={metaStyle}>
                    {v.provider} · inquiry <code>{v.inquiryId ?? "—"}</code>
                    {v.derived?.countryCode ? ` · ${v.derived.countryCode}` : ""}
                    {v.derived?.ageOver18 === false ? " · ID indicates under 18" : ""}
                    {" · started "}{new Date(v.createdAt).toLocaleString()}
                  </div>
                </div>
                <VerificationDecision verificationId={v.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>Recent activity</h2>
        <ul style={listStyle}>
          {recent.map((v) => (
            <li key={v.id} style={{ ...cardStyle, padding: "10px 12px" }}>
              <div style={{ fontSize: 13, color: "var(--text,#f5f0e8)" }}>
                <strong style={{ color: statusColor(v.status) }}>{v.status}</strong>
                {" · @"}{names.get(v.playerId)}
                <div style={metaStyle}>
                  {new Date(v.updatedAt).toLocaleString()}
                  {v.expiresAt ? ` · valid to ${new Date(v.expiresAt).toLocaleDateString()}` : ""}
                  {v.reason ? ` · ${v.reason}` : ""}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </AdminTrustShell>
  );
}

function statusColor(s: string): string {
  if (s === "approved") return "#8fd18f";
  if (s === "declined") return "#ff6b7a";
  if (s === "needs-review") return "#ffb347";
  return "var(--text-muted,#a89880)";
}
