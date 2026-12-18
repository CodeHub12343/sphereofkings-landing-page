import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";

/* =================================================================== *
 * Persona (withpersona.com) identity-verification adapter.
 *
 * Mirrors the mock-vs-real posture of lib/stripe/adapter.ts: with no
 * credentials the module runs a LOCAL mock flow so the whole product
 * — gates, badges, admin review, webhooks — is exercisable end to end
 * on a laptop, and nothing in the UI lies about having verified anyone.
 *
 * Required env for the real flow:
 *   PERSONA_API_KEY          server-side API key (persona_production_...)
 *   PERSONA_TEMPLATE_ID      itmpl_...  the inquiry template to run
 *   PERSONA_WEBHOOK_SECRET   wbhsec_... for signature verification
 * Optional:
 *   PERSONA_ENVIRONMENT_ID   env_...    pins sandbox vs production
 *   PERSONA_API_VERSION      defaults to 2023-01-05
 *
 * We deliberately request and retain only derived attributes
 * (over-18, country, name match). Document images and numbers stay
 * with Persona; we never copy them into Mongo.
 * =================================================================== */

const API_BASE = "https://api.withpersona.com/api/v1";

export function hasPersona(): boolean {
  return !!process.env.PERSONA_API_KEY && !!process.env.PERSONA_TEMPLATE_ID;
}

export function personaTemplateId(): string {
  return process.env.PERSONA_TEMPLATE_ID ?? "itmpl_mock";
}

function headers(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env.PERSONA_API_KEY}`,
    "Content-Type": "application/json",
    "Persona-Version": process.env.PERSONA_API_VERSION ?? "2023-01-05",
  };
}

export interface StartedInquiry {
  inquiryId: string;
  /** Where to send the player's browser to complete verification. */
  hostedUrl: string;
  mock: boolean;
}

/**
 * Create an inquiry for this player and mint a one-time hosted link.
 *
 * `referenceId` is our player id, which Persona echoes back on every
 * webhook — that is how we re-attach an inquiry to an account without
 * trusting anything the browser sends us.
 */
export async function createInquiry(opts: {
  playerId: string;
  /** Our verification row id; travels in inquiry metadata. */
  verificationId: string;
  /** Returned to after the hosted flow finishes. */
  redirectUrl: string;
}): Promise<StartedInquiry> {
  if (!hasPersona()) {
    const inquiryId = `inq_mock_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    return {
      inquiryId,
      // The local mock flow — a page that lets you choose the outcome.
      hostedUrl: `/me/verify/simulate?vid=${encodeURIComponent(opts.verificationId)}`,
      mock: true,
    };
  }

  const body = {
    data: {
      attributes: {
        "inquiry-template-id": personaTemplateId(),
        "reference-id": opts.playerId,
        fields: { "verification-id": opts.verificationId },
        ...(process.env.PERSONA_ENVIRONMENT_ID
          ? { "environment-id": process.env.PERSONA_ENVIRONMENT_ID }
          : {}),
      },
    },
  };

  const created = await fetch(`${API_BASE}/inquiries`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!created.ok) {
    throw new Error(
      `Persona inquiry create failed (${created.status}): ${await created.text().catch(() => "")}`.slice(0, 400),
    );
  }
  const createdJson = (await created.json()) as { data?: { id?: string } };
  const inquiryId = createdJson.data?.id;
  if (!inquiryId) throw new Error("Persona inquiry create returned no id");

  // One-time link: expires on first use, so a leaked URL is inert.
  const link = await fetch(`${API_BASE}/inquiries/${inquiryId}/generate-one-time-link`, {
    method: "POST",
    headers: headers(),
    cache: "no-store",
  });
  if (!link.ok) {
    throw new Error(`Persona one-time-link failed (${link.status})`);
  }
  const linkJson = (await link.json()) as { meta?: { "one-time-link"?: string } };
  const oneTime = linkJson.meta?.["one-time-link"];
  if (!oneTime) throw new Error("Persona returned no one-time link");

  const url = new URL(oneTime);
  url.searchParams.set("redirect-uri", opts.redirectUrl);
  return { inquiryId, hostedUrl: url.toString(), mock: false };
}

