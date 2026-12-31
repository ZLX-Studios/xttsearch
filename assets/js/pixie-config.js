/* Pixie chat brain config.
   Default: Pollinations free text API — no key, no signup.
   Bring your own key: visitors pick a provider (OpenAI / NVIDIA
   Build / Google Gemini / xAI Grok) and paste their own key on /pixie/; it is
   stored only in their browser's localStorage and sent only to that
   provider's API host. NEVER put an API key in this file.
   Model names below are configurable defaults.
   PIXIE_API_URL is an advanced optional alternative (self-hosted
   proxy Worker, see worker/README.md) — not required, but note
   NVIDIA Build may block direct browser (CORS) calls, in which
   case a proxy is the way to use an NVIDIA key. */
window.PIXIE_POLLINATIONS_URL = "https://text.pollinations.ai/openai";
window.PIXIE_OPENAI_MODEL = "gpt-4o-mini";
window.PIXIE_NVIDIA_MODEL = "meta/llama-3.3-70b-instruct";
window.PIXIE_GEMINI_MODEL = "gemini-3.8-flash";
window.PIXIE_XAI_MODEL = "grok-4-fast";
window.PIXIE_API_URL = "";
