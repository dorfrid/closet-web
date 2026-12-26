// Deploy gate: the Worker sends the Google token to tokeninfo in the URL. Workers traces record outbound
// URLs, so tracing must stay explicitly off until that call changes. Runs with the other tests before every push.
import test from "node:test"; import assert from "node:assert";
import fs from "node:fs";
const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");

// wrangler.jsonc: drop // comments (outside strings) and trailing commas, then parse as JSON.
function parseJsonc(text) {
  let out = "", inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) { out += c; if (c === "\\") out += text[++i]; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; out += "\n"; continue; }
    if (c === "/" && text[i + 1] === "*") { i = text.indexOf("*/", i + 2) + 1; continue; }
    out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

test("tracing stays explicitly off while the token is sent in the tokeninfo URL", () => {
  const tokenInUrl = /tokeninfo[^\n]*\?access_token=/.test(read("functions/api/label.js"));
  const obs = parseJsonc(read("wrangler.jsonc")).observability || {};
  if (!tokenInUrl) return; // the token left the URL: tracing is the owner's call again
  assert.strictEqual(obs.traces?.enabled, false,
    "wrangler.jsonc must set observability.traces.enabled = false while label.js puts the Google token in the tokeninfo URL");
  assert.ok(!obs.traces?.destinations?.length, "no trace export destinations while the token is in the URL");
});

test("the parser handles the real config", () => {
  const c = parseJsonc(read("wrangler.jsonc"));
  assert.equal(c.name, "closet-web");
});
