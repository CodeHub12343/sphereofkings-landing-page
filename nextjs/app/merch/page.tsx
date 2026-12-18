import type { Metadata } from "next";
import Link from "next/link";
import {
  CATEGORY_LABELS, CATEGORY_ORDER, formatMerchPrice, productIsSellable, storefrontMerch,
} from "@/lib/merch/catalog";
import { hasPodProvider } from "@/lib/pod/provider";
import { FREE_SHIPPING_THRESHOLD_MINOR } from "@/lib/merch/fulfilment";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FChip, FGrid, FSectionTitle } from "@/components/feature/primitives";

export const metadata: Metadata = {
  title: "Merch · Sphere of Kings",
  description:
    "Sphere of Kings apparel, prints and accessories — printed to order in the region they ship to, so nothing sits in a warehouse.",
};

export default function MerchPage() {
  const products = storefrontMerch();
  const grouped = CATEGORY_ORDER
    .map((c) => ({ category: c, rows: products.filter((p) => p.category === c) }))
    .filter((g) => g.rows.length > 0);

  return (
    <FeaturePage
      eyebrow="Merch"
      title="Wear the kingdom"
      subtitle={`Printed to order, shipped from the region nearest you. Free shipping over ${formatMerchPrice(FREE_SHIPPING_THRESHOLD_MINOR)}.`}
    >
      {!hasPodProvider() && (
        <FBanner $tone="info">
          The print partner is not connected on this environment yet, so the catalogue is browsable
          but items cannot be ordered. Connect a provider key and map each variant to go live —
          see <code>docs/print-on-demand.md</code>.
        </FBanner>
      )}

      {grouped.map((group) => (
        <section key={group.category} style={{ marginBottom: 36 }}>
          <FSectionTitle>{CATEGORY_LABELS[group.category]}</FSectionTitle>
          <FGrid $min="260px">
            {group.rows.map((p) => {
              const sellable = productIsSellable(p);
              const from = Math.min(...p.variants.map((v) => v.priceMinor));
              return (
                <FCard key={p.slug}>
                  <div style={{
                    aspectRatio: "4 / 3", borderRadius: 8, overflow: "hidden",
                    background: "var(--bg3,#111009)", marginBottom: 12,
                    display: "grid", placeItems: "center",
                  }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.image}
                      alt={p.alt}
                      loading="lazy"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <h2 style={{ margin: 0, fontFamily: "'Cinzel',serif", fontSize: 17,
                                 color: "var(--text,#f5f0e8)" }}>
                      {p.name}
                    </h2>
                    {!sellable && <FChip $tone="muted">Soon</FChip>}
                  </div>
                  <p style={{ margin: "6px 0 10px", fontSize: 13, lineHeight: 1.6,
                              color: "var(--text-muted)" }}>
                    {p.blurb}
                  </p>
                  <div style={{ display: "flex", justifyContent: "space-between",
                                alignItems: "baseline", gap: 10 }}>
                    <span style={{ fontFamily: "'Cinzel',serif", fontSize: 19,
                                   color: "var(--gold-light,#f0c040)" }}>
                      {p.variants.length > 1 ? `from ${formatMerchPrice(from)}` : formatMerchPrice(from)}
                    </span>
                    <Link href={`/merch/${p.slug}`}
                          style={{ fontSize: 13, color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
                      {sellable ? "Choose options →" : "See details →"}
                    </Link>
                  </div>
                </FCard>
              );
            })}
          </FGrid>
        </section>
      ))}

      <p style={{ marginTop: 10, fontSize: 12, lineHeight: 1.75, color: "var(--text-muted)",
                  maxWidth: "76ch" }}>
        Every item is made after you order it. That means no overproduction and no landfill of unsold
        stock, and it also means a few days in production before anything ships. Sizes and colours
        are the print partner&rsquo;s own blanks; the size note on each product page is the honest
        version, not the manufacturer&rsquo;s. If something arrives wrong or damaged, email us and we
        will reprint it — you will not be asked to send it back.
      </p>
    </FeaturePage>
  );
}
