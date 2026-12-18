import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FChip } from "@/components/feature/primitives";
import { MMosaic, MCount, MTitle } from "@/components/feature/mobile";
import IpNotice from "../IpNotice";
import {
  listPublicBrands, type PublicBrand,
} from "@/lib/db/collections/brand-licensing";
import { CATEGORIES, category } from "@/lib/licensing/studio";

export const metadata: Metadata = {
  alternates: { canonical: "/licensing/brands" },
  title: "Brand showcases · Sphere of Kings Licensing Studio",
  description:
    "Brand concept showcases published by Sphere of Kings. Concept designs for " +
    "licensing discussion, not products offered for sale.",
};
export const dynamic = "force-dynamic";

const PER_PAGE = 24;

export default async function BrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; c?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const q = (sp.q ?? "").slice(0, 80);
  const categoryId = CATEGORIES.some((c) => c.id === sp.c) ? sp.c : undefined;

  let brands: PublicBrand[] = [];
  let total = 0;
  let unavailable = false;
  try {
    const res = await listPublicBrands({
      skip: (page - 1) * PER_PAGE, limit: PER_PAGE, q, categoryId,
    });
    brands = res.brands;
    total = res.total;
  } catch {
    unavailable = true;
  }

  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const qs = (n: number) => {
    const p = new URLSearchParams();
    if (n > 1) p.set("page", String(n));
    if (q) p.set("q", q);
    if (categoryId) p.set("c", categoryId);
    const s = p.toString();
    return s ? `/licensing/brands?${s}` : "/licensing/brands";
  };

  return (
    <FeaturePage
      eyebrow="Licensing Studio · Brand showcases"
      title="Brand concept showcases"
      subtitle={
        <>Concepts we have drawn for a named rights holder, published here so
        people can say which they would most like to see made.</>
      }
      centered
    >
      <IpNotice />

      {unavailable ? (
        <FBanner $tone="warn">
          <strong>The directory is briefly unavailable.</strong> Please try again
          in a moment.
        </FBanner>
      ) : total === 0 ? (
        <FBanner $tone="info">
          <strong>No brand showcases are published yet.</strong> Concepts are
          drawn and cleared before they appear here. In the meantime you can see
          the ten formats every showcase is built from on the{" "}
          <Link href="/licensing/gallery" style={{ color: "var(--gold-light,#f0c040)" }}>
            concept gallery
          </Link>
          , and say which you would like to see.
        </FBanner>
      ) : (
        <>
          <form method="get" action="/licensing/brands"
                style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 18px" }}>
            <input
              name="q" defaultValue={q} placeholder="Search by name"
              aria-label="Search brand showcases"
              style={{
                flex: "1 1 190px", padding: "10px 12px", background: "#0b0a07",
                border: "1px solid #2a2218", borderRadius: 8, color: "#f5f0e8",
                fontSize: 14, fontFamily: "inherit",
              }}
            />
            <select
              name="c" defaultValue={categoryId ?? ""} aria-label="Filter by category"
              style={{
                padding: "10px 12px", background: "#0b0a07", border: "1px solid #2a2218",
                borderRadius: 8, color: "#f5f0e8", fontSize: 14, fontFamily: "inherit",
              }}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button type="submit" style={{
              padding: "10px 18px", borderRadius: 8, border: "none", cursor: "pointer",
              background: "var(--gold,#c9a227)", color: "#15110a", fontWeight: 700,
              fontSize: 13,
            }}>Search</button>
          </form>

          <MCount>
            {total} {total === 1 ? "showcase" : "showcases"}
            {q || categoryId ? " matching" : ""} · page {page} of {pages}
          </MCount>

          <MMosaic $lead={false}>
            {brands.map((b) => (
              <Tile key={b.id} brand={b} />
            ))}
          </MMosaic>

          {pages > 1 && (
            <nav aria-label="Pages" style={{
              display: "flex", gap: 10, justifyContent: "center", marginTop: 24,
              flexWrap: "wrap",
            }}>
              {page > 1 && <PageLink href={qs(page - 1)}>← Previous</PageLink>}
              <span style={{ color: "#8a7c66", fontSize: 13, alignSelf: "center" }}>
                {page} / {pages}
              </span>
              {page < pages && <PageLink href={qs(page + 1)}>Next →</PageLink>}
            </nav>
          )}
        </>
      )}

      <section style={{ marginTop: 40 }}>
        <MTitle>Represent a brand?</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.96rem" }}>
          If your organisation is shown here and you would like the concepts
          changed or taken down, or you would like to discuss licensing,{" "}
          <Link href="/licensing/apply" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            get in touch
          </Link>{" "}
          and we will act on it.
        </p>
      </section>
    </FeaturePage>
  );
}

function Tile({ brand }: { brand: PublicBrand }) {
  const cat = category(brand.categoryId);
  return (
    <article style={{
      background: "var(--bg3,#111009)", border: "1px solid var(--border,#2a2218)",
      borderRadius: 14, padding: "14px 15px 16px", display: "flex",
      flexDirection: "column", gap: 7,
    }}>
      <h3 style={{
        margin: 0, fontFamily: '"Cinzel", Georgia, serif', fontSize: "0.98rem",
        color: "var(--text,#f5f0e8)", overflowWrap: "anywhere",
      }}>{brand.name}</h3>
      {cat && <FChip $tone="muted">{cat.name}</FChip>}
      <p style={{
        margin: 0, color: "var(--text-muted,#a89880)", fontSize: "0.85rem",
        lineHeight: 1.5, flex: 1,
      }}>{brand.blurb}</p>
      <p style={{ margin: 0, color: "#8a7c66", fontSize: "0.76rem" }}>
        {brand.concepts.length} {brand.concepts.length === 1 ? "concept" : "concepts"}
        {" · "}
        {brand.concepts.reduce((n, c) => n + c.votes, 0)} votes
      </p>
      <Link href={`/licensing/brands/${brand.slug}`} style={{
        color: "var(--gold-light,#f0c040)", fontSize: "0.8rem", fontWeight: 600,
        textDecoration: "none", marginTop: 2,
      }}>See the concepts →</Link>
    </article>
  );
}

function PageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} style={{
      padding: "9px 16px", borderRadius: 999, border: "1px solid var(--border,#2a2218)",
      color: "var(--text,#f5f0e8)", fontSize: 13, textDecoration: "none",
    }}>{children}</Link>
  );
}
