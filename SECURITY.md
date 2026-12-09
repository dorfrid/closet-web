# Security checklist — Closet web (v0.10.0)

Architecture: a static PWA on GitHub Pages. No server of ours and no shared database. Data lives in the
browser (IndexedDB) and, optionally, in the user's own Google Drive app folder.

| # | Check | Status | How |
|---|---|---|---|
| 1 | Hide API keys | Done | The Anthropic key is typed into Settings and stored only on the device; it is not in the code, the export file or the sync. |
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
| 17 | Security headers | Partial | GitHub Pages cannot send custom headers. Meta CSP, `referrer: no-referrer`, and a framing check (page refuses to run inside a frame) cover what is possible. Full headers need a host such as Cloudflare Pages. |
| 18 | Secure cookies | N/A | No cookies. |
| 19 | Debug mode | Done | No debug logging in the code. |
| 20 | Prod settings | Done | Pinned library version (transformers.js 4.3.2), service worker revalidates on every open. |

Known residual risks
- The Anthropic key sits in browser storage: anyone with the unlocked phone, or a successful XSS, could read it. Mitigations: CSP, escaping, spend cap, 30-day key.
- transformers.js is loaded from jsDelivr (a pinned version, but no integrity hash is possible for dynamic imports). Self-hosting it would remove this dependency.
- Drive copy is not end-to-end encrypted (Google can read it like any Drive file).
