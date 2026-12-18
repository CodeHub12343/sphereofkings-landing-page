/* Print-on-demand conformance suite.
 *
 *   npm run test:rules
 *
 * Merch is the only thing on this platform that turns into a physical
 * object at a stranger's address, paid for in advance, made by a third
 * party we cannot inspect. The failure modes are concrete: a garment
 * printed from artwork that does not exist, a tax nobody collected, a
 * sample nobody looked at, a parcel confirmed for print because
 * somebody forgot an environment variable.
 *
 * Unlike the other suites this one touches the filesystem, because
 * "the print file exists" is not a rule you can check by reading a
 * type. It is the single most important check here: everything else
 * fails visibly, and a missing print file fails by posting a blank
 * t-shirt to a customer.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CATEGORY_LABELS, CATEGORY_ORDER, findBySku, formatMerchPrice, getMerchProduct,
  MERCH, productIsSellable, storefrontMerch, variantIsSellable,
} from "./catalog.ts";
import {
  LAUNCH_GATES, liveBlockers, mappingReport, podOrderMode, requiredAssets,
  submitAsDraft, TAX_MINOR, TAX_POSITIONS, taxLineFor, taxPosition, taxWarning,
  HAS_TAX_ENGINE, mapPrintfulStatus,
} from "./readiness.ts";

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public");

let checks = 0;
const gaps = [];
function check(section, name, fn) {
  try {
    fn();
    checks += 1;
  } catch (err) {
    console.error(`\n✗ ${section} — ${name}\n  ${err.message}\n`);
    process.exitCode = 1;
  }
}
function gap(section, name, detail) {
  gaps.push({ section, name, detail });
}

/* ================= the order mode must fail safe =================== *
 *
 * The bug: `POD_DRY_RUN === "1"` meant setting PRINTFUL_API_KEY and
 * forgetting the flag confirmed real orders for print immediately.
 * ===================================================================== */

const READY = {
  PRINTFUL_API_KEY: "k",
  POD_LIVE_ORDERS: "1",
  POD_TAX_POSITION: "provider-remits",
  POD_WEBHOOK_SECRET: "s",
};

check("Phase 8 gate", "no provider key means the local mock, never a real order", () => {
  assert.equal(podOrderMode({}), "mock");
  assert.equal(podOrderMode({ POD_LIVE_ORDERS: "1" }), "mock",
    "the opt-in alone must not reach a printer that was never configured");
});

check("Phase 8 gate", "a live key on its own only produces drafts", () => {
  // This is the whole fix. Forgetting a variable must not print.
  assert.equal(podOrderMode({ PRINTFUL_API_KEY: "k" }), "dry-run");
  assert.ok(submitAsDraft({ PRINTFUL_API_KEY: "k" }));
});

check("Phase 8 gate", "going live needs every gate, not just the opt-in", () => {
  for (const missing of ["POD_LIVE_ORDERS", "POD_TAX_POSITION", "POD_WEBHOOK_SECRET"]) {
    const env = { ...READY };
    delete env[missing];
    assert.equal(podOrderMode(env), "dry-run", `${missing} missing must hold orders as drafts`);
    assert.ok(liveBlockers(env).some((b) => b.includes(missing)),
      `the blocker list must name ${missing} so an operator can fix it`);
  }
  assert.equal(podOrderMode(READY), "live");
  assert.deepEqual(liveBlockers(READY), []);
});

check("Phase 8 gate", "the legacy dry-run flag can still stop printing but never start it", () => {
  assert.equal(podOrderMode({ ...READY, POD_DRY_RUN: "1" }), "dry-run",
    "an operator who set the old flag must stay safe");
  assert.equal(podOrderMode({ PRINTFUL_API_KEY: "k", POD_DRY_RUN: "0" }), "dry-run",
    "turning the old flag OFF must not be a route to live");
});

check("Phase 8 gate", "a typo in the opt-in does not go live", () => {
  for (const v of ["true", "yes", "TRUE", "1 ", "", "0"]) {
    assert.equal(podOrderMode({ ...READY, POD_LIVE_ORDERS: v }), "dry-run",
      `POD_LIVE_ORDERS="${v}" must not be treated as the opt-in`);
  }
});

check("Phase 8 gate", "every blocker is a sentence an operator can act on", () => {
  for (const b of liveBlockers({ PRINTFUL_API_KEY: "k" })) {
    assert.ok(b.length > 30 && /[.!]$/.test(b.trim()), `unhelpful blocker: ${b}`);
  }
});

