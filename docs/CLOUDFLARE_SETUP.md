# Moving Closet to Cloudflare Workers (one-time, ~15 minutes, on a computer)

Cloudflare now routes new Git projects to Workers (Pages is marked "legacy"), so Closet deploys as a
Worker with static assets: `wrangler.jsonc` + `worker/index.js` (the `/api/label` route) + `_headers`.
On `*.github.io` the app still uses your own key from Settings; GitHub Pages ignores all of these files.

## 1. Create the Worker from the repo
1. dash.cloudflare.com → Compute → Workers & Pages → Create → **Continue with GitHub**.
2. Authorize the GitHub app for **Only select repositories → closet-web**.
3. Pick `closet-web` → Next → **Deploy** (defaults are fine: it runs `npx wrangler deploy`, which reads
   `wrangler.jsonc` from the repo and creates the KV usage counter automatically).
4. Note the address it shows, e.g. `https://closet-web.<your-subdomain>.workers.dev`.

## 2. Secrets
Worker → **Settings → Variables and Secrets → Add**, both as type **Secret**:
| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | a new key from the Anthropic Console, workspace `closet-personal` |
| `ALLOWED_EMAILS` | your Google account email |
Optional: `DAILY_CAP` (default 200). Create the Anthropic key only at this step and paste it straight into
Cloudflare. Never paste it in a chat or in the app. Secrets take effect immediately and survive deploys.

## 3. Google Cloud (project `closet-web`)
1. Google Auth Platform → Clients → your Web client:
   - Authorized JavaScript origins: add `https://closet-web.<your-subdomain>.workers.dev`
   - Authorized redirect URIs: add the same address **with a trailing slash**
2. Data Access → Add or remove scopes: add `openid` and `.../auth/userinfo.email`. Save.

## 4. Move each device
1. Old address → Settings → Sync → **Sync**.
2. New address → Settings → **Connect** under Sync. Everything comes back from Drive.
3. Add the new address to the Home Screen; delete the old icon.
4. Settings → Cloud labeling should say **Ready · the Claude key stays on the server**.

## Check
`curl -sI <address>` shows `x-frame-options: DENY`, `x-content-type-options: nosniff`, `strict-transport-security`.
