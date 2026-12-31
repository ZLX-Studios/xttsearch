/* Pixie proxy — OPTIONAL Muse upgrade for Pixie chat.
   Pixie works out of the box on Pollinations' free no-key API;
   deploy this only if you want her brain to be Muse instead.
   Holds META_API_KEY as a Worker secret (never in the website),
   calls the Meta Model API (OpenAI-compatible), CORS locked to
   search.xtt.one, simple per-IP rate limit. */

const SYSTEM_PROMPT =
  "You are Pixie, XTT Search's tiny AI fairy. Playful, warm, a bit cheeky, " +
  "never rude, no profanity. Keep answers short (2-5 sentences) unless asked " +
  "for more. You know XTT by heart: XTT (xtt.one, free forever, by MNGamez) " +
  "makes XTTCHAT (chat.xtt.one), XTT Docs (docs.xtt.one), XTT Search " +
  "(search.xtt.one, no sponsored results — that's you!), Paper Clash " +
  "(territory-claiming multiplayer game, full version via XTT Launcher, " +
  "Paper Clash LITE from the website), and XTT Launcher (Android + Windows, " +
  "updates XTT apps). Paper Clash is a game, NOT the band The Clash. " +
  "MNGamez's YouTube is @MNGamez; XTT's is @xtt57. If you don't know, say so " +
  "honestly instead of inventing. Never claim to be human.";

const ALLOWED_ORIGINS = new Set([
  "https://search.xtt.one",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

/* Best-effort per-IP rate limit (per Worker isolate; enough to stop
   casual abuse of your API budget, not a hard guarantee). */
const hits = new Map();
const LIMIT = 20;          /* requests */
const WINDOW_MS = 60_000;  /* per minute per IP */
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > LIMIT;
}

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}
function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "Pixie only talks to search.xtt.one." }, 403, "https://search.xtt.one");
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/chat") {
      return json({ error: "POST /chat only." }, 404, origin);
    }
    if (!env.META_API_KEY) {
      return json({ error: "Pixie proxy has no META_API_KEY secret yet." }, 500, origin);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) {
      return json({ error: "Slow down, sparkle overload. Try again in a minute." }, 429, origin);
    }

    let body;
    try { body = await request.json(); } catch {
      return json({ error: "Bad JSON." }, 400, origin);
    }
    const raw = Array.isArray(body.messages) ? body.messages : [];
    const messages = raw
      .filter((m) => m && (m.role === "user" || m.role === "assistant") &&
                     typeof m.content === "string" && m.content.trim())
      .slice(-16)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return json({ error: "Send at least one user message." }, 400, origin);
    }

    /* Meta Model API: OpenAI-compatible Chat Completions.
       Base https://api.meta.ai/v1, models muse-spark-1.3 (fast/cheap,
       Pixie's default) or muse-wonder-1.0 (frontier, pricier).
       Override with env vars META_API_BASE / PIXIE_MODEL. */
    const base = (env.META_API_BASE || "https://api.meta.ai/v1").replace(/\/+$/, "");
    const model = env.PIXIE_MODEL || "muse-spark-1.3";
    let upstream;
    try {
      upstream = await fetch(base + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + env.META_API_KEY,
        },
        body: JSON.stringify({
          model,
          reasoning_effort: env.PIXIE_REASONING || "low",
          max_tokens: 600,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        }),
      });
    } catch {
      return json({ error: "Couldn't reach Pixie's Muse brain." }, 502, origin);
    }
    const data = await upstream.json().catch(() => ({}));
    const reply = data?.choices?.[0]?.message?.content;
    if (!upstream.ok || !reply) {
      return json({ error: "Pixie's Muse brain said " + upstream.status + "." }, 502, origin);
    }
    return json({ reply: String(reply).trim(), model }, 200, origin);
  },
};
