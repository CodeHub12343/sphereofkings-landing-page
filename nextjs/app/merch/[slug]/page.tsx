import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentPlayer } from "@/lib/auth/player-session";
import { getMerchProduct, productIsSellable, variantIsSellable } from "@/lib/merch/catalog";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import MerchProductClient from "./MerchProductClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
): Promise<Metadata> {
  const { slug } = await params;
  const p = getMerchProduct(slug);
  return {
    title: p ? `${p.name} · Sphere of Kings merch` : "Merch",
    description: p?.blurb,
  };
}

export default async function MerchProductPage(
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const product = getMerchProduct(slug);
  if (!product) notFound();

  const me = await currentPlayer();
  const sellable = productIsSellable(product);

  return (
    <FeaturePage eyebrow="Merch" title={product.name} subtitle={product.blurb}>
      {!sellable && (
        <FBanner $tone="info">
          This design is finished but not yet mapped at the print partner, so it cannot be ordered.
          Nothing here will take your money until it can actually be made.
        </FBanner>
      )}
      <MerchProductClient
        product={{
          slug: product.slug,
          name: product.name,
          description: product.description,
          image: product.image,
          alt: product.alt,
          sizeNote: product.sizeNote ?? null,
          variants: product.variants.map((v) => ({
            sku: v.sku,
            label: v.label,
            size: v.size ?? null,
            color: v.color ?? null,
            colorHex: v.colorHex ?? null,
            priceMinor: v.priceMinor,
            sellable: variantIsSellable(v),
          })),
        }}
        defaultEmail={me?.emailLower ?? null}
      />
    </FeaturePage>
  );
}