/* ======================= the tax position ========================= *
 *
 * It was hard-coded to zero with a comment asserting the printer
 * remits. That may be right — but it was an assumption written as a
 * fact, and confirming it was the point of this phase's gate.
 * ===================================================================== */

check("Phase 8 gate", "an unanswered tax position holds real orders", () => {
  assert.equal(taxPosition({}), null);
  const env = { ...READY };
  delete env.POD_TAX_POSITION;
  assert.equal(podOrderMode(env), "dry-run");
  assert.match(taxWarning(env) ?? "", /held as drafts/);
});

check("Phase 8 gate", "only the two recorded positions are accepted", () => {
  assert.deepEqual([...TAX_POSITIONS], ["provider-remits", "we-remit"]);
  assert.equal(taxPosition({ POD_TAX_POSITION: "someone else" }), null,
    "an unrecognised value is not an answer");
  assert.equal(taxPosition({ POD_TAX_POSITION: "provider-remits" }), "provider-remits");
});

check("Phase 8 gate", "'we remit' is flagged loudly, because nothing collects it", () => {
  const env = { ...READY, POD_TAX_POSITION: "we-remit" };
  const w = taxWarning(env);
  assert.ok(w, "a position we cannot honour must not pass silently");
  assert.match(w, /under-collected/);
  assert.equal(HAS_TAX_ENGINE, false, "and the reason must be stated, not implied");
});

check("Phase 8 gate", "'provider remits' needs no warning", () => {
  assert.equal(taxWarning(READY), null);
});

check("Phase 8 gate", "no tax is ever invented at checkout", () => {
  assert.equal(TAX_MINOR, 0, "with no tax engine, any non-zero figure would be a guess");
});

check("Phase 8 gate", "the customer is told who handles tax, matching the record", () => {
  assert.match(taxLineFor(READY), /handled by the printer/);
  assert.match(taxLineFor({ ...READY, POD_TAX_POSITION: "we-remit" }), /included in the price/);
});

/* ================== the artwork actually exists =================== */

/* Artwork is an owner deliverable, not a code one, so "none of it
 * exists yet" is reported as an open item rather than left as a
 * permanently red test — a suite that is always red is a suite nobody
 * reads. But as soon as ONE file lands, the check becomes a real
 * assertion that they all have: a half-delivered set of print files is
 * exactly how one product ships blank. */
function assetCheck(kind, label, why) {
  const needed = requiredAssets(MERCH).filter((a) => a.kind === kind);
  const missing = needed.filter((a) => !existsSync(join(PUBLIC_DIR, a.publicPath)));
  const names = missing.map((a) => `${a.publicPath} (${a.productSlug})`);
  if (needed.length > 0 && missing.length === needed.length) {
    gap("Phase 8 gate", `no ${label} exist yet`,
      `${needed.length} ${label} are referenced by the catalog and none is present. ${why} ` +
      "This becomes a hard assertion the moment the first file lands.");
    return;
  }
  check("Phase 8 gate", `every one of the ${label} the catalog promises exists on disk`, () => {
    assert.deepEqual(names, [], `${why} Missing: ${names.join(", ")}`);
  });
}

assetCheck(
  "print-file", "print files",
  "printFileUrl is sent to the printer as an absolute URL, so a missing file is a 404 at the " +
  "printer — or worse, a blank garment.",
);
assetCheck(
  "photograph", "product photographs",
  "a missing image is a broken picture on a page asking for $28.",
);

check("Phase 8 gate", "the asset list covers every product and does not double-count", () => {
  const assets = requiredAssets(MERCH);
  const photos = assets.filter((a) => a.kind === "photograph");
  assert.equal(photos.length, MERCH.length, "one photograph per product");
  const paths = assets.map((a) => `${a.kind}:${a.publicPath}`);
  assert.equal(new Set(paths).size, paths.length, "an asset must be listed once");
});

/* ===================== variants and mapping ======================= */

check("merch", "the variant count is what the plan says it is", () => {
  // docs/print-on-demand.md and the plan said 41. There are 33. An
  // operator told to "map all 41" goes looking for eight that do not
  // exist, and stops trusting the document.
  const m = mappingReport(MERCH);
  assert.equal(m.total, 33, "if this changes, update docs/print-on-demand.md in the same commit");
  assert.equal(MERCH.length, 6);
});

check("merch", "an unmapped variant cannot be bought", () => {
  for (const p of MERCH) {
    for (const v of p.variants) {
      if (v.providerVariantId.trim().length === 0) {
        assert.ok(!variantIsSellable(v), `${v.sku} must be unsellable while unmapped`);
      }
    }
  }
});

