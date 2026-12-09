// Network policy for every outside call: a hard timeout, and one retry for safe requests
// (network error, 429 or 5xx) after a short back-off. Writes that cost money are never retried silently.

export class TimeoutError extends Error {}

export async function request(url, opt = {}, { timeoutMs = 15000, retries = 0, label = "Request" } = {}) {
  for (let attempt = 0; ; attempt++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const r = await fetch(url, { ...opt, signal: ac.signal });
      if ((r.status === 429 || r.status >= 500) && attempt < retries) { await wait(r); continue; }
      return r;
    } catch (e) {
      const timedOut = ac.signal.aborted;
      if (attempt < retries && (timedOut || e instanceof TypeError)) { await sleep(800 * (attempt + 1)); continue; }
      if (timedOut) throw new TimeoutError(`${label} timed out after ${Math.round(timeoutMs / 1000)} s. Check your connection and try again.`);
      throw new Error(`${label} failed: no connection`);
    } finally { clearTimeout(t); }
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wait = r => sleep(Math.min(8000, (+r.headers.get("retry-after") || 1) * 1000));
