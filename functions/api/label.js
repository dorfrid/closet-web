// Cloudflare Pages Function: POST /api/label
// The phone never holds the Anthropic key. It sends a face-hidden photo plus its Google sign-in token; this
// function checks who is asking, enforces a daily limit, adds the key (a Cloudflare secret) and calls Claude.
//
// Settings in Cloudflare (Pages project → Settings → Variables and Secrets / Bindings):
//   ANTHROPIC_API_KEY  secret   the key from the closet-personal workspace
//   ALLOWED_EMAILS     text     comma-separated Google accounts allowed to use it
//   DAILY_CAP          text     optional, calls per account per UTC day (default 200)
//   USAGE              KV       namespace binding used for the daily counter
const GOOGLE_CLIENT_ID = "891048816809-91jh5fq0dbmojo4ebk8g38e4hgs760u8.apps.googleusercontent.com"; // public identifier
const MAX_BODY = 6_000_000;
const MODEL = /^claude-[a-z0-9.-]{1,60}$/;

// Rebuild each content part with only the fields Anthropic needs; anything else in the request is dropped.
const clean = p => (p.type === "text" ? { type: "text", text: p.text } : { type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.source.data } });

// Errors carry an explicit type where the phone must act on it (daily_limit stops a batch import).
const reply = (status, message, type) =>
  new Response(JSON.stringify({ error: type ? { type, message } : { message } }), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// One time budget for the whole request, shorter than the phone's 90 s, so the phone always gets our answer
// (a 504) instead of giving up first. Google gets a short slice; Claude gets whatever is left.
const BUDGET_MS = 80_000, GOOGLE_MS = 10_000;
async function timedFetch(url, init, ms) {
  if (ms <= 0) return null;
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); }
  catch (e) { if (e?.name === "TimeoutError" || e?.name === "AbortError") return null; throw e; }
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return reply(403, "Cross-origin requests are not allowed");
  if (!env.ANTHROPIC_API_KEY || !env.ALLOWED_EMAILS || !env.USAGE) return reply(500, "The server is not set up yet (key, allowed accounts or usage counter missing)");

  const deadline = Date.now() + BUDGET_MS, left = () => deadline - Date.now();

  // 1. Who is asking: a Google access token issued to this app, for an allowed, verified account.
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4096) return reply(401, "Sign in with Google to use cloud labeling");
  // The token goes in the query string. That is safe only while Workers tracing is off; tests/deploy-gate.test.mjs
  // fails the build if tracing is turned on in wrangler.jsonc before this call is changed.
  const ti = await timedFetch((env.TOKENINFO_URL || "https://oauth2.googleapis.com/tokeninfo") + "?access_token=" + encodeURIComponent(token), {}, Math.min(GOOGLE_MS, left()));
  if (!ti) return reply(504, "Google did not answer in time. Try again.", "timeout");
  if (!ti.ok) return reply(401, "Google sign-in expired. Sign in again.");
  const info = await ti.json();
  const clientId = env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID;
  if (info.aud !== clientId && info.azp !== clientId) return reply(401, "This sign-in was not made for Closet");
  const email = String(info.email || "").toLowerCase();
  if (!email) return reply(401, "Sign in again and allow Closet to see your email address");
  if (String(info.email_verified) !== "true") return reply(403, "Google account email is not verified");
  const allowed = env.ALLOWED_EMAILS.toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
  if (!allowed.includes(email)) return reply(403, "This Google account is not allowed to use cloud labeling");

  // 2. What is asked: one user message of text and JPEG images, a Claude model, bounded size.
  const len = +(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) return reply(413, "Request too large");
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply(413, "Request too large");
  let b;
  try { b = JSON.parse(raw); } catch { return reply(400, "Bad request"); }
  const msg = Array.isArray(b?.messages) && b.messages.length === 1 ? b.messages[0] : null;
  const okPart = p => p && (p.type === "text" && typeof p.text === "string" && p.text.length < 20000
    || p.type === "image" && p.source?.type === "base64" && p.source.media_type === "image/jpeg" && typeof p.source.data === "string");
  if (!MODEL.test(b?.model || "") || msg?.role !== "user" || !Array.isArray(msg.content) || msg.content.length > 40 || !msg.content.every(okPart))
    return reply(400, "Bad request");

  // 3. Daily limit per account (UTC day). Counted before the call, so failed calls count too.
  const cap = Math.max(1, +env.DAILY_CAP || 200);
  const k = `calls:${new Date().toISOString().slice(0, 10)}:${email}`;
  try {
    const n = +(await env.USAGE.get(k)) || 0;
    if (n >= cap) return reply(429, `Daily limit of ${cap} cloud calls reached. It resets at midnight UTC (02:00 Israel time in winter, 03:00 in summer).`, "daily_limit");
    await env.USAGE.put(k, String(n + 1), { expirationTtl: 172800 });
  } catch { return reply(500, "The usage counter is unavailable right now. Try again.", "counter_error"); }

  // 4. Call Claude with the server-side key.
  // Counted already: Anthropic may bill a call that is cut off, so a timeout here is not refunded.
  const r = await timedFetch(env.ANTHROPIC_URL || "https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: b.model, max_tokens: Math.min(Math.max(1, +b.max_tokens || 1500), 2000), messages: [{ role: "user", content: msg.content.map(clean) }] }),
  }, left());
  if (!r) return reply(504, "Claude took too long to answer. This call still counts toward today's limit.", "timeout");
  return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