check("merch", "a mapped variant is sellable and a blank id is never a mapping", () => {
  assert.ok(variantIsSellable({ providerVariantId: "12345" }));
  for (const bad of ["", " ", "\t"]) {
    assert.ok(!variantIsSellable({ providerVariantId: bad }), `"${bad}" is not a variant id`);
  }
});

check("merch", "a product with no mapped variant is not sellable", () => {
  assert.ok(!productIsSellable({ variants: [{ providerVariantId: "" }] }));
  assert.ok(productIsSellable({ variants: [{ providerVariantId: "" }, { providerVariantId: "9" }] }),
    "one mapped size is enough to list the product, with the rest shown unavailable");
});

check("merch", "the mapping report adds up", () => {
  const m = mappingReport(MERCH);
  assert.equal(m.mapped + m.unmapped, m.total);
  for (const slug of m.unsellableProducts) {
    assert.ok(getMerchProduct(slug), `${slug} must be a real product`);
  }
});

/* ===================== catalog integrity ========================== */

check("merch", "every SKU is unique and resolvable", () => {
  const skus = MERCH.flatMap((p) => p.variants.map((v) => v.sku));
  assert.equal(new Set(skus).size, skus.length, "duplicate SKU");
  for (const sku of skus) {
    const found = findBySku(sku);
    assert.ok(found, `${sku} must resolve`);
    assert.equal(found.variant.sku, sku);
  }
  assert.equal(findBySku("not-a-sku"), null);
});

check("merch", "every slug is unique and resolvable", () => {
  const slugs = MERCH.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.ok(getMerchProduct(s));
});

check("merch", "no price is zero, negative or a float", () => {
  for (const p of MERCH) {
    for (const v of p.variants) {
      assert.ok(Number.isInteger(v.priceMinor), `${v.sku}: cents must be an integer`);
      assert.ok(v.priceMinor > 0, `${v.sku}: a free physical product is not a product`);
      assert.ok(v.priceMinor < 50_000, `${v.sku}: over $500 for merch is a typo until proven`);
    }
  }
});

check("merch", "a larger size never costs less than a smaller one", () => {
  const order = ["S", "M", "L", "XL", "2XL"];
  for (const p of MERCH) {
    const sized = p.variants.filter((v) => v.size && order.includes(v.size));
    const byColor = new Map();
    for (const v of sized) {
      const key = v.color ?? "";
      if (!byColor.has(key)) byColor.set(key, []);
      byColor.get(key).push(v);
    }
    for (const [color, vs] of byColor) {
      vs.sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size));
      for (let i = 1; i < vs.length; i += 1) {
        assert.ok(vs[i].priceMinor >= vs[i - 1].priceMinor,
          `${p.slug} ${color}: ${vs[i].size} is cheaper than ${vs[i - 1].size}`);
      }
    }
  }
});

check("merch", "the 2XL upcharge is applied once and consistently", () => {
  for (const p of MERCH) {
    const xxl = p.variants.filter((v) => v.size === "2XL");
    const xl = p.variants.filter((v) => v.size === "XL");
    if (xxl.length === 0 || xl.length === 0) continue;
    const deltas = new Set(xxl.map((v) => {
      const peer = xl.find((x) => x.color === v.color);
      return peer ? v.priceMinor - peer.priceMinor : null;
    }));
    assert.equal(deltas.size, 1, `${p.slug}: the 2XL upcharge is not the same for every colour`);
  }
});

check("merch", "every product has copy a customer can decide on", () => {
  for (const p of MERCH) {
    assert.ok(p.name.length > 3, `${p.slug}: name`);
    assert.ok(p.blurb.length > 20, `${p.slug}: blurb`);
    assert.ok(p.description.length > 80, `${p.slug}: description must say what it is made of`);
    assert.ok(p.alt.length > 15, `${p.slug}: alt text must describe the picture, not name it`);
    assert.ok(p.variants.length > 0, `${p.slug}: no variants`);
  }
});

