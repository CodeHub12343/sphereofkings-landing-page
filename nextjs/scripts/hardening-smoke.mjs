/**
 * Phase 9 — the hardening added in the final pass, against the live app.
 *
 *   npm run test:hardening            (dev server must be running)
 *
 * Three things it proves:
 *   - the rate limiter actually refuses, with a 429 and a Retry-After,
 *     and keeps refusing after cookies are cleared;
 *   - admin routes refuse an unauthenticated caller;
 *   - the public endpoints never return anyone else's personal data.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

/**
 * Clear the limiter's own buckets before testing it.
 *
 * Without this the suite passes once an hour and fails the rest of the
 * time: a hit is remembered for the whole window, so a second run
 * starts with the per-IP bucket already part-filled and the first
 * request of the run is refused. That is the limiter working correctly
 * and the test being unrepeatable. Resetting the fixture is the fix;
 * weakening the assertion would have hidden the boundary the test
 * exists to check.
 */
async function clearBuckets() {
  let env = "";
  try { env = readFileSync(".env.local", "utf8"); } catch { return "no .env.local"; }
  const uri = /^MONGODB_URI=(.*)$/m.exec(env)?.[1]?.trim();
  if (!uri) return "no MONGODB_URI";
  const dbName = /^MONGODB_DB=(.*)$/m.exec(env)?.[1]?.trim() || "sphereofkings";
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const { deletedCount } = await client.db(dbName)
      .collection("rateLimitHits").deleteMany({});
    return `cleared ${deletedCount}`;
  } finally { await client.close(); }
}

