/* =================================================================== *
 * Print-on-demand merchandise catalog.
 *
 * Pure data, client-safe. Each variant carries the provider's variant id
 * so an order can be placed with the printer without a second lookup,
 * and a `providerVariantId` of "" marks a variant that is defined here
 * but not yet mapped at the printer — the storefront shows it as
 * unavailable rather than taking money for something that cannot be
 * made.
 *
 * Retail prices are set here, not derived from the printer's cost, so a
 * supplier price change never silently changes what a customer pays.
 * =================================================================== */

export type MerchCategory = "apparel" | "accessory" | "print" | "home";

export interface MerchVariant {
  /** Our SKU — unique across the whole catalog. */
  sku: string;
  /** e.g. "M" / "Black · L" */
  label: string;
  size?: string;
  color?: string;
  colorHex?: string;
  priceMinor: number;
  /** The print provider's variant id. Empty = not yet mapped. */
  providerVariantId: string;
  /** Per-variant override of the print file. */
  printFileUrl?: string;
}

export interface MerchProduct {
  slug: string;
  name: string;
  blurb: string;
  description: string;
  category: MerchCategory;
  image: string;
  alt: string;
  /** The artwork sent to the printer. */
  printFileUrl?: string;
  variants: MerchVariant[];
  /** Size-guide copy shown next to the picker. */
  sizeNote?: string;
  /** Unpublished products stay reachable by URL for a soft launch. */
  draft?: boolean;
  sortOrder: number;
}

const SHIRT_SIZES = ["S", "M", "L", "XL", "2XL"] as const;

function shirtVariants(
  skuBase: string,
  priceMinor: number,
  colors: Array<{ name: string; hex: string }>,
): MerchVariant[] {
  const out: MerchVariant[] = [];
  for (const c of colors) {
    for (const size of SHIRT_SIZES) {
      out.push({
        sku: `${skuBase}-${c.name.toLowerCase().replace(/\s+/g, "")}-${size.toLowerCase()}`,
        label: `${c.name} · ${size}`,
        size,
        color: c.name,
        colorHex: c.hex,
        // 2XL carries the usual upcharge.
        priceMinor: size === "2XL" ? priceMinor + 300 : priceMinor,
        // Mapped per store during setup; see docs/print-on-demand.md.
        providerVariantId: "",
      });
    }
  }
  return out;
}

