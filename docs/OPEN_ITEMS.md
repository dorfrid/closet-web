# Closet — open items (updated 13 Dec 2026, v0.13.2)

Owner: **D** = Mr. D, **C** = Claude.

## Now (this week)
1. **D** — Settings → "Long pants on work days" is **Off**, although work requires long pants. Turn it on.
2. **D** — Delete the duplicate imported "Blue shorts" (broken cut-out); keep the manual Speedo item.
3. **D** — Real-Claude check of duplicate detection: import the same shorts photo again → expect "Already in your closet".
4. **D** — iPhone: open the app from the new Home Screen icon and confirm items appear (Connect again inside the app if empty).
5. ~~Security M1: per-IP rate limit~~ — done in code (v0.13.3). Residual: a WAF rule would also need a custom domain.

## Soon
6. **D** — Unpublish the old GitHub Pages address (repo Settings → Pages) about a week after all devices moved. (Security L3)
7. **D** — Anthropic key `closet-cloudflare`: put its expiry date in the calendar; replace it in Cloudflare (Secret `ANTHROPIC_API_KEY`) before it expires.
8. **D** — Set real Leave home / Back home times (still the defaults 07:30 / 19:00).
9. **C** — Self-host the model library (transformers.js + onnxruntime, ~25 MB) instead of jsDelivr. Waiting for go-ahead.

## Product decisions waiting for Mr. D
10. Layering: dress for a weighted day temperature and make the top layer removable when midday is >6° warmer (today the engine dresses for the coldest hour). Or collect 2–3 comfort ratings first.
11. Swimwear: add a `Swimwear` category that never appears in daily suggestions, or keep using "In the wash".
12. Update the spec doc with: Drive sync, Cloudflare server, security, brand/model, duplicate detection.

## To check on a real device
13. Overnight Google token renewal on iPhone (open the app in the morning; expect no Google screen).
14. On-screen keyboard keeps the focused field visible (iPhone).
15. Background removal speed (WebGPU vs CPU) and a full 30–60 photo import on iPhone.
16. Accumulate comfort ratings to calibrate the new feels-like formula.

## Older, deferred
17. Mac purchase/rental (blocks the iOS phase) and an Apple Developer account.
18. Canvas screens not drawn yet: outfit builder, item detail, packing.
19. Gemini group-photo experiment — result never received.
20. Legal, privacy and business model — deferred by decision.
21. Daily-cap race (pentest L2, Low): parallel requests can pass the per-account cap (KV is not atomic).
    Deferred: only the allowed account can trigger it, imports call one at a time, and the $5 org cap bounds it.
    **Trigger to fix:** before the app is opened to other users → atomic counter (Durable Object).
22. Google token in the tokeninfo URL (6-skill audit, 26 Dec, Low). Production check on 26 Dec: tracing is off, and Workers Logs mask the
    Authorization header and do not record subrequest URLs, so nothing is stored today. Guard: `wrangler.jsonc` sets traces off
    explicitly and `tests/deploy-gate.test.mjs` fails while the token is in that URL. Not covered: turning traces on by hand in the
    dashboard (Logpush / Tail Workers need a paid plan). **Rule:** never turn on traces in the dashboard.
    **Trigger to fix:** with #21, before other users → verify a Google ID token locally (no tokeninfo call, no token in any URL).
    Gate active since 26 Dec: Cloudflare Workers Builds runs `node --test tests/*.test.mjs shared/golden.test.mjs` as the Build command, so a failing test stops the deploy.