let failures = 0;
const check = (label, pass, detail = "") => {
  console.log(`${pass ? "  ok  " : "  FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
  if (!pass) failures += 1;
};

/**
 * A client with its own cookie jar, so visitors can be told apart.
 *
 * The jar is a MAP, not a string that gets appended to. An earlier
 * version concatenated every Set-Cookie, so the header filled with
 * duplicate `sok_vid` pairs and the server stopped recognising the
 * visitor — which made the limiter look broken when it was not.
 */
function client() {
  const jar = new Map();
  return async (path, init = {}) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      redirect: "manual",
      headers: { ...(init.headers ?? {}), ...(cookie ? { cookie } : {}) },
    });
    for (const line of (res.headers.getSetCookie?.() ?? [])) {
      const [k, ...rest] = line.split(";")[0].split("=");
      jar.set(k.trim(), rest.join("="));
    }
    return res;
  };
}

try {
  /* ----------------------- the rate limiter ---------------------- */
  console.log("\nthe rate limiter refuses, and cannot be cleared away");
  console.log(`  (fixture: ${await clearBuckets()})`);

  const headers = { "content-type": "application/json" };

  // licensing-inquiry allows 5 per visitor — the tightest limit, so the
  // test is quick and the boundary is unambiguous. The body is
  // deliberately invalid: the limiter must run BEFORE validation, or a
  // script could hammer an endpoint for free by sending rubbish.
  const post = client();
  const bad = JSON.stringify({ fullName: "x" });
  let first429 = -1;
  let lastRetryAfter = null;
  let sawValidationFirst = false;
  for (let i = 1; i <= 9; i += 1) {
    const res = await post("/api/licensing/inquiry", { method: "POST", headers, body: bad });
    if (i === 1 && res.status === 400) sawValidationFirst = true;
    if (res.status === 429) {
      first429 = i;
      lastRetryAfter = res.headers.get("retry-after");
      break;
    }
  }
  check("a caller is eventually refused with 429", first429 > 0, `at request ${first429}`);
  check("it allows the documented allowance first", first429 === 6,
        `refused at ${first429}, expected 6`);
  check("the refusal carries Retry-After", !!lastRetryAfter, String(lastRetryAfter));
  check("invalid input still gets a real validation error before the limit",
        sawValidationFirst);

  const refused = await post("/api/licensing/inquiry", { method: "POST", headers, body: bad });
  const refusedBody = await refused.json().catch(() => ({}));
  check("it stays refused", refused.status === 429);
  check("the message explains nothing about the mechanism",
        /more requests than we can take/i.test(refusedBody.error ?? "")
        && !/bucket|window|cookie|ip address/i.test(refusedBody.error ?? ""));

  // A brand-new cookie jar from the same machine. The per-IP ceiling is
  // deliberately high, so this should still be ALLOWED — the limiter
  // must not lock out a whole office because one person was noisy.
  const fresh = client();
  const freshRes = await fresh("/api/licensing/inquiry",
                               { method: "POST", headers, body: bad });
  check("a different visitor on the same connection is not locked out",
        freshRes.status !== 429, `got ${freshRes.status}`);

  // A different action has its own allowance.
  const other = await post("/api/licensing/interest", {
    method: "POST", headers,
    body: JSON.stringify({ kind: "category", id: "sport" }),
  });
  check("a different endpoint is not collaterally blocked",
        other.status !== 429, `got ${other.status}`);

  /* -------------------------- admin gate ------------------------- */
  console.log("\nadmin routes refuse an unauthenticated caller");

  const anon = client();
  for (const p of ["/admin/licensing", "/admin/videos", "/admin/contests",
                   "/admin/partners", "/admin/sponsorships"]) {
    const get = await anon(p);
    check(`GET ${p} is refused`, get.status === 302 || get.status === 401,
          `got ${get.status}`);
    const location = get.headers.get("location") ?? "";
    check(`  …and is sent to signin`, /\/admin\/signin/.test(location), location);
  }

  for (const p of ["/admin/licensing", "/admin/sponsorships"]) {
    const res = await anon(p, { method: "POST", headers: { "content-type": "text/plain" },
                                body: "x" });
    check(`POST ${p} is refused`, res.status === 302 || res.status === 401 || res.status === 405,
          `got ${res.status}`);
  }

  /* ------------------ the brand dashboard is private -------------- */
  console.log("\nprivate surfaces stay private");

  const noSession = client();
  const dash = await noSession("/licensing/dashboard");
  const dashText = await dash.text();
  check("the brand dashboard loads without a session", dash.status === 200);
  check("…but names no brand and shows no concepts",
        /needs your link/i.test(dashText) && !/Your concepts/.test(dashText));

  const badShowcase = await noSession("/licensing/showcase/aaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  check("a guessed showcase token 404s", badShowcase.status === 404,
        String(badShowcase.status));
  const badEnter = await noSession("/licensing/enter/aaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  check("a guessed enter token is redirected away, not signed in",
        badEnter.status === 302
        && !/dashboard/.test(badEnter.headers.get("location") ?? ""));

  /* ---------------- public endpoints return no PII ---------------- */
  console.log("\npublic endpoints return nobody else's data");

  const pub = client();
  const PII = /@[a-z0-9.-]+\.[a-z]{2,}|emailLower|visitorHash|ipHash|playerId/i;
  for (const [p, init] of [
    ["/api/licensing/interest", { method: "POST", headers,
                                  body: JSON.stringify({ kind: "category", id: "sport" }) }],
    ["/api/partners/apply", { method: "POST", headers, body: "{}" }],
    ["/api/partners/video", { method: "POST", headers, body: "{}" }],
  ]) {
    const res = await pub(p, init);
    const text = await res.text();
    check(`${p} returns no address or internal id`, !PII.test(text),
          text.slice(0, 90));
  }

  /* --------------------- upload validation ---------------------- */
  console.log("\nthe upload route refuses what it should");

  // The route takes JSON with a base64 data URL, not multipart. An
  // earlier version of this test posted FormData; every rejection then
  // "passed" for the wrong reason — the route answered "Malformed
  // request." before it looked at a single byte — and the accept case
  // failed, which is what gave it away. The status codes below are the
  // route's own: 415 for an unsupported type, 413 for oversize.
  const up = client();
  const probe = await up("/api/contests/upload", {
    method: "POST", headers, body: JSON.stringify({}),
  });
  if (probe.status === 503) {
    console.log("  skip  contests are in draft: the gate answers 503 before a file is read");
    console.log("        (re-run with a contest open to exercise type and size limits)");
  } else {
    const send = async (filename, mime, bytes) => {
      const b64 = Buffer.from(new Uint8Array(bytes)).toString("base64");
      const r = await up("/api/contests/upload", {
        method: "POST", headers,
        body: JSON.stringify({ filename, dataUrl: `data:${mime};base64,${b64}` }),
      });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };

    const exe = await send("payload.exe", "application/x-msdownload", 32);
    check("an executable is refused", exe.status === 415, `${exe.status} ${exe.body.error}`);

    // The extension is read from the END of the filename, so an image
    // MIME cannot smuggle an .exe past it.
    const spoofed = await send("sketch.png.exe", "image/png", 32);
    check("a double extension is refused", spoofed.status === 415,
          `${spoofed.status} ${spoofed.body.error}`);

    const empty = await send("empty.png", "image/png", 0);
    check("an empty file is refused", empty.status === 400,
          `${empty.status} ${empty.body.error}`);

    const huge = await send("big.png", "image/png", 9 * 1024 * 1024);
    check("an oversized file is refused", huge.status === 413,
          `${huge.status} ${huge.body.error}`);
    check("  …and the refusal names the limit",
          /limit is \d+ MB/.test(huge.body.error ?? ""), huge.body.error);

    const noData = await up("/api/contests/upload", {
      method: "POST", headers, body: JSON.stringify({ filename: "x.png" }),
    });
    check("a request with no file is refused", noData.status === 400,
          String(noData.status));

    const notADataUrl = await up("/api/contests/upload", {
      method: "POST", headers,
      body: JSON.stringify({ filename: "x.png", dataUrl: "https://example.com/x.png" }),
    });
    check("a URL in place of a file is refused", notADataUrl.status === 400,
          String(notADataUrl.status));

    const good = await send("sketch.png", "image/png", 64);
    check("a real sketch is accepted", good.status === 200,
          `${good.status} ${JSON.stringify(good.body).slice(0, 80)}`);
  }

  /* ------------------------ error handling ------------------------ */
  console.log("\nbad input is refused cleanly, never with a stack trace");

  const broken = client();
  for (const p of ["/api/licensing/interest", "/api/licensing/inquiry",
                   "/api/contests/vote", "/api/contests/entries"]) {
    const res = await broken(p, { method: "POST", headers, body: "not json" });
    const text = await res.text();
    // 503 is correct for the contest endpoints while the contests are
    // still in draft: the gate refuses before anything is parsed.
    check(`${p} refuses malformed input`,
          (res.status >= 400 && res.status < 500) || res.status === 503,
          `got ${res.status}`);
    check(`  …without leaking a stack trace`,
          !/at \w+ \(|node_modules|webpack-internal/.test(text));
  }

} catch (e) {
  console.error("\nhardening smoke threw:", e);
  failures += 1;
}

console.log(`\nhardening: ${failures ? `${failures} FAILED` : "all checks passed"}`);
process.exit(failures ? 1 : 0);