/** Pull an inquiry's current state — used by the reconcile endpoint. */
export async function fetchInquiry(inquiryId: string): Promise<PersonaInquiry | null> {
  if (!hasPersona()) return null;
  const r = await fetch(`${API_BASE}/inquiries/${inquiryId}`, {
    headers: headers(),
    cache: "no-store",
  });
  if (!r.ok) return null;
  const json = (await r.json()) as { data?: PersonaInquiryResource };
  return json.data ? normalizeInquiry(json.data) : null;
}

/* ---------------------------- Webhook ------------------------------ */

/**
 * Persona signs webhooks with `Persona-Signature: t=<ts>,v1=<hex>`,
 * where the signed payload is `${t}.${rawBody}`. Multiple v1 values can
 * appear during secret rotation; any match is accepted.
 *
 * Tolerance defends against replay: a signature older than 5 minutes is
 * rejected even if the HMAC is valid.
 */
export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  toleranceSeconds = 300,
): { ok: true } | { ok: false; reason: string } {
  const secret = process.env.PERSONA_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: "PERSONA_WEBHOOK_SECRET not configured" };
  if (!header) return { ok: false, reason: "missing Persona-Signature header" };

  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2);
  const sigs = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || sigs.length === 0) return { ok: false, reason: "malformed signature header" };

  const ts = Number(t);
  if (!Number.isFinite(ts)) return { ok: false, reason: "malformed timestamp" };
  if (Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) {
    return { ok: false, reason: "signature timestamp outside tolerance" };
  }

  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  for (const sig of sigs) {
    const given = Buffer.from(sig, "utf8");
    if (given.length === expectedBuf.length && timingSafeEqual(given, expectedBuf)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: "no matching signature" };
}

/* --------------------------- Normalisation -------------------------- */

export interface PersonaInquiry {
  inquiryId: string;
  /** Persona status: created | pending | completed | approved | declined | expired | failed | needs_review */
  rawStatus: string;
  referenceId?: string;
  verificationId?: string;
  derived: {
    ageOver18?: boolean;
    ageOver21?: boolean;
    countryCode?: string;
    nameMatchesAccount?: boolean;
  };
  declineReason?: string;
}

interface PersonaInquiryResource {
  id?: string;
  attributes?: Record<string, unknown>;
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Field values arrive as { type, value } objects on `attributes.fields`. */
function fieldValue(fields: unknown, key: string): unknown {
  if (!fields || typeof fields !== "object") return undefined;
  const f = (fields as Record<string, unknown>)[key];
  if (f && typeof f === "object" && "value" in (f as Record<string, unknown>)) {
    return (f as { value: unknown }).value;
  }
  return f;
}

export function normalizeInquiry(data: PersonaInquiryResource): PersonaInquiry {
  const attrs = data.attributes ?? {};
  const fields = attrs.fields;
  const birthdate = asString(fieldValue(fields, "birthdate"));
  const now = Date.now();
  const ageYears = birthdate
    ? (now - Date.parse(birthdate)) / (365.2425 * 86400_000)
    : undefined;

  return {
    inquiryId: data.id ?? "",
    rawStatus: asString(attrs.status) ?? "created",
    referenceId: asString(attrs["reference-id"]),
    verificationId: asString(fieldValue(fields, "verification-id")),
    derived: {
      ageOver18: ageYears === undefined ? undefined : ageYears >= 18,
      ageOver21: ageYears === undefined ? undefined : ageYears >= 21,
      countryCode:
        asString(fieldValue(fields, "address-country-code")) ??
        asString(fieldValue(fields, "identification-number-country-code")),
      nameMatchesAccount: undefined,
    },
    declineReason: asString(attrs["decline-reason"]),
  };
}

/** Map Persona's status vocabulary onto ours. */
export function mapStatus(rawStatus: string):
  | "created" | "pending" | "processing" | "approved" | "declined" | "expired" | "needs-review" {
  switch (rawStatus) {
    case "approved":
      return "approved";
    case "completed":
      // `completed` means the player finished; a template with manual
      // review flips to approved/declined later. Treat it as processing
      // so no gate opens before the final verdict lands.
      return "processing";
    case "needs_review":
      return "needs-review";
    case "declined":
    case "failed":
      return "declined";
    case "expired":
      return "expired";
    case "pending":
      return "pending";
    default:
      return "created";
  }
}

/** How long an approved verification stays valid before re-check. */
export const VERIFICATION_TTL_DAYS = 365 * 2;
