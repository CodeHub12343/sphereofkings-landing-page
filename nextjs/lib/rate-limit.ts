import "server-only";
import { getDb } from "@/lib/db/mongo";

/* =================================================================== *
 * Rate limiting for the public write endpoints.
 *
 * WHY IT IS IN THE DATABASE
 *
 * An in-memory counter is useless here: the app runs serverless, so
 * each instance would keep its own tally and a caller spread across
 * instances would be limited by nothing. A small collection with a TTL
 * index is shared by every instance and cleans itself up.
 *
 * WHAT IT KEYS ON
 *
 * Both the visitor cookie hash AND the IP hash, as separate buckets.
 * The cookie alone is trivially cleared; the IP alone punishes everyone
 * behind one office NAT. Either bucket filling is enough to refuse, so
 * clearing cookies does not reset the limit, and the per-IP ceiling is
 * set high enough that a shared connection is not locked out by one
 * person's normal use.
 *
 * WHAT IT DOES NOT DO
 *
 * It is not a bot defence and does not pretend to be one. It stops a
 * script filling the contest with entries from one machine; it does not
 * stop a distributed effort, which needs a CAPTCHA or a WAF — neither
 * of which has been agreed. The duplicate-prevention that protects vote
 * integrity is the unique index in `contests.ts`, not this.
 * =================================================================== */

const COLL = "rateLimitHits";

/** How long a hit is remembered. The TTL index removes it after this. */
const WINDOW_SECONDS = 60 * 60;   // one hour

export interface RateLimitRule {
  /** Which endpoint, so one does not consume another's allowance. */
  action: string;
  /** Most requests from one visitor cookie in the window. */
  perVisitor: number;
  /** Most from one IP in the window. Higher: offices share addresses. */
  perIp: number;
}

/**
 * The limits, in one place so they can be read at a glance.
 *
 * Deliberately generous. A real person entering a contest, voting and
 * looking around will not come close; a script will.
 */
export const LIMITS: Record<string, RateLimitRule> = {
  "contest-register": { action: "contest-register", perVisitor: 10, perIp: 60 },
  "contest-vote":     { action: "contest-vote",     perVisitor: 10, perIp: 60 },
  "contest-entry":    { action: "contest-entry",    perVisitor: 5,  perIp: 30 },
  "contest-upload":   { action: "contest-upload",   perVisitor: 20, perIp: 100 },
  "licensing-interest": { action: "licensing-interest", perVisitor: 40, perIp: 200 },
  "licensing-inquiry":  { action: "licensing-inquiry",  perVisitor: 5,  perIp: 25 },
  "partner-apply":    { action: "partner-apply",    perVisitor: 5,  perIp: 25 },
  "partner-video":    { action: "partner-video",    perVisitor: 20, perIp: 60 },
};

interface Hit {
  action: string;
  key: string;        // "v:<visitorHash>" or "i:<ipHash>"
  at: Date;
}

let indexReady: Promise<void> | null = null;

export async function ensureRateLimitIndexes(): Promise<void> {
  if (!indexReady) {
    indexReady = (async () => {
      const db = await getDb();
      await Promise.all([
        // Mongo removes a hit once it is older than the window. No cron,
        // no cleanup job, no unbounded growth.
        db.collection<Hit>(COLL)
          .createIndex({ at: 1 }, { expireAfterSeconds: WINDOW_SECONDS }),
        db.collection<Hit>(COLL).createIndex({ action: 1, key: 1, at: -1 }),
      ]);
    })().catch(() => {
      indexReady = null;    // let a later call try again
    });
  }
  return indexReady;
}

export interface RateLimitResult {
  ok: boolean;
  /** Seconds the caller should wait. Only meaningful when !ok. */
  retryAfter: number;
  /** Which bucket filled. For logging, never for the caller. */
  which?: "visitor" | "ip";
}

/**
 * Count this request and say whether it may proceed.
 *
 * Fails OPEN: if the database is unreachable the request is allowed.
 * A limiter that locks everyone out when Mongo hiccups is worse than
 * the abuse it prevents, and vote integrity does not depend on this —
 * it depends on the unique indexes.
 */
export async function rateLimit(
  action: string,
  fp: { visitorHash: string; ipHash?: string | null },
): Promise<RateLimitResult> {
  const rule = LIMITS[action];
  if (!rule) return { ok: true, retryAfter: 0 };

  try {
    await ensureRateLimitIndexes();
    const db = await getDb();
    const coll = db.collection<Hit>(COLL);
    const since = new Date(Date.now() - WINDOW_SECONDS * 1000);

    const keys: { key: string; max: number; which: "visitor" | "ip" }[] = [
      { key: `v:${fp.visitorHash}`, max: rule.perVisitor, which: "visitor" },
    ];
    if (fp.ipHash) {
      keys.push({ key: `i:${fp.ipHash}`, max: rule.perIp, which: "ip" });
    }

    for (const k of keys) {
      const n = await coll.countDocuments(
        { action, key: k.key, at: { $gte: since } },
        { limit: k.max + 1 },
      );
      if (n >= k.max) {
        return { ok: false, retryAfter: WINDOW_SECONDS, which: k.which };
      }
    }

    const now = new Date();
    await coll.insertMany(keys.map((k) => ({ action, key: k.key, at: now })));
    return { ok: true, retryAfter: 0 };
  } catch {
    return { ok: true, retryAfter: 0 };
  }
}

/** The message a refused caller sees. Says nothing about the mechanism. */
export const RATE_LIMITED_MESSAGE =
  "That is more requests than we can take from one place right now. " +
  "Please wait a little and try again.";
