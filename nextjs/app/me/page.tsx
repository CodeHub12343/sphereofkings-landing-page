import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { currentPlayer } from "@/lib/auth/player-session";
import { listRankings } from "@/lib/db/collections/players";
import { ACHIEVEMENTS } from "@/lib/achievements";
import MeForm from "./MeForm";
import { isIdentityVerified } from "@/lib/trust/policy";
import { loadTrustState } from "@/lib/trust/state";
import { currentMembership } from "@/lib/store/entitlements";
import { hasMongo } from "@/lib/db/mongo";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FGrid, FSectionTitle, FChip } from "@/components/feature/primitives";

export const metadata: Metadata = { title: "Your account · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function MePage() {
  const me = await currentPlayer();
  if (!me) redirect("/signin");

  const rankings = await listRankings(me.id);
  const earned = new Set(me.achievements ?? []);

  const trust = await loadTrustState(me);
  const verified = isIdentityVerified(trust);
  const membership = hasMongo() ? await currentMembership(me.id).catch(() => null) : null;
  const liveSanctions = trust.sanctions.filter((x) => x.kind !== "warning");

  return (
    <FeaturePage
      eyebrow="Private settings"
      title={me.displayName}
      subtitle={<>@{me.username} · <Link href={`/u/${me.username}`} style={{color:"var(--gold-light,#f0c040)"}}>View public profile</Link></>}
      action={me.isMinor && <FChip $tone="info">Under 18</FChip>}
    >
      <section style={{ marginBottom: 36 }}>
        <FSectionTitle>Ratings</FSectionTitle>
        {rankings.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            No ranked games yet. <Link href="/play" style={{ color: "var(--gold-light,#f0c040)" }}>Play one</Link> to start a rating.
          </p>
        ) : (
          <FGrid $min="220px">
            {rankings.map((r) => (
              <FCard key={r.game}>
                <div style={{ fontFamily: "'Cinzel',serif", fontSize: 11, color: "var(--text-muted)",
                              textTransform: "uppercase", letterSpacing: ".14em", marginBottom: 6 }}>
                  {r.game.replace("-", " ")}
                </div>
                <div style={{ fontFamily: "'Cinzel',serif", fontSize: 32, color: "var(--gold-light,#f0c040)", fontWeight: 700 }}>
                  {r.rating}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  ±{r.deviation} · {r.wins}W / {r.losses}L / {r.draws}D
                </div>
              </FCard>
            ))}
          </FGrid>
        )}
      </section>

      <section style={{ marginBottom: 36 }}>
        <FSectionTitle>Account standing</FSectionTitle>
        <FGrid $min="240px">
          <FCard>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontFamily: "'Cinzel',serif", fontSize: 15,
                               color: "var(--text,#f5f0e8)" }}>
                Identity
              </strong>
              <FChip $tone={verified ? "success" : "muted"}>
                {verified ? "Verified" : "Not verified"}
              </FChip>
            </div>
            <p style={{ margin: "8px 0 10px", fontSize: 12.5, lineHeight: 1.6,
                        color: "var(--text-muted)" }}>
              {verified
                ? "Video calling, paid tournaments and prize payouts are unlocked on this account."
                : me.isMinor
                  ? "Identity verification is for players 18 and over. Under-18 accounts are protected by parental consent instead."
                  : "Verify once to unlock video calling, paid tournaments and prize payouts."}
            </p>
            {!verified && !me.isMinor && (
              <Link href="/me/verify" style={{ fontSize: 13, color: "var(--gold-light,#f0c040)" }}>
                Verify your identity →
              </Link>
            )}
            {me.isMinor && (
              <Link href="/me/consent" style={{ fontSize: 13, color: "var(--gold-light,#f0c040)" }}>
                Parental consent →
              </Link>
            )}
          </FCard>

          <FCard>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontFamily: "'Cinzel',serif", fontSize: 15,
                               color: "var(--text,#f5f0e8)" }}>
                Plan
              </strong>
              <FChip $tone={membership ? "gold" : "muted"}>
                {membership ? membership.name : "Free"}
              </FChip>
            </div>
            <p style={{ margin: "8px 0 10px", fontSize: 12.5, lineHeight: 1.6,
                        color: "var(--text-muted)" }}>
              {membership
                ? membership.expiresAt
                  ? `Runs until ${new Date(membership.expiresAt).toLocaleDateString("en-US", { dateStyle: "medium" })}. Nothing renews automatically.`
                  : "Active with no end date."
                : "Everything core is free. Memberships add unlimited puzzles, the full challenge ladder and analysis."}
            </p>
            <Link href="/store" style={{ fontSize: 13, color: "var(--gold-light,#f0c040)" }}>
              {membership ? "Change or upgrade →" : "See the store →"}
            </Link>
            {" · "}
            <Link href="/me/library" style={{ fontSize: 13, color: "var(--text-muted)" }}>
              Your library
            </Link>
          </FCard>

          <FCard style={liveSanctions.length > 0 ? { borderColor: "#ff6b7a" } : undefined}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontFamily: "'Cinzel',serif", fontSize: 15,
                               color: "var(--text,#f5f0e8)" }}>
                Standing
              </strong>
              <FChip $tone={liveSanctions.length > 0 ? "danger" : "success"}>
                {liveSanctions.length > 0 ? "Restricted" : "Good"}
              </FChip>
            </div>
            <p style={{ margin: "8px 0 10px", fontSize: 12.5, lineHeight: 1.6,
                        color: "var(--text-muted)" }}>
              {liveSanctions.length > 0
                ? `${liveSanctions.length} restriction${liveSanctions.length === 1 ? "" : "s"} on this account. You have a right of reply to every one of them.`
                : "No restrictions on this account. Blocks you set are private and never shown to the other player."}
            </p>
            <Link href="/me/appeal" style={{ fontSize: 13, color: "var(--gold-light,#f0c040)" }}>
              {liveSanctions.length > 0 ? "Appeal a decision →" : "Moderation decisions →"}
            </Link>
          </FCard>
        </FGrid>
      </section>

      <section style={{ marginBottom: 36 }}>
        <FSectionTitle>Achievements</FSectionTitle>
        <FGrid $min="220px">
          {ACHIEVEMENTS.map((a) => {
            const got = earned.has(a.slug);
            return (
              <FCard key={a.slug} style={{
                opacity: got ? 1 : 0.6,
                borderColor: got ? "var(--gold,#c9a227)" : undefined,
                background: got ? "rgba(201,162,39,.06)" : undefined,
              }}>
                <h3 style={{ color: got ? "var(--gold-light,#f0c040)" : "var(--text)" }}>
                  {got ? "✓ " : ""}{a.name}
                </h3>
                <p>{a.description}</p>
              </FCard>
            );
          })}
        </FGrid>
      </section>

      <section>
        <FSectionTitle>Profile</FSectionTitle>
        <MeForm
          initial={{
            displayName: me.displayName,
            bio: me.bio ?? "",
            publicProfile: me.publicProfile,
            isMinor: me.isMinor,
            region: me.region ?? "global",
          }}
        />
      </section>
    </FeaturePage>
  );
}
