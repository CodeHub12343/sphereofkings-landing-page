/* The judging criteria are a published promise.
 *
 *   npm run test:rules
 *
 * Entrants read these weights on /contests/invent before they decide
 * to enter, and the official rules repeat them. If the weights stop
 * summing to 100, or a criterion is renamed on one surface and not the
 * other, entries would be judged against something other than what was
 * advertised. One definition, checked here, prevents that.
 */
import assert from "node:assert/strict";
import { JUDGING_CRITERIA, TOTAL_WEIGHT } from "./criteria.ts";

let checks = 0;
const ok = (l) => { checks += 1; console.log(`  ok  ${l}`); };

assert.equal(TOTAL_WEIGHT, 100, "the weights must sum to 100");
ok("the six weights sum to 100");

assert.equal(JUDGING_CRITERIA.length, 6);
ok("there are exactly six criteria");

const published = [
  ["originality", "Originality and creativity", 25],
  ["printability", "3D-printing feasibility", 25],
  ["gameplay", "Gameplay and entertainment", 20],
  ["commercial", "Commercial potential", 15],
  ["sphericalFit", "Spherical design integration", 10],
  ["assembly", "Ease of assembly", 5],
];
for (const [key, label, weight] of published) {
  const c = JUDGING_CRITERIA.find((x) => x.key === key);
  assert.ok(c, `criterion ${key} is missing`);
  assert.equal(c.label, label, `${key} is labelled differently from the published rules`);
  assert.equal(c.weight, weight, `${key} is weighted differently from the published rules`);
}
ok("every criterion matches the label and weight published to entrants");

assert.equal(new Set(JUDGING_CRITERIA.map((c) => c.key)).size, 6);
ok("no criterion key is duplicated");

assert.ok(JUDGING_CRITERIA.every((c) => c.question.trim().length > 10));
ok("every criterion says what a judge is actually deciding");

console.log(`\ncontest criteria: ${checks} checks passed`);
