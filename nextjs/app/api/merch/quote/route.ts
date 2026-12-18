import { NextResponse } from "next/server";
import { priceMerchBasket, shippingFor, FREE_SHIPPING_THRESHOLD_MINOR } from "@/lib/merch/fulfilment";
import { getPodProvider, type PodAddress } from "@/lib/pod/provider";

export const runtime = "nodejs";

/**
 * Quote a basket: server-priced line items plus live shipping options
 * from the print provider for the destination country.
 *
 * Quoting before checkout matters for print-on-demand because shipping
 * is a real, variable cost — showing a single flat rate and absorbing
 * the difference is how a merch line quietly loses money.
 */
export async function POST(req: Request) {
  let body: {
    lines?: Array<{ sku: string; qty: number }>;
    country?: string;
    state?: string;
    postal?: string;
    city?: string;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const priced = priceMerchBasket((body.lines ?? []).slice(0, 20));
  if (priced.lines.length === 0) {
    return NextResponse.json(
      {
        error: priced.errors[0] ?? priced.unsellable[0] ?? "Your basket is empty.",
        unsellable: priced.unsellable,
      },
      { status: 400 },
    );
  }

  const recipient: PodAddress = {
    name: "quote",
    line1: "quote",
    city: body.city ?? "",
    postal: body.postal ?? "",
    state: body.state,
    country: (body.country ?? "US").toUpperCase().slice(0, 2),
  };

  const provider = getPodProvider();
  const quotes = await provider
    .shippingQuotes({
      recipient,
      lines: priced.lines.map((l) => ({
        sku: l.sku, providerVariantId: l.providerVariantId, qty: l.qty, name: l.name,
      })),
    })
    .catch(() => []);

  const options = (quotes.length > 0
    ? quotes
    : [{ id: "standard", name: "Standard", rateMinor: 699, currency: "USD" as const }]
  ).map((q) => ({
    ...q,
    chargedMinor: shippingFor(priced.subtotalMinor, q.rateMinor),
  }));

  return NextResponse.json({
    lines: priced.lines,
    subtotalMinor: priced.subtotalMinor,
    freeShippingThresholdMinor: FREE_SHIPPING_THRESHOLD_MINOR,
    freeShipping: priced.subtotalMinor >= FREE_SHIPPING_THRESHOLD_MINOR,
    shippingOptions: options,
    liveRates: quotes.length > 0 && provider.live,
    unsellable: priced.unsellable,
  });
}
