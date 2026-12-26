# Security and reliability checklist — Closet web (v0.11.0)

Architecture: a static PWA on GitHub Pages. No server of ours and no shared database. Data lives in the
browser (IndexedDB) and, optionally, in the user's own Google Drive app folder.

| # | Check | Status | How |
|---|---|---|---|
| 1 | Hide API keys | Done | Cloudflare build: the Anthropic key is a Worker secret and never reaches a device (any old key on the device is deleted). Old GitHub build: key typed into Settings, device only. |
| 2 | Env variables | N/A | No server and no build secrets. The Google OAuth Client ID is a public identifier by design. |
| 3 | Keys in git | Done | Full history scanned for Anthropic, Google, GitHub and private-key patterns: none. |
| 4 | Admin routes | N/A | No server routes. |
| 5 | Auth | Done | Sync: Google OAuth, `state` checked on return, token stored on the device only, revocable (Disconnect). |
| 6 | User permissions | Done | Drive scope is `drive.appdata` only (a hidden folder only this app can see). |
| 7 | Sanitize inputs | Done | `src/validate.js`: every record from sync, import or Claude is reduced to known fields, typed, length-capped; bad records are dropped and counted. |
| 8 | XSS | Done | All text is escaped before display; CSP has no `unsafe-inline` for scripts, `object-src 'none'`, `base-uri 'none'`. Tested with hostile names/ids: nothing runs. |
| 9 | SQL injection | N/A | No SQL. IndexedDB is key/value. |
| 10 | DB rules | Done (by design) | Drive files are private to the user's account and to this app's OAuth client. |
| 11 | Rate limiting | Done | Max 200 Claude calls per device per day; only `claude-*` model names accepted. |
| 12 | Spend cap | Done | Dedicated Anthropic workspace with a $5 monthly cap; 30-day key. |
| 13 | File uploads | Done | Photos: image types only, max 25 MB, decoded and re-encoded (drops EXIF/GPS). Import: max 300 MB, JPEG/PNG/WebP only, no remote URLs, SVG refused. |
| 14 | CSRF | N/A | No cookies or server. OAuth `state` protects the sign-in round-trip. |
| 15 | CORS | N/A | We only call third-party APIs; CSP `connect-src` lists the exact hosts allowed. |
| 16 | HTTPS | Done | GitHub Pages redirects http → https (301). |
| 17 | Security headers | Done (Cloudflare) | Live at closet-web.dorfridman6.workers.dev: CSP with frame-ancestors 'none', X-Frame-Options DENY, nosniff, HSTS, Referrer-Policy, Permissions-Policy, COOP (verified with curl, 13 Dec 2026). The old GitHub Pages address keeps the partial meta-tag set. |
| 18 | Secure cookies | N/A | No cookies. |
| 19 | Debug mode | Done | No debug logging in the code. |
| 20 | Prod settings | Done | Pinned library version (transformers.js 4.3.2), service worker revalidates on every open. |

Known residual risks
- The Anthropic key sits in browser storage: anyone with the unlocked phone, or a successful XSS, could read it. Mitigations: CSP, escaping, spend cap, 30-day key.
- transformers.js is loaded from jsDelivr (a pinned version, but no integrity hash is possible for dynamic imports). Self-hosting it would remove this dependency.
- Drive copy is not end-to-end encrypted (Google can read it like any Drive file).

## Reliability checklist (v0.11.0)

| # | Check | Status | How |
|---|---|---|---|
| 1–3 | Rate limits, API limits, spend caps | Done | Claude: 200 calls/day/device + $5 Console cap. Weather cached 3 h. Sync debounced 8 s, one at a time. |
| 4 | Error handling | Done | Global handler: one calm message, plus an `app_error` event for analysis. |
| 5 | Loading states | Done | Today shows a skeleton while the forecast loads; import, background removal and sync show progress. |
| 6 | Empty states | Done | First-run starter checklist, empty Closet and History messages. |
| 7 | Failed requests | Done | Weather falls back to the last forecast (with its age) or "No forecast yet · Refresh"; sync and Claude show the reason. |
| 8 | Timeouts | Done | `src/net.js`: weather 10 s, Drive 30 s (uploads 120 s), Claude 90 s; safe reads retry once. |
| 9 | Duplicate submissions | Done | Any button whose action is running is locked until it finishes (tested: triple tap saves once). |
| 10 | Duplicate payments | N/A | No payments. |
| 11–13 | DB queries, indexes, pagination | Done | Boot reads only items, wears and ratings (not the event log); closet images load lazily as they scroll into view. |
| 14 | Compress files | Done | Photos re-encoded to 1024 px JPEG; GitHub Pages serves code gzip-compressed. |
| 15 | Upload size | Done | 25 MB per photo, 300 MB per import file, 10 MB per synced photo. |
| 16 | Cache repeat requests | Done | Forecast 3 h, models in the browser cache, app shell in the service worker. |
| 17 | Uptime monitoring | N/A for now | Static hosting on GitHub Pages; add an external monitor only when other people use the app. |
| 18 | Error logging | Done | `app_error` events are stored and synced with the analytics log. |
| 19 | Simultaneous users | Done | Single-user app; tested two devices syncing at the same moment (converges on the next sync, nothing lost) and two tabs (Web Lock). |
| 20 | Backup restore | Done | Tested Export → Delete everything → Import: all items, photos, wears, ratings and settings restored. |

