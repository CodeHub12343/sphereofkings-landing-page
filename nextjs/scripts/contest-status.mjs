/**
 * Open or close the two contests.
 *
 * Until the admin surface lands (Phase 3), this is how an operator moves
 * a contest between draft → open → closed. It only changes status; it
 * never touches entries, votes or submissions.
 *
 *   node scripts/contest-status.mjs                 # show current status
 *   node scripts/contest-status.mjs open            # open both
 *   node scripts/contest-status.mjs closed          # close both
 *   node scripts/contest-status.mjs open peoples-choice-2027
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";
import path from "path";

// .env.local is not loaded outside Next, so read it directly.
function env(key) {
  if (process.env[key]) return process.env[key];
  for (const f of [".env.local", ".env"]) {
    try {
      const txt = readFileSync(path.join(process.cwd(), f), "utf8");
      const m = new RegExp(`^${key}=(.*)$`, "m").exec(txt);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  return undefined;
}

const URI = env("MONGODB_URI");
const DB = env("MONGODB_DB") || "sphereofkings";
if (!URI) {
  console.error("MONGODB_URI is not set. Run this from the nextjs/ directory.");
  process.exit(1);
}

const VALID = ["draft", "open", "closed", "sealed", "selected"];
const [, , status, onlyId] = process.argv;

const client = new MongoClient(URI);
await client.connect();
const db = client.db(DB);
const col = db.collection("contests");

if (!status) {
  const rows = await col.find({}, { projection: { _id: 0 } }).toArray();
  if (rows.length === 0) {
    console.log("No contest rows yet. Open /contests in the app once to create them.");
  }
  for (const r of rows) {
    console.log(`${r.id.padEnd(26)} ${String(r.status).padEnd(9)} ` +
      `winners=${r.winnerCount} closes=${r.closesAt ?? "(unset)"}`);
  }
} else {
  if (!VALID.includes(status)) {
    console.error(`Status must be one of: ${VALID.join(", ")}`);
    process.exit(1);
  }
  const filter = onlyId ? { id: onlyId } : {};
  const res = await col.updateMany(filter, {
    $set: { status, updatedAt: new Date().toISOString() },
  });
  console.log(`Set ${res.modifiedCount} contest(s) to "${status}".`);
}

await client.close();
