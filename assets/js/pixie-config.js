/* Pixie chat brain config.
   Default: Pollinations free text API — no key, no signup.
   Bring your own key: visitors can paste their own OpenAI key on
   /pixie/; it is stored only in their browser's localStorage and
   sent only to api.openai.com. NEVER put an API key in this file.
   PIXIE_API_URL is an advanced optional alternative (self-hosted
   proxy Worker, see worker/README.md) — not required. */
window.PIXIE_POLLINATIONS_URL = "https://text.pollinations.ai/openai";
window.PIXIE_OPENAI_MODEL = "gpt-4o-mini";
window.PIXIE_API_URL = "";