## Open items (decision pending — Mr. D)

1. **Self-host the model library** (transformers.js 4.3.2 + onnxruntime-web WASM, ~25 MB, Apache-2.0).
   Today the code is loaded at runtime from cdn.jsdelivr.net; self-hosting removes jsDelivr as a party that could
   serve altered code. Model weights would still come from Hugging Face (data, not code). No user action needed.
2. ~~Move hosting to Cloudflare Workers~~ — DONE 13 Dec 2026: live at https://closet-web.dorfridman6.workers.dev,
   secrets set, server answers 401 without a Google sign-in, computer migrated (36 items, 64 photos).
   iPhone moved and a real photo import passed through the server (13 Dec). The old GitHub Pages address
   now shows a 'Closet has moved' notice (v0.13.1). Last step: unpublish GitHub Pages once no device uses it. Closes residual risks 1 and 2:
   the Anthropic key leaves the phone (stored as a Worker secret; Worker checks the Google account and a daily
   limit), and `_headers` adds full security headers (frame-ancestors, HSTS, nosniff, Permissions-Policy).
   Also allows a private repo for free. Needs Mr. D (~15 min): Cloudflare account, connect repo, add secret,
   add the new origin to the Google OAuth client. Local data is per-domain: sync to Drive before moving,
   then Connect at the new address to restore.

## Audit 13 Dec 2026 (v0.13.2) — active tests with Wrangler + read-only live probes
- 0 Critical, 0 High. Identity matrix 7/7 blocked; hostile inputs rejected; secret canary found 0 times in responses and logs.
- Fixed: **G8** prototype keys from Claude's answer (`__proto__`, `constructor`) crashed or entered import grouping —
  now Map/Set lookups (tests/match.test.mjs). **G7** unknown fields inside content parts were forwarded to Anthropic —
  parts are now rebuilt with allowed fields only.
- Fixed (v0.13.3): **per-IP limit on /api/*** — 30 requests / 60 s per IP (Workers Rate Limiting binding), checked
  before any Google or Anthropic call (tested locally: request 31 → 429; verified LIVE 13 Dec from Mr. D's browser:
  31× 401 then 429; other IPs and static pages unaffected).
  Residual, Low: a flood still counts toward the Worker's daily request quota; only a WAF rule in front of the
  Worker (needs a custom domain on Cloudflare) stops that.
- Open, Low: unpublish the old GitHub Pages address (still allows a device-stored key).

## Live pentest 13 Dec 2026 (read-only probes on production + local Wrangler harness)
- 0 Critical, 0 High. OAuth foreign redirect_uri blocked by Google; TLS 1.2/1.3 only; 24 sensitive paths 404; no CORS.
- Low, deferred: daily-cap race (8 of 12 parallel calls passed a cap of 3, local). Fix before opening to other users.
- Low: old GitHub Pages address serves repo docs and config (repo is public anyway) — unpublish.

## v0.14.0 — fixes from the 6-skill audit (26 Dec 2026)
- Today no longer keeps a guessed outfit: a suggestion built without a forecast is marked, shows a warning, and is rebuilt once a forecast arrives.
- Worker: one 80 s time budget per request (Google tokeninfo ≤ 10 s, Claude gets the rest), so the phone (90 s) always gets an answer. Timeouts return 504 (`type: timeout`); a Claude timeout still counts toward the daily limit, because Anthropic may bill a call that was cut off.
- Daily limit replies `429` with `type: daily_limit`; a usage-counter failure replies `500` (`counter_error`). Reset text now correct in summer and winter.
- Bulk import stops on 401, 403 and any 429 (our limit, Anthropic rate or monthly spend limit), skips the matching calls and says why; 504, 529, 5xx and network errors are recorded and the import continues, up to 3 in a row.
- Tracing is explicitly off in `wrangler.jsonc`; `tests/deploy-gate.test.mjs` fails while the Google token is in the tokeninfo URL (OPEN_ITEMS #22).
