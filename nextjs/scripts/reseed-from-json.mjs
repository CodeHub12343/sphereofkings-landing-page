#!/usr/bin/env node
// Drop + re-insert the product catalog from .data/products.json.
// Fallback for reseed-products.mjs when tsx isn't available to load lib/products.ts.
//
//   node scripts/reseed-from-json.mjs   (run from inside nextjs/)
//
// Safe to re-run. Reads MONGODB_URI from .env.local.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { MongoClient } from "mongodb";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, "..", ".env.local");
const dataPath = resolve(__dirname, "..", ".data", "products.json");

function loadEnv(p) {
  try {
    const txt = readFileSync(p, "utf8");
    for (const raw of txt.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const k = line.slice(0, eq).trim();
      let v = line.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  } catch {
    // Env file optional.
  }
}
loadEnv(envPath);

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI not set — add it to .env.local or export it before running.");
  process.exit(1);
}
const dbName = process.env.MONGODB_DB ?? "sphereofkings";

const PRODUCTS = JSON.parse(readFileSync(dataPath, "utf8"));

const client = new MongoClient(uri);
await client.connect();
try {
  const db = client.db(dbName);
  const col = db.collection("products");
  const before = await col.estimatedDocumentCount();
  await col.deleteMany({});
  await col.createIndex({ slug: 1 }, { unique: true });
  await col.createIndex({ sortOrder: 1 });
  if (PRODUCTS.length > 0) await col.insertMany(PRODUCTS);
  const after = await col.countDocuments();
  console.log(`reseed: removed ${before}, inserted ${PRODUCTS.length}, final ${after}`);
  const marble = await col.countDocuments({ slug: "sok-marble-conquest" });
  console.log(`sok-marble-conquest remaining: ${marble}`);
} finally {
  await client.close();
}