export const MERCH: MerchProduct[] = [
  {
    slug: "crown-tee",
    name: "Sphere of Kings crown tee",
    blurb: "The crown mark, printed small on the chest. Heavy cotton, no logo on the back.",
    description:
      "A midweight 100% cotton tee with the Sphere of Kings crown printed on the left chest in metallic gold. Pre-shrunk, side-seamed, and cut straight so it keeps its shape after washing. Printed to order, which is why there is no warehouse full of sizes nobody wanted.",
    category: "apparel",
    image: "/images/merch/crown-tee.jpg",
    alt: "Black cotton t-shirt with a small gold crown printed on the chest",
    printFileUrl: "/merch-art/crown-mark.png",
    sizeNote: "Runs true to size. Between sizes? Take the larger one — the cut is straight.",
    variants: shirtVariants("crown-tee", 2800, [
      { name: "Black", hex: "#111111" },
      { name: "Bone", hex: "#efe8dc" },
      { name: "Deep Navy", hex: "#121b2e" },
    ]),
    sortOrder: 10,
  },
  {
    slug: "royal-checkers-hoodie",
    name: "Royal Checkers hoodie",
    blurb: "Board diagram across the back, crown on the chest. Brushed fleece lining.",
    description:
      "A heavyweight hooded sweatshirt with the Royal Checkers sphere diagram printed across the back and the crown on the chest. Brushed fleece inside, ribbed cuffs, metal-free drawcord. Printed to order in the region it ships to, so it does not cross an ocean to reach you.",
    category: "apparel",
    image: "/images/merch/royal-checkers-hoodie.jpg",
    alt: "Navy hoodie with the Royal Checkers sphere diagram printed across the back",
    printFileUrl: "/merch-art/royal-checkers-diagram.png",
    sizeNote: "Generous fit. Size down for a close fit.",
    variants: shirtVariants("rc-hoodie", 5400, [
      { name: "Black", hex: "#111111" },
      { name: "Deep Navy", hex: "#121b2e" },
    ]),
    sortOrder: 20,
  },
  {
    slug: "seam-cap",
    name: "The Seam cap",
    blurb: "Embroidered seam line, structured six-panel, adjustable strap.",
    description:
      "A structured six-panel cap with the sphere's seam line embroidered in gold thread across the front panel. Adjustable metal clasp, cotton twill, mid-profile crown.",
    category: "accessory",
    image: "/images/merch/seam-cap.jpg",
    alt: "Black structured cap with a gold embroidered seam line across the front",
    variants: [
      { sku: "seam-cap-black", label: "Black", color: "Black", colorHex: "#111111", priceMinor: 2600, providerVariantId: "" },
      { sku: "seam-cap-stone", label: "Stone", color: "Stone", colorHex: "#cfc5b4", priceMinor: 2600, providerVariantId: "" },
    ],
    sortOrder: 30,
  },
  {
    slug: "board-poster",
    name: "Royal Checkers board print",
    blurb: "The full sphere board as a museum-grade giclée print, in three sizes.",
    description:
      "The Royal Checkers board rendered as a flat projection and printed on 200gsm matte fine-art paper with pigment inks. Shipped rolled in a rigid tube. The seam is marked, the ranks are numbered, and it doubles as a reference while you learn the game.",
    category: "print",
    image: "/images/merch/board-poster.jpg",
    alt: "Framed art print of the Royal Checkers spherical board as a flat projection",
    printFileUrl: "/merch-art/board-projection.png",
    variants: [
      { sku: "board-poster-a3", label: "A3 · 30×42cm", size: "A3", priceMinor: 2400, providerVariantId: "" },
      { sku: "board-poster-a2", label: "A2 · 42×59cm", size: "A2", priceMinor: 3400, providerVariantId: "" },
      { sku: "board-poster-a1", label: "A1 · 59×84cm", size: "A1", priceMinor: 4800, providerVariantId: "" },
    ],
    sortOrder: 40,
  },
  {
    slug: "kings-mug",
    name: "Imperial Kings mug",
    blurb: "Eleven ounces, dishwasher safe, the throne diagram wrapped around it.",
    description:
      "A ceramic mug with the Imperial Kings throne diagram wrapped around the body and the crown on the base. Dishwasher and microwave safe. The one piece of merchandise that genuinely improves the game, because the game takes a while.",
    category: "home",
    image: "/images/merch/kings-mug.jpg",
    alt: "White ceramic mug printed with the Imperial Kings throne diagram",
    printFileUrl: "/merch-art/imperial-kings-wrap.png",
    variants: [
      { sku: "kings-mug-11", label: "11oz", size: "11oz", priceMinor: 1800, providerVariantId: "" },
      { sku: "kings-mug-15", label: "15oz", size: "15oz", priceMinor: 2100, providerVariantId: "" },
    ],
    sortOrder: 50,
  },
  {
    slug: "sticker-set",
    name: "Crown sticker set",
    blurb: "Six die-cut vinyl stickers. Weatherproof, so the laptop can go outside.",
    description:
      "Six die-cut vinyl stickers: the crown mark, both board diagrams, the seam line, and two piece sets. Weatherproof and UV-resistant, with a matte laminate so they do not glare.",
    category: "accessory",
    image: "/images/merch/sticker-set.jpg",
    alt: "Six die-cut Sphere of Kings vinyl stickers laid out in two rows",
    variants: [
      { sku: "sticker-set-6", label: "Set of six", priceMinor: 1200, providerVariantId: "" },
    ],
    sortOrder: 60,
  },
];

const BY_SLUG = new Map(MERCH.map((p) => [p.slug, p]));
const BY_SKU = new Map(MERCH.flatMap((p) => p.variants.map((v) => [v.sku, { product: p, variant: v }] as const)));

export function getMerchProduct(slug: string): MerchProduct | null {
  return BY_SLUG.get(slug) ?? null;
}

export function findBySku(sku: string): { product: MerchProduct; variant: MerchVariant } | null {
  return BY_SKU.get(sku) ?? null;
}

export function storefrontMerch(): MerchProduct[] {
  return MERCH.filter((p) => !p.draft).sort((a, b) => a.sortOrder - b.sortOrder);
}

/** A variant is sellable only once it is mapped at the print provider. */
export function variantIsSellable(v: MerchVariant): boolean {
  return v.providerVariantId.trim().length > 0;
}

export function productIsSellable(p: MerchProduct): boolean {
  return p.variants.some(variantIsSellable);
}

export function formatMerchPrice(minor: number): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency", currency: "USD",
      minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    }).format(minor / 100);
  } catch {
    return `$${(minor / 100).toFixed(2)}`;
  }
}

export const CATEGORY_LABELS: Record<MerchCategory, string> = {
  apparel: "Apparel",
  accessory: "Accessories",
  print: "Prints",
  home: "Home",
};

export const CATEGORY_ORDER: MerchCategory[] = ["apparel", "accessory", "print", "home"];