check("merch", "apparel carries a size note and every sized variant has a size", () => {
  for (const p of MERCH) {
    const sized = p.variants.some((v) => v.size && /^(S|M|L|XL|2XL)$/.test(v.size));
    if (sized) {
      assert.ok(p.sizeNote, `${p.slug}: sized apparel needs a size note next to the picker`);
    }
    for (const v of p.variants) {
      assert.ok(v.label.trim().length > 0, `${v.sku}: a variant needs a label`);
      if (v.colorHex) {
        assert.match(v.colorHex, /^#[0-9a-f]{6}$/i, `${v.sku}: colour swatch must be a hex`);
      }
    }
  }
});

check("merch", "every category has a label and a place in the order", () => {
  for (const p of MERCH) {
    assert.ok(CATEGORY_LABELS[p.category], `${p.category} needs a label`);
    assert.ok(CATEGORY_ORDER.includes(p.category), `${p.category} needs a place in the order`);
  }
});

check("merch", "the storefront is ordered and hides drafts", () => {
  const front = storefrontMerch();
  for (let i = 1; i < front.length; i += 1) {
    assert.ok(front[i].sortOrder >= front[i - 1].sortOrder, "storefront must be sorted");
  }
  assert.ok(!front.some((p) => p.draft), "a draft product must not be listed");
});

check("merch", "prices read the way a person would write them", () => {
  assert.equal(formatMerchPrice(2800), "$28");
  assert.equal(formatMerchPrice(3100), "$31");
  assert.equal(formatMerchPrice(1250), "$12.50");
});

/* =================== provider status mapping ====================== */

check("merch", "no provider status is silently treated as shipped", () => {
  // A wrong mapping here emails a customer tracking for a parcel that
  // does not exist, or never tells them about one that does.
  assert.equal(mapPrintfulStatus("draft"), "draft");
  assert.equal(mapPrintfulStatus("pending"), "submitted");
  assert.equal(mapPrintfulStatus("inprocess"), "in-production");
  assert.equal(mapPrintfulStatus("fulfilled"), "shipped");
  assert.equal(mapPrintfulStatus("delivered"), "delivered");
  assert.equal(mapPrintfulStatus("canceled"), "cancelled");
  assert.equal(mapPrintfulStatus("failed"), "failed");
});

check("merch", "an unknown provider status is not optimistic", () => {
  for (const s of ["", "something-new", "weird"]) {
    const mapped = mapPrintfulStatus(s);
    assert.notEqual(mapped, "shipped", `"${s}" must not imply a parcel is on its way`);
    assert.notEqual(mapped, "delivered", `"${s}" must not imply it arrived`);
  }
});

/* ========================== the gate list ========================= */

check("Phase 8 gate", "every launch gate is either checked here or recorded as human", () => {
  for (const g of LAUNCH_GATES) {
    assert.ok(g.id && g.what && g.note, `${g.id}: incomplete gate`);
    assert.ok(g.kind === "repo" || g.kind === "human");
    assert.ok(g.note.length > 40, `${g.id}: say why it matters`);
  }
  const repo = LAUNCH_GATES.filter((g) => g.kind === "repo").map((g) => g.id);
  assert.deepEqual(repo, ["print-files", "photography", "variants-mapped"],
    "the repo-checkable gates are the three this suite asserts");
});

/* ------------------ Approved but not yet implemented -------------- */

gap(
  "Phase 8 gate",
  "two products have no print file at all",
  "seam-cap and sticker-set carry no printFileUrl on the product or on any variant, so an order " +
  "for either would reach the printer with no artwork attached. The cap is embroidered, which " +
  "Printful takes as a separate embroidery file rather than a print file — but the sticker set is " +
  "six die-cut vinyl designs and plainly needs artwork. Either supply the file or give the " +
  "product a variant-level one.",
);

gap(
  "Phase 8 gate",
  "all 33 variants are unmapped, so nothing is sellable",
  "every providerVariantId is empty, which is the safe state and by design — priceMerchBasket " +
  "refuses an unmapped variant and the storefront shows it unavailable. Mapping needs a Printful " +
  "account with the products created in it, which is the owner gate for this phase.",
);

gap(
  "Phase 8 gate",
  "no physical sample has been inspected",
  "recorded by POD_LIVE_ORDERS=1, which is now the only thing that turns a draft order into a " +
  "printed one. Print-on-demand colour and placement differ from the screen, and the first person " +
  "to see a mistake should not be a customer.",
);

gap(
  "Phase 8 gate",
  "the tax position is unanswered",
  "POD_TAX_POSITION is unset, which holds real orders as drafts. The code previously assumed the " +
  "printer was merchant of record and charged the customer zero tax. For Printful specifically " +
  "that assumption is often wrong — it charges the seller and the seller is typically merchant of " +
  "record — so if the answer is \"we-remit\" a tax engine has to be connected before selling, " +
  "and the admin console now says so loudly. This needs an accountant, not a developer.",
);

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against the Phase 8 gate:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`print-on-demand: ${checks} checks passed, ${gaps.length} open`);
}
