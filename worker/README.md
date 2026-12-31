# Pixie proxy (optional ChatGPT upgrade)

**You don't need this.** Pixie chat works out of the box on
[Pollinations](https://pollinations.ai)' free text API — no key, no signup.
The free brain is rate-limited per IP, so Pixie answers XTT/maths/date
questions locally first and falls back gracefully when limited.

Deploy this Worker only if you want Pixie's brain to be **ChatGPT**
(OpenAI) instead. It holds your OpenAI API key as a secret — the key
never touches the website, so nobody can steal it from search.xtt.one
and spend your money. **Never paste the API key into the site, the repo,
or chat — only into the Worker secret.**

## Setup (about 5 minutes, free hosting)

1. **Get an OpenAI API key** — sign in at
   [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
   and create a secret key (starts with `sk-`). Note: a ChatGPT Plus
   subscription is separate from API billing — the API is pay-per-token
   (`gpt-4o-mini`, Pixie's default, is the cheap/fast one), so add a
   payment method / credits under **Billing** on the platform if asked.
2. **Install Wrangler** (Cloudflare's CLI): `npm install -g wrangler`,
   then `wrangler login` (free Cloudflare account is fine).
3. **Deploy from this folder** — this publishes it on **workers.dev**:
   ```sh
   cd worker
   npx wrangler deploy
   npx wrangler secret put OPENAI_API_KEY   # paste the sk- key when asked
   ```
   Wrangler prints your Worker URL, like
   `https://pixie-proxy.YOUR-NAME.workers.dev`.
4. **Connect Pixie:** open `search.xtt.one/pixie/`, expand
   "Optional: upgrade Pixie to a ChatGPT brain", paste the workers.dev
   URL, hit Connect. (Or set `window.PIXIE_API_URL` in
   `assets/js/pixie-config.js` to that URL to make it the default for
   everyone.)

## What the Worker does

- `POST /chat` with `{messages:[{role,content},…]}` → `{reply}`.
- Calls `https://api.openai.com/v1/chat/completions` with the
  `OPENAI_API_KEY` secret.
- CORS locked to `https://search.xtt.one` (plus localhost for testing).
- Per-IP rate limit (20/min, best effort) and message caps, so a random
  visitor can't drain your API budget.
- System prompt: Pixie, playful, knows XTT's products by heart.
- Model: `gpt-4o-mini` by default; set `PIXIE_MODEL` in
  `wrangler.toml` `[vars]` to use another OpenAI chat model.
