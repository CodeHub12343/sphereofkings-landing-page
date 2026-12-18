import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FChip } from "@/components/feature/primitives";
import { MMosaic, MCount, MTitle } from "@/components/feature/mobile";
import IpNotice from "../../IpNotice";
import InterestButton from "../../InterestButton";
import { getPublicBrand } from "@/lib/db/collections/brand-licensing";
import {
  conceptFormat, category, CONCEPT_STATUS, INTEREST_DISCLAIMER,
} from "@/lib/licensing/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getPublicBrand(slug).catch(() => null);
  if (!brand) return { title: "Brand showcase · Sphere of Kings Licensing Studio" };
  return {
    alternates: { canonical: `/licensing/brands/${brand.slug}` },
    title: `${brand.name} — concept showcase · Sphere of Kings`,
    description:
      `Spherical game board concepts drawn for ${brand.name}. Concept designs ` +
      "for licensing discussion, not products offered for sale.",
  };
}

export default async function BrandShowcase(
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  // An unreachable database must not look like a missing brand: a 404
  // here would tell a rights holder their showcase had been taken down.
  let brand;
  try {
    brand = await getPublicBrand(slug);
  } catch {
    return (
      <FeaturePage title="Briefly unavailable" centered narrow>
        <FBanner $tone="warn">
          <strong>We could not load this showcase.</strong> Please try again in a
          moment — nothing has been removed.
        </FBanner>
      </FeaturePage>
    );
  }
  if (!brand) notFound();

  const cat = category(brand.categoryId);
  const totalVotes = brand.concepts.reduce((n, c) => n + c.votes, 0);
  const leader = Math.max(1, ...brand.concepts.map((c) => c.votes));

  return (
    <FeaturePage
      eyebrow="Licensing Studio · Concept showcase"
      title={brand.name}
      subtitle={<>{brand.blurb}</>}
      centered
    >
      {/*
        The notice is first, not last. A visitor must know these are
        unauthorised concept studies before they read them as products.
      */}
      <IpNotice />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 20px" }}>
        {cat && <FChip $tone="muted">{cat.name}</FChip>}
        <FChip $tone="info">
          {brand.concepts.length} {brand.concepts.length === 1 ? "concept" : "concepts"}
        </FChip>
        <FChip $tone="gold">{totalVotes} {totalVotes === 1 ? "vote" : "votes"}</FChip>
      </div>

      {brand.concepts.length === 0 ? (
        <FBanner $tone="info">
          <strong>The concepts for this showcase are still being drawn.</strong>{" "}
          Come back shortly, or see the ten formats they are built from on the{" "}
          <Link href="/licensing/gallery" style={{ color: "var(--gold-light,#f0c040)" }}>
            concept gallery
          </Link>.
        </FBanner>
      ) : (
        <>
          <MCount>Vote for the ones you want made</MCount>
          <MMosaic $lead={false}>
            {brand.concepts.map((c) => {
              const fmt = conceptFormat(c.formatId);
              const status = CONCEPT_STATUS[c.status];
              return (
                <article key={c.formatId} style={{
                  background: "var(--bg3,#111009)",
                  border: "1px solid var(--border,#2a2218)",
                  borderRadius: 14, padding: "14px 15px 16px",
                  display: "flex", flexDirection: "column", gap: 8,
                }}>
                  <h3 style={{
                    margin: 0, fontFamily: '"Cinzel", Georgia, serif',
                    fontSize: "0.95rem", color: "var(--text,#f5f0e8)",
                  }}>{fmt?.name ?? c.formatId}</h3>

                  {/* Every concept carries its status, publicly and always. */}
                  <FChip $tone={status.licensed ? "success" : "muted"}>
                    {status.label}
                  </FChip>
                  <p style={{
                    margin: 0, color: "#8a7c66", fontSize: "0.76rem", lineHeight: 1.5,
                  }}>{status.meaning}</p>

                  {fmt && (
                    <p style={{
                      margin: 0, color: "var(--text-muted,#a89880)",
                      fontSize: "0.84rem", lineHeight: 1.5, flex: 1,
                    }}>{fmt.blurb}</p>
                  )}

                  <div aria-hidden="true" style={{
                    height: 5, borderRadius: 3, background: "#1c1710", overflow: "hidden",
                  }}>
                    <div style={{
                      height: "100%", borderRadius: 3,
                      width: `${Math.round((c.votes / leader) * 100)}%`,
                      background: "linear-gradient(90deg,#c9a227,#f0c040)",
                    }} />
                  </div>
                  <p style={{ margin: 0, color: "#8a7c66", fontSize: "0.76rem" }}>
                    {c.votes} {c.votes === 1 ? "vote" : "votes"}
                  </p>

                  <InterestButton
                    kind="brand-concept"
                    id={`${brand.id}:${c.formatId}`}
                    label={fmt?.name ?? "this concept"}
                    compact
                  />
                </article>
              );
            })}
          </MMosaic>

          <p style={{
            color: "#8a7c66", fontSize: "0.82rem", lineHeight: 1.6,
            maxWidth: "52ch", margin: "18px auto 0",
          }}>{INTEREST_DISCLAIMER}</p>
        </>
      )}

      <section style={{ marginTop: 40 }}>
        <MTitle>If this is your brand</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.96rem" }}>
          These concepts are our own design studies and carry no endorsement from{" "}
          {brand.name}. If you represent {brand.name} and would like them changed or
          taken down, or would like to talk about licensing,{" "}
          <Link href="/licensing/apply" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            contact us
          </Link>{" "}
          and we will act on it.
        </p>
        <p style={{ marginTop: 14 }}>
          <Link href="/licensing/brands" style={{ color: "var(--gold-light,#f0c040)" }}>
            ← All brand showcases
          </Link>
        </p>
      </section>
    </FeaturePage>
  );
}
