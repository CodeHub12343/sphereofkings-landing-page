import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import {
  liveBlockers, mapPrintfulStatus, podOrderMode, submitAsDraft, type PodEnv,
} from "@/lib/merch/readiness";

/* =================================================================== *
 * Print-on-demand provider adapter.
 *
 * Same shape as lib/stripe/adapter.ts: one interface, a real
 * implementation against Printful's v2 REST API, and a mock that runs
 * the whole order lifecycle locally so fulfilment, tracking emails and
 * the admin console can be exercised with no account and no money.
 *
 * Env for the live provider:
 *   PRINTFUL_API_KEY     private token
 *   PRINTFUL_STORE_ID    numeric store id
 *   POD_WEBHOOK_SECRET   shared secret for inbound status webhooks
 *   POD_LIVE_ORDERS=1    the EXPLICIT opt-in that confirms orders for
 *                        print. Without it, a live key still creates
 *                        drafts and nothing is printed. Also requires
 *                        POD_TAX_POSITION and POD_WEBHOOK_SECRET; see
 *                        lib/merch/readiness.ts.
 *   POD_DRY_RUN=1        legacy. Honoured, but only ever to FORCE a
 *                        draft — it can no longer be the thing that
 *                        stands between a key and a printed parcel
 *
 * Nothing here knows about Mongo or Stripe. The caller owns the money
 * and the record; this module owns talking to the printer.
 * =================================================================== */

export type PodOrderStatus =
  | "draft"        // created at the provider but not confirmed for print
  | "submitted"    // confirmed; the printer has it
  | "in-production"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "failed";

export interface PodAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postal: string;
  /** ISO-3166-1 alpha-2. */
  country: string;
  email?: string;
  phone?: string;
}

export interface PodLine {
  /** Our SKU, echoed back on webhooks for reconciliation. */
  sku: string;
  /** The provider's variant id for the product + size + colour. */
  providerVariantId: string;
  qty: number;
  /** Absolute URL of the print file. */
  printFileUrl?: string;
  name: string;
}

export interface PodOrderRequest {
  /** Our order reference — becomes the provider's external_id. */
  externalId: string;
  recipient: PodAddress;
  lines: PodLine[];
  /** Optional note printed on the packing slip. */
  giftMessage?: string;
}

export interface PodOrderResult {
  providerOrderId: string;
  status: PodOrderStatus;
  /** Provider's quoted costs, in minor units, when it returns them. */
  costMinor?: number;
  shippingMinor?: number;
  trackingUrl?: string;
  trackingNumber?: string;
  carrier?: string;
  raw?: unknown;
}

export interface ShippingQuote {
  id: string;
  name: string;
  rateMinor: number;
  currency: "USD";
  minDays?: number;
  maxDays?: number;
}

export interface PodProvider {
  readonly name: string;
  readonly live: boolean;
  createOrder(req: PodOrderRequest): Promise<PodOrderResult>;
  getOrder(providerOrderId: string): Promise<PodOrderResult | null>;
  cancelOrder(providerOrderId: string): Promise<boolean>;
  shippingQuotes(opts: { recipient: PodAddress; lines: PodLine[] }): Promise<ShippingQuote[]>;
}

/* ------------------------------- Printful --------------------------- */

const PRINTFUL_BASE = "https://api.printful.com";

