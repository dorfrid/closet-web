import test from "node:test"; import assert from "node:assert";
globalThis.location = { hostname: "localhost" };
const { sanitizeMatches } = await import("../src/bulk.js");
const { clip } = await import("../src/validate.js");
const slot = c => ({ tee: "top", hoodie: "top", jeans: "bottom", shorts: "bottom", sneakers: "shoes" })[c];
const summary = [{ key: "g0", category: "shorts" }, { key: "g1", category: "tee" }, { key: "g2", category: "sneakers" }];
const closet = [{ id: "s1", category: "shorts" }, { id: "t1", category: "tee" }, { id: "j1", category: "jeans" }];
test("valid matches kept", () => assert.deepEqual(sanitizeMatches([{ group: "g0", item: "s1" }, { group: "g1", item: "t1" }], summary, closet, slot), { 0: "s1", 1: "t1" }));
test("unknown ids, cross-slot, duplicates and junk dropped", () => {
  const m = sanitizeMatches([{ group: "g9", item: "s1" }, { group: "g0", item: "nope" }, { group: "g2", item: "j1" }, { group: "g0", item: "s1" }, { group: "g1", item: "s1" }, null, "x"], summary, closet, slot);
  assert.deepEqual(m, { 0: "s1" });
});
test("not an array", () => assert.deepEqual(sanitizeMatches({ group: "g0" }, summary, closet, slot), {}));
test("clip at word boundary", () => {
  const t = "Royal blue swim-style shorts with an elastic waistband and a drawstring tied in a bow. Lightweight smooth fabric, relaxed fit, above-knee length, center seam line on the front of the leg, small white logo near the bottom hem of the leg. Probably swim shorts.";
  const c = clip(t, 240);
  assert.ok(c.length <= 240 && c.endsWith("…") && !/ Pro…$/.test(c) && t.startsWith(c.slice(0, -1)), c);
  assert.equal(clip("short", 240), "short");
});
const { sanitizeGroups } = await import("../src/bulk.js");
test("G8: prototype keys from Claude never throw and never become members", () => {
  for (const bad of ["__proto__", "constructor", "toString", "prototype", "hasOwnProperty"]) {
    assert.deepEqual(sanitizeMatches([{ group: bad, item: "s1" }, { group: "g0", item: bad }], summary, closet, slot), {});
    assert.deepEqual(sanitizeGroups([[bad], [bad, "p0g0"]], [{ key: "p0g0" }]), [["p0g0"]]);
  }
});
