// Trust boundary. Everything that enters storage from outside this device — a Drive sync, an imported file,
// or Claude's labels — passes through here first. Records keep only known fields, with checked types and
// capped lengths; anything malformed is dropped (and counted) instead of stored. Pure; no DOM, no storage.

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TS = /^\d{4}-\d{2}-\d{2}T[0-9:.+\-Z]{5,30}$/;

// Cut long text at a word boundary and mark it, instead of mid-word.
export const clip = (v, max) => { const t = str(v, 4000); if (t.length <= max) return t; const c = t.slice(0, max - 1); const i = c.lastIndexOf(" "); return (i > max * 0.6 ? c.slice(0, i) : c).replace(/[\s,.;:-]+$/, "") + "…"; };
export const isId = v => typeof v === "string" && ID.test(v);
const isCat = (v, cfg) => typeof v === "string" && Object.hasOwn(cfg.categories, v);
const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
// Timestamps more than a day in the future are refused: in "newest wins" merging they would never be overwritten.
const ts = v => (typeof v === "string" && TS.test(v) && Date.parse(v) <= Date.now() + 864e5 ? v : null);
const num = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const oneOf = (v, list, dflt = null) => (list.includes(v) ? v : dflt);

export function item(r, cfg) {
  if (!r || !isId(r.id) || !isCat(r.category, cfg)) return null;
  return {
    id: r.id, category: r.category, name: str(r.name, 60), brand: str(r.brand, 40), model: str(r.model, 40),
    description: clip(r.description, 240), photoId: isId(r.photoId) ? r.photoId : null,
    status: oneOf(r.status, ["clean", "laundry"], "clean"), source: str(r.source, 24) || null,
    createdAt: ts(r.createdAt), updatedAt: ts(r.updatedAt), deletedAt: ts(r.deletedAt),
  };
}

export function wear(r) {
  if (!r || !isId(r.id) || typeof r.date !== "string" || !DATE.test(r.date) || !Array.isArray(r.itemIds)) return null;
  return {
    id: r.id, date: r.date, itemIds: r.itemIds.filter(isId).slice(0, 20),
    outerClosed: typeof r.outerClosed === "boolean" ? r.outerClosed : null, source: str(r.source, 24) || null,
    createdAt: ts(r.createdAt), updatedAt: ts(r.updatedAt), deletedAt: ts(r.deletedAt),
  };
}

// Ratings: keep the known numeric/text fields; a nested weather snapshot is reduced to plain numbers.
export function rating(r) {
  if (!r || !isId(r.id) || !ts(r.ts)) return null;
  const out = { id: r.id, ts: r.ts, tz: str(r.tz, 40) };
  for (const [k, v] of Object.entries(r)) {
    if (k in out) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string") out[k] = str(v, 200);
    else if (typeof v === "boolean" || v === null) out[k] = v;
    else if (Array.isArray(v)) out[k] = v.filter(isId).slice(0, 20);
    else if (typeof v === "object") out[k] = flat(v);
  }
  return out;
}

export function event(r) {
  if (!r || !isId(r.id) || !ts(r.ts) || !/^[a-z0-9_]{1,40}$/.test(r.name || "")) return null;
  const props = flat(r.props || {});
  if (JSON.stringify(props).length > 2000) return null;
  return { id: r.id, name: r.name, ts: r.ts, tz: str(r.tz, 40), props, platform: str(r.platform, 12), appVersion: str(r.appVersion, 12), schemaVersion: num(r.schemaVersion, 0, 99) };
}

// One level of plain values (analytics props, weather snapshots).
function flat(o) {
  const out = {};
  if (!o || typeof o !== "object") return out;
  for (const [k, v] of Object.entries(o).slice(0, 40)) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string") out[k] = str(v, 120);
    else if (typeof v === "boolean" || v === null) out[k] = v;
  }
  return out;
}

export function settings(s) {
  if (!s || typeof s !== "object") return null;
  const out = {};
  if (TIME.test(s.leave || "")) out.leave = s.leave;
  if (TIME.test(s.back || "")) out.back = s.back;
  if (num(s.lat, -90, 90) !== null && num(s.lon, -180, 180) !== null) { out.lat = s.lat; out.lon = s.lon; }
  if (typeof s.city === "string") out.city = str(s.city, 60);
  if (s.locSource) out.locSource = oneOf(s.locSource, ["default", "gps", "manual"], "default");
  if (Array.isArray(s.workDays)) out.workDays = [...new Set(s.workDays.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))];
  if (typeof s.longPantsAtWork === "boolean") out.longPantsAtWork = s.longPantsAtWork;
  if (typeof s.lastPlace === "string") out.lastPlace = str(s.lastPlace, 40);
  if (num(s.lastMinutes, 0, 1440) !== null) out.lastMinutes = s.lastMinutes;
  if (ts(s.offsetResetAt)) out.offsetResetAt = s.offsetResetAt;
  if (ts(s.updatedAt)) out.updatedAt = s.updatedAt;
  return out;
}

// Photos: only images, capped size. Returns the blob or null.
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export function imageBlob(b) {
  return b instanceof Blob && /^image\/(jpeg|png|webp)$/.test(b.type) && b.size > 0 && b.size <= MAX_PHOTO_BYTES ? b : null;
}

// Claude's labels for one garment.
export function garment(g, cfg) {
  if (!g || !isCat(g.category, cfg)) return null;
  return {
    category: g.category, color: str(g.color, 30), description: clip(g.description, 240), brand: str(g.brand, 40),
    visibility: oneOf(g.visibility, ["full", "partial", "hidden"], "partial"), outermost: g.outermost === true,
  };
}

// Run a whole store through its cleaner; returns { ok: [...], dropped: n }.
export function cleanAll(list, fn) {
  const ok = [];
  let dropped = 0;
  for (const r of Array.isArray(list) ? list : []) { const c = fn(r); if (c) ok.push(c); else dropped++; }
  return { ok, dropped };
}
