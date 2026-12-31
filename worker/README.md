# Pixie proxy (optional Muse upgrade)

**You don't need this.** Pixie chat works out of the box on
[Pollinations](https://pollinations.ai)' free text API — no key, no signup.
The free brain is rate-limited per IP, so Pixie answers XTT/maths/date
questions locally first and falls back gracefully when limited.

Deploy this Worker only if you want Pixie's brain to be **Muse** instead.
It holds your Meta Model API key as a secret — the key never touches the
website, so nobody can steal it from search.xtt.one and spend your money.

## Setup (about 5 minutes, free hosting)

1. **Get a Meta Model API key** — sign in at
   [dev.meta.ai](https://dev.meta.ai), open **API keys**, create one.
   Muse on the API is pay-per-token (Spark is the cheap/fast one Pixie
   uses by default; Wonder is frontier and pricier), so billing must be
   set up there. Availability depends on country.
2. **Install Wrangler** (Cloudflare's CLI): `npm install -g wrangler`,
   then `wrangler login` (free Cloudflare account is fine).
3. **Deploy from this folder:**
   ```sh
   cd worker
   npx wrangler deploy
   npx wrangler secret put META_API_KEY   # paste the key when asked
   ```
   Wrangler prints your Worker URL, like
   `https://pixie-proxy.YOUR-NAME.workers.dev`.
4. **Connect Pixie:** open `search.xtt.one/pixie/`, expand
   “Optional: upgrade Pixie to a Muse brain”, paste the Worker URL,
   hit Connect. (Or set `window.PIXIE_API_URL` in
   `assets/js/pixie-config.js` to make it the default for everyone.)

## What the Worker does

- `POST /chat` with `{messages:[{role,content},…]}` → `{reply}`.
- CORS locked to `https://search.xtt.one` (plus localhost for testing).
- Per-IP rate limit (20/min, best effort) and message caps, so a random
  visitor can't drain your API budget.
- System prompt: Pixie, playful, knows XTT's products by heart.
- Model: `muse-spark-1.3` by default; set `PIXIE_MODEL=muse-wonder-1.0`
  in `wrangler.toml` `[vars]` for the big brain.
