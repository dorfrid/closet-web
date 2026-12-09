import test from "node:test"; import assert from "node:assert";
import * as V from "../src/validate.js";
import fs from "node:fs";
const cfg = JSON.parse(fs.readFileSync(new URL("../shared/config.json", import.meta.url)));
const T = "2026-12-09T20:00:00.000Z";
test("item: hostile id/category dropped, fields capped, unknown keys removed", () => {
  assert.equal(V.item({ id: '"><img src=x onerror=alert(1)>', category: "tee" }, cfg), null);
  assert.equal(V.item({ id: "a1", category: "__proto__" }, cfg), null);
  assert.equal(V.item({ id: "a1", category: "constructor" }, cfg), null);
  const it = V.item({ id: "a1", category: "tee", name: "x".repeat(500), brand: "<b>Nike</b>\u0000", photoId: "../../etc", status: "hacked", evil: 1, updatedAt: T }, cfg);
  assert.equal(it.name.length, 60); assert.equal(it.photoId, null); assert.equal(it.status, "clean"); assert.equal(it.evil, undefined);
  assert.ok(!it.brand.includes("\u0000"));
});
test("wear/event/rating", () => {
  assert.equal(V.wear({ id: "w", date: "2026-13-99x", itemIds: [] }), null);
  assert.deepEqual(V.wear({ id: "w", date: "2026-12-09", itemIds: ["ok", "<x>", 5] }).itemIds, ["ok"]);
  assert.equal(V.event({ id: "e", ts: T, name: "Bad Name!" }), null);
  assert.equal(V.event({ id: "e", ts: T, name: "ok", props: { big: "y".repeat(5000) } }).props.big.length, 120);
  const r = V.rating({ id: "r", ts: T, sensation: -2, weather: { tempC: 13, nested: { a: 1 } }, fn: () => 1, itemIds: ["a", "<b>"] });
  assert.equal(r.sensation, -2); assert.equal(r.weather.tempC, 13); assert.equal(r.weather.nested, undefined); assert.deepEqual(r.itemIds, ["a"]);
});
test("settings: bad types ignored", () => {
  const s = V.settings({ leave: "<script>", back: "19:00", lat: 999, lon: 34, workDays: [1, 9, "x", 1], locSource: "evil", apiKey: "sk-ant" });
  assert.equal(s.leave, undefined); assert.equal(s.back, "19:00"); assert.equal(s.lat, undefined); assert.deepEqual(s.workDays, [1]); assert.equal(s.locSource, "default"); assert.equal(s.apiKey, undefined);
});
test("images and garments", () => {
  assert.equal(V.imageBlob(new Blob(["<svg onload=alert(1)>"], { type: "image/svg+xml" })), null);
  assert.equal(V.imageBlob(new Blob(["x"], { type: "text/html" })), null);
  assert.ok(V.imageBlob(new Blob(["x"], { type: "image/jpeg" })));
  assert.equal(V.garment({ category: "rocket" }, cfg), null);
  assert.equal(V.garment({ category: "tee", color: "red".repeat(50), visibility: "x" }, cfg).visibility, "partial");
});
test("future timestamps refused", () => {
  assert.equal(V.item({ id: "a", category: "tee", updatedAt: "2099-01-01T00:00:00.000Z" }, cfg).updatedAt, null);
  assert.equal(V.settings({ back: "18:00", updatedAt: "2099-01-01T00:00:00.000Z" }).updatedAt, undefined);
});
