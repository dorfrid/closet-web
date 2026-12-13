// Worker entry: /api/label goes to the labeling function; everything else is a static file
// (with the security headers from _headers applied by Cloudflare's asset server).
import { onRequestPost } from "../functions/api/label.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/") && env.IP_LIMIT) {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const { success } = await env.IP_LIMIT.limit({ key: ip });
      if (!success) return new Response(JSON.stringify({ error: { message: "Too many requests. Wait a minute and try again." } }),
        { status: 429, headers: { "content-type": "application/json", "retry-after": "60", "cache-control": "no-store" } });
    }
    if (pathname === "/api/label") {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
      return onRequestPost({ request, env });
    }
    if (pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