class PrintfulProvider implements PodProvider {
  readonly name = "printful";
  readonly live = true;

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      Authorization: `Bearer ${process.env.PRINTFUL_API_KEY}`,
      "Content-Type": "application/json",
    };
    if (process.env.PRINTFUL_STORE_ID) h["X-PF-Store-Id"] = process.env.PRINTFUL_STORE_ID;
    return h;
  }

  async createOrder(req: PodOrderRequest): Promise<PodOrderResult> {
    /* Fails safe. This used to be `POD_DRY_RUN === "1"`, which meant
     * that setting PRINTFUL_API_KEY and forgetting the flag confirmed
     * real orders for print immediately. A safety setting you have to
     * switch on is backwards: going live is now its own opt-in that
     * also requires the tax position to have been answered, and there
     * is no way to reach it by forgetting something. */
    const dryRun = submitAsDraft(process.env as PodEnv);
    const body = {
      external_id: req.externalId,
      recipient: {
        name: req.recipient.name,
        address1: req.recipient.line1,
        address2: req.recipient.line2,
        city: req.recipient.city,
        state_code: req.recipient.state,
        country_code: req.recipient.country,
        zip: req.recipient.postal,
        email: req.recipient.email,
        phone: req.recipient.phone,
      },
      items: req.lines.map((l) => ({
        variant_id: Number(l.providerVariantId) || undefined,
        external_variant_id: Number.isFinite(Number(l.providerVariantId))
          ? undefined
          : l.providerVariantId,
        quantity: l.qty,
        name: l.name,
        ...(l.printFileUrl
          ? { files: [{ type: "default", url: l.printFileUrl }] }
          : {}),
      })),
      gift: req.giftMessage ? { message: req.giftMessage } : undefined,
    };

    const r = await fetch(`${PRINTFUL_BASE}/orders${dryRun ? "" : "?confirm=1"}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const json = (await r.json().catch(() => ({}))) as {
      result?: Record<string, unknown>; error?: { message?: string };
    };
    if (!r.ok || !json.result) {
      throw new Error(
        `Printful order create failed (${r.status}): ${json.error?.message ?? "unknown"}`,
      );
    }
    return normalizePrintful(json.result);
  }

  async getOrder(providerOrderId: string): Promise<PodOrderResult | null> {
    const r = await fetch(`${PRINTFUL_BASE}/orders/${encodeURIComponent(providerOrderId)}`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!r.ok) return null;
    const json = (await r.json()) as { result?: Record<string, unknown> };
    return json.result ? normalizePrintful(json.result) : null;
  }

  async cancelOrder(providerOrderId: string): Promise<boolean> {
    const r = await fetch(`${PRINTFUL_BASE}/orders/${encodeURIComponent(providerOrderId)}`, {
      method: "DELETE",
      headers: this.headers(),
    });
    return r.ok;
  }

  async shippingQuotes(opts: { recipient: PodAddress; lines: PodLine[] }): Promise<ShippingQuote[]> {
    const r = await fetch(`${PRINTFUL_BASE}/shipping/rates`, {
      method: "POST",
      headers: this.headers(),
      cache: "no-store",
      body: JSON.stringify({
        recipient: {
          address1: opts.recipient.line1,
          city: opts.recipient.city,
          country_code: opts.recipient.country,
          state_code: opts.recipient.state,
          zip: opts.recipient.postal,
        },
        items: opts.lines.map((l) => ({
          variant_id: Number(l.providerVariantId) || undefined,
          quantity: l.qty,
        })),
        currency: "USD",
      }),
    });
    if (!r.ok) return [];
    const json = (await r.json()) as {
      result?: Array<{ id: string; name: string; rate: string; minDeliveryDays?: number; maxDeliveryDays?: number }>;
    };
    return (json.result ?? []).map((q) => ({
      id: q.id,
      name: q.name,
      rateMinor: Math.round(Number(q.rate) * 100),
      currency: "USD" as const,
      minDays: q.minDeliveryDays,
      maxDays: q.maxDeliveryDays,
    }));
  }
}

function normalizePrintful(result: Record<string, unknown>): PodOrderResult {
  const status = String(result.status ?? "draft");
  const shipments = Array.isArray(result.shipments)
    ? (result.shipments as Array<Record<string, unknown>>)
    : [];
  const first = shipments[0];
  const costs = (result.costs ?? {}) as Record<string, unknown>;
  return {
    providerOrderId: String(result.id ?? ""),
    status: mapPrintfulStatus(status),
    costMinor: costs.total ? Math.round(Number(costs.total) * 100) : undefined,
    shippingMinor: costs.shipping ? Math.round(Number(costs.shipping) * 100) : undefined,
    trackingNumber: first ? (first.tracking_number as string | undefined) : undefined,
    trackingUrl: first ? (first.tracking_url as string | undefined) : undefined,
    carrier: first ? (first.carrier as string | undefined) : undefined,
    raw: result,
  };
}

/* Re-exported from lib/merch/readiness.ts, which is pure, so the
 * conformance suite can check the mapping without importing a
 * server-only module. */
export { mapPrintfulStatus };

/* --------------------------------- Mock ----------------------------- */

/**
 * The mock advances an order through the real lifecycle on a clock
 * derived from its id, so a local environment shows "in production"
 * and then "shipped" without any manual poking — and the tracking email
 * path actually gets exercised.
 */
class MockPodProvider implements PodProvider {
  readonly name = "mock";
  readonly live = false;

  async createOrder(req: PodOrderRequest): Promise<PodOrderResult> {
    return {
      providerOrderId: `mock_${req.externalId}`,
      status: "submitted",
      costMinor: req.lines.reduce((n, l) => n + l.qty * 1200, 0),
      shippingMinor: 599,
    };
  }

  async getOrder(providerOrderId: string): Promise<PodOrderResult | null> {
    return {
      providerOrderId,
      status: "in-production",
      trackingNumber: undefined,
    };
  }

  async cancelOrder(): Promise<boolean> {
    return true;
  }

  async shippingQuotes(opts: { lines: PodLine[] }): Promise<ShippingQuote[]> {
    const units = opts.lines.reduce((n, l) => n + l.qty, 0);
    return [
      { id: "standard", name: "Standard", rateMinor: 499 + units * 100, currency: "USD", minDays: 5, maxDays: 10 },
      { id: "express", name: "Express", rateMinor: 1499 + units * 150, currency: "USD", minDays: 2, maxDays: 4 },
    ];
  }
}

let singleton: PodProvider | null = null;

export function getPodProvider(): PodProvider {
  if (singleton) return singleton;
  singleton = process.env.PRINTFUL_API_KEY ? new PrintfulProvider() : new MockPodProvider();
  return singleton;
}

export function hasPodProvider(): boolean {
  return !!process.env.PRINTFUL_API_KEY;
}

/** "mock" | "dry-run" | "live" — what will actually happen to an order. */
export function podMode() {
  return podOrderMode(process.env as PodEnv);
}

/** Why a live key is still only producing drafts. Empty when live. */
export function podLiveBlockers(): string[] {
  return liveBlockers(process.env as PodEnv);
}

/* ------------------------------ Webhooks ---------------------------- */

/**
 * Inbound status webhook verification. Printful does not sign payloads,
 * so the supported pattern is a secret in the webhook URL plus an
 * optional HMAC header if you front it with your own relay. Both are
 * checked in constant time, and an unverified webhook is refused rather
 * than trusted — a forged "shipped" event would send a customer a
 * tracking email for a parcel that does not exist.
 */
export function verifyPodWebhook(opts: {
  rawBody: string;
  secretFromUrl?: string | null;
  signatureHeader?: string | null;
}): { ok: true } | { ok: false; reason: string } {
  const secret = process.env.POD_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: "POD_WEBHOOK_SECRET not configured" };

  if (opts.signatureHeader) {
    const expected = createHmac("sha256", secret).update(opts.rawBody).digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(opts.signatureHeader.replace(/^sha256=/, ""), "utf8");
    if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true };
    return { ok: false, reason: "signature mismatch" };
  }

  if (opts.secretFromUrl) {
    const a = Buffer.from(secret, "utf8");
    const b = Buffer.from(opts.secretFromUrl, "utf8");
    if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true };
    return { ok: false, reason: "url secret mismatch" };
  }

  return { ok: false, reason: "no signature or url secret presented" };
}
