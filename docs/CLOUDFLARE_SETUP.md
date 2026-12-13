# Moving Closet to Cloudflare Pages (one-time, ~15 minutes, on a computer)

The same repo serves both builds. On `*.github.io` the app uses your own key from Settings (old way).
On any other address it uses the Closet server function (`functions/api/label.js`) and the key never
reaches a phone. GitHub Pages ignores `_headers` and `functions/`, so nothing breaks there.

## 1. Create the Pages project
1. Sign up at https://dash.cloudflare.com (free plan).
2. **Workers & Pages → Create → Pages → Connect to Git** (if the screen opens on Workers, switch to the Pages tab).
3. Authorize the *Cloudflare Workers and Pages* GitHub app for **only** the `closet-web` repository.
4. Project name: `closet-web`. Production branch: `main`.
5. Build settings: Framework preset **None**, Build command **empty**, Build output directory **/**.
6. **Save and Deploy**. Your address is `https://closet-web.pages.dev` (or similar; note it).

## 2. Usage counter (KV)
1. **Workers & Pages → KV → Create namespace**: `closet-usage`.
2. Pages project → **Settings → Bindings → Add → KV namespace**: variable name `USAGE`, namespace `closet-usage`. Save.

## 3. Variables
Pages project → **Settings → Variables and Secrets** (Production):
| Name | Type | Value |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Secret** | a new key from the Anthropic Console, workspace `closet-personal` |
| `ALLOWED_EMAILS` | Text | your Google account email |
| `DAILY_CAP` | Text | `200` (optional) |

Create the Anthropic key only at this step and paste it straight into Cloudflare. Never paste it in a chat or in the app.

Then **Deployments → latest → Retry deployment** so the function picks up the bindings.

## 4. Google Cloud (project `closet-web`)
1. **Google Auth Platform → Clients → your Web client**:
   - Authorized JavaScript origins: add `https://closet-web.pages.dev`
   - Authorized redirect URIs: add `https://closet-web.pages.dev/` (with the trailing slash)
2. **Data Access → Add or remove scopes**: add `openid` and `.../auth/userinfo.email`. Save.

## 5. Move each device
1. On the old address, Settings → Sync → **Sync** (so Drive has everything).
2. Open the new address → Settings → **Connect** under Sync. Everything comes back from Drive.
3. Add the new address to the Home Screen; delete the old icon.
4. Settings → Cloud labeling should say **Ready · the Claude key stays on the server**.

## Check
- `curl -sI https://closet-web.pages.dev/` shows `x-frame-options: DENY`, `x-content-type-options: nosniff`, `strict-transport-security`.
- A photo import labels garments without any key on the phone.
