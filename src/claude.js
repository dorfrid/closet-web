// Cloud labeling adapter. Only face-hidden, metadata-free JPEGs are sent. The model labels and matches garments; it never crops.
// Two transports:
//   proxy  (Cloudflare build): POST /api/label with the Google sign-in token; the Anthropic key lives only on the server.
//   direct (GitHub Pages build): the user's own key from Settings, straight to api.anthropic.com.
const API = "https://api.anthropic.com/v1/messages";
import * as db from "./db.js";
import { request } from "./net.js";
import { googleToken } from "./sync.js";

export const PROXY = !/\.github\.io$/.test(location.hostname);

// What the import needs before it starts. Proxy: a Google token with the email scope and at least 20 minutes left.
export async function cloudAccess() {
  if (!PROXY) {
    const k = await db.kvGet("anthropic", null);
    return { mode: "direct", ready: !!k?.key, key: k?.key, model: k?.model };
  }
  const g = await googleToken();
  return { mode: "proxy", ready: !!g && g.hasEmail && g.exp - Date.now() > 20 * 60e3, signedIn: !!g, hasEmail: !!g?.hasEmail };
}

// Spend guard on this device, on top of the spend cap set in the Anthropic Console: at most DAILY_CAP calls a day
// (a 60-photo import uses about 65), and only Claude model names are accepted.
export const DAILY_CAP = 200;
async function guard(model) {
  if (!/^claude-[a-z0-9.-]{1,60}$/.test(model || "")) throw new CloudError("Claude API: unknown model name", "permanent");
  const day = new Date().toLocaleDateString("en-CA"), k = "claude:usage";
  const u = (await db.kvGet(k, null)) || {};
  const n = u.day === day ? u.n : 0;
  if (n >= DAILY_CAP) throw new CloudError(`Daily limit of ${DAILY_CAP} cloud calls reached on this device. It resets tomorrow.`, "permanent");
  await db.kvSet(k, { day, n: n + 1 });
}

// Every cloud failure says whether retrying the next photo can help. "permanent": sign-in, permission, any 429
// (our daily limit, Anthropic's rate or monthly spend limit) or a malformed request — the batch import stops.
// "transient": timeout, overload, server or network error — the import records it and moves on.
export class CloudError extends Error {
  constructor(message, kind) { super(message); this.kind = kind; }
}
const permanent = m => new CloudError(m, "permanent"), transient = m => new CloudError(m, "transient");
const errorBody = async r => { try { return (await r.clone().json()).error || {}; } catch { return {}; } };

async function call(api, model, content, maxTokens = 1500) {
  await guard(model);
  const body = JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: "user", content }] });
  let r;
  // 90 s: an image label can take a while. No silent retry: a retried call could be billed twice.
  try {
    if (api?.mode === "proxy") {
      const g = await googleToken();
      if (!g) throw permanent("Google sign-in expired. Open Settings and sign in again.");
      r = await request("api/label", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + g.token }, body },
        { timeoutMs: 90000, retries: 0, label: "Cloud labeling" });
    } else {
      r = await request(API, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": api?.key || api, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body,
      }, { timeoutMs: 90000, retries: 0, label: "Claude" });
    }
  } catch (e) { throw e instanceof CloudError ? e : transient(e.message); }
  if (!r.ok) {
    const err = await errorBody(r);
    if (r.status === 401 || r.status === 403) throw permanent(err.message || "Not allowed");
    if (r.status === 429) throw permanent(err.message || "Claude's usage limit was reached (rate or monthly spend). Try again later.");
    if (r.status === 400) throw permanent("Claude API: " + (err.message || "bad request"));
    if (r.status === 529) throw transient("Claude is busy right now. Wait a minute and try again.");
    if (r.status === 504) throw transient(err.message || "Cloud labeling took too long.");
    throw transient("Claude API: " + (err.message || r.status));
  }
  const j = await r.json();
  const text = j.content.filter(c => c.type === "text").map(c => c.text).join("");
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s < 0) throw new Error("Claude API: no JSON in reply");
  return JSON.parse(text.slice(s, e + 1));
}

export async function testKey(api, model) {
  return call(api, model, [{ type: "text", text: 'Reply with {"ok":true}' }], 20);
}

// Returns { garments: [{ category, color, description, visibility: "full"|"partial"|"hidden", outermost: bool }] }
export async function labelPhoto(api, model, jpegBase64, categories) {
  const prompt = `This photo shows a man wearing clothes. Faces are hidden on purpose, and any other people have been greyed out. Describe only the main, fully colored person.
List every garment he wears that is at least partly visible. Ignore accessories, bags, watches and anything not worn.
Return only JSON: {"garments":[{"category":"<one of: ${categories.join(", ")}>","color":"<plain color>","description":"<short, distinguishing details: fabric, pattern, logo, pockets, fit>","brand":"<brand name only if a logo or label is clearly legible in the photo, else null>","visibility":"full|partial|hidden","outermost":true|false}]}
"outermost" = true for the top garment that covers the upper body from the outside (only one upper garment can be outermost); true for bottoms and shoes.
If unsure about a garment, still list it with the closest category.`;
  return call(api, model, [
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpegBase64 } },
    { type: "text", text: prompt },
  ]);
}

// list: [{ key, category, color, description }] → { groups: [[key, ...], ...] } (same physical item)
// New garments vs the existing closet. groups: [{key, category, color, description, brand}],
// closet: [{id, category, name, brand, description}]. Text only, no photos. Returns {"matches":[{"group":"g0","item":"<id>"}]}.
export async function matchExisting(api, model, groups, closet) {
  const prompt = `A man is importing garments from photos. Some may already be in his closet.
For each NEW garment, decide whether it is the SAME physical item as one CLOSET item (same category family, same color, details agree; a brand on both must match).
Similar but different items (another pair of blue jeans) are NOT the same. When unsure, do not match. Each closet item can match at most one new garment.
Return only JSON: {"matches":[{"group":"<new key>","item":"<closet id>"}]} listing only confident matches (can be empty).
NEW: ${JSON.stringify(groups)}
CLOSET: ${JSON.stringify(closet)}`;
  return call(api, model, [{ type: "text", text: prompt }], 1500);
}

export async function matchGarments(api, model, list) {
  const prompt = `Below are garments detected in different photos of the same man. Group entries that are the SAME physical item (not just similar).
Only group when category is compatible and the color and distinguishing details agree. When unsure, keep them separate.
Return only JSON: {"groups":[["key1","key2"],["key3"]]} covering every key exactly once.
${JSON.stringify(list)}`;
  return call(api, model, [{ type: "text", text: prompt }], 2000);
}
