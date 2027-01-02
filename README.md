# XTT Search

A stylish new-tab page and honest search for **search.xtt.one**.
Free forever. **No sponsored results, ever.**

## What it is

- **New tab page** (`/`) — minimal: XTT logo, a glowing white frosted-glass
  search bar with live suggestions, a small two-star **Pixie** button
  (to `/pixie/`), and a small settings gear. Plain background, no pattern.
- **Talk to Pixie** (`/pixie/`) — a real chat with Pixie: message bubbles,
  typing, history saved in your browser. Her default brain is
  [Pollinations](https://pollinations.ai)' free text API
  (`POST https://text.pollinations.ai/openai`, OpenAI-compatible, **no key,
  no signup**) with a Pixie/XTT system prompt. The free tier is rate-limited
  per IP, so XTT/maths/conversion/date questions are answered instantly by
  her local brain first, and rate-limits/errors fall back to it gracefully.
  **Optional big-brain upgrade — bring your own key:** pick a provider
  on the chat page and paste your own key — **Pixie Dev (Gemini via
  XTT, suspended)** (Pixie APIs are suspended; replies were powered by
  Google Gemini via an XTT proxy — Google's model, not XTT's own — at
  `https://xttnotebook-main.vercel.app/api/chat`;
  keys from [api.xtt.one](https://api.xtt.one) by tier: `xtt_…` normal
  users, `xdev_…` Developer Accounts, `xtt.one_…` and `xapi_…`
  staff/verified/companies — `xapi_…` most powerful, `xtt.one_…` also
  for PIXIE CLI / PIXIE BUILD; limits rise with the tier; legacy
  founder `pixiedev_…` keys also work), **NVIDIA Build**
  (`nvapi-…` from [build.nvidia.com](https://build.nvidia.com), default
  model `meta/llama-3.3-70b-instruct` via
  `https://integrate.api.nvidia.com/v1/chat/completions`), **Google
  Gemini** (`AQ.…`, older `AIza…` also works, from aistudio.google.com/apikey, default
  `gemini-3.8-flash`), **xAI Grok** (`xai-…`, newer `grok_…` also works, from
  [console.x.ai](https://console.x.ai), default `grok-4-fast` via
  `https://api.x.ai/v1/chat/completions`), or **OpenAI** (`sk-…` from
  platform.openai.com/api-keys, `gpt-4o-mini`). All four are
  OpenAI-compatible; model names are configurable in
  `assets/js/pixie-config.js`. Keys are stored per-provider only in
  your browser's localStorage, sent only to that provider's API host,
  with a Clear key button — no proxy and no workers.dev needed.
  Pasting a key auto-selects its provider by prefix. If a key hits
  its limit, Pixie shows a clear notice and falls back to the free
  Pollinations brain (local only as last resort). **CORS note:**
  NVIDIA Build may block direct browser calls; Pixie detects that,
  says so, and falls back — using an NVIDIA key from a website may
  need the optional Cloudflare Worker proxy in `worker/` (wired via
  `window.PIXIE_API_URL`; see `worker/README.md`).
- **Pixie Dev** (`/pixiedev/`) — a custom trainable Pixie: teach Q&A, `*` patterns and intent keywords, correct her in chat, auto-train starter pack, stats/log, import/export training JSON. All localStorage, no backend.
- **Mature topics filter** — Pixie (chat, search card and Pixie Dev; not Legacy) politely refuses explicit sexual requests before any source/LLM lookup, with a contact/ticket route for wrongful blocks.
- **Pixie Legacy** (`/pixielegacy/`) — the OG Pixie, preserved as-is:
  same chat, tiny local brain only (frozen snapshot), no Pollinations,
  no external brain, nothing leaves the browser.
- **Results page** (`/keyword:…`, e.g. `search.xtt.one/keyword:paper+clash`) —
  XTT's own results page. Spaces are `+`; bangs work in the URL too
  (`/keyword:!yt+cats`). The legacy `/search/?q=…` form still works and
  rewrites itself to the canonical `/keyword:…` URL in place. GitHub Pages
  has no rewrites, so `404.html` routes `/keyword:…` to the results page,
  which restores the exact keyword URL with `history.replaceState`.
  `opensearch.xml` lets browsers add XTT Search as a search engine using
  the same `keyword:{searchTerms}` template:
  - **Pixie**, XTT Search's tiny AI, replaces the old Instant Answer card.
    She is not a big LLM and has no backend or API keys: she reads the
    [DuckDuckGo Instant Answer API](https://api.duckduckgo.com)
    (`format=json`, CORS-enabled) and the Wikipedia API live in your
    browser, adds her own calculator / unit-conversion / date /
    definition tricks, then answers playfully with a typing animation,
    **sources cited**, and follow-up question chips. Quick facts,
    official-site and related-topic cards still come from DuckDuckGo,
  - **explore57 is the search engine** behind XTT Search (labelled
    "Powered by explore57"; it replaced the old Wikipedia-only
    results). Primary results merge the explore57 local index (XTT
    sites, searched in `assets/js/explore57.js`) with DuckDuckGo
    Instant/related. No Wikipedia in the results — Wikipedia is only
    one of Pixie's answer sources, never a results list,
  - **public-engine fallback**: if explore57 + DuckDuckGo Instant find
    fewer than 3 results, explore57 pulls more from a public search
    engine — DuckDuckGo HTML via the Jina reader (`r.jina.ai`), then
    Bing RSS via AllOrigins — labelled "More from the public web via
    …". The query is sent to that engine/proxy only in this case. If
    both are unreachable from the browser, honest link cards to
    Google Web / DuckDuckGo / Bing / Brave are shown instead,
  - filter chips: All / Pixie / explore57 / Public web.

## No sponsored, honestly

Google is **never scraped**. The Google link opens Google's plain **Web tab**
(`https://www.google.com/search?q=…&udm=14`) — the web-results view without
the sponsored blocks of the default tab. Everything XTT Search renders itself
comes from explore57 (its index + the DuckDuckGo API, plus the
public-engine fallback above when it finds too little; Pixie's
answer card may also cite Wikipedia as a source). If Pixie's sources come
up empty for a query, she says so instead of faking an answer.

## Bang shortcuts

Type a bang before your query, e.g. `!yt lofi` or `!g xtt.one`:

| Bang | Goes to |
| --- | --- |
| `!g` | Google Web (no sponsored, `udm=14`) |
| `!img` | Google Images |
| `!news` | Google News |
| `!yt` | YouTube |
| `!w` | Wikipedia |
| `!ddg` | DuckDuckGo |
| `!bing` | Bing |
| `!gh` | GitHub |
| `!maps` | Google Maps |
| `!so` | Stack Overflow |
| `!mdn` | MDN Web Docs |
| `!npm` | npm |
| `!chat` | XTTCHAT |
| `!docs` | XTTDOCS |
| `!play` | XTTPLAY |
| `!dl` | XTT Download |
| `!xtt` | xtt.one |

Bangs also work as direct links: `/keyword:!yt+cats`.

## Look editor

Settings (gear icon) include **plain background presets** (5 solids +
25 gradients, no patterns) — Solid Black/Grey/Violet/Navy/Plum, Violet Void,
XTT Grey (#191919), Sunset, Aurora, Ocean, Mono, Neon Grape, Ultraviolet,
Magenta Pulse, Cotton Candy, Peach Sorbet, Golden Hour, Solar Flare,
Emerald City, Mint Fresh, Lagoon, Deep Sea, Arctic, Royal Blue, Indigo Night,
Lavender Haze, Rose Quartz, Crimson Dusk, Forest Floor, Lime Punch — plus an
editor with live sliders:

- search-bar **glow color** (swatches + any custom color) and **glow intensity**
- search-bar **glass style**: white **Frosted Glass** for everyone, or
  **Liquid Glass** (translucent, specular, refractive) **only on iPhone** —
  the option is disabled with a note on other devices
- **frosted-glass blur** and **opacity**
- wallpaper **blur**, **brightness**, **saturation**, and **vignette**

The search bar is white frosted glass (`backdrop-filter`) — or Liquid Glass
on iPhone — with a glow in your chosen
color. Everything persists in `localStorage` (`xttsearch.settings.v1`),
along with recent searches (`xttsearch.history.v1`).
Nothing is sent to XTT.

## Files

```
index.html                  new tab page
search/index.html           results page (canonical URL: /keyword:<query>)
opensearch.xml              browser search-engine template keyword:{searchTerms}
404.html
CNAME                       search.xtt.one
assets/css/main.css
assets/js/common.js         settings, presets, bangs, suggestions, editor modal
assets/js/pixie.js          Pixie: avatar, local tricks, answer composer, typing
assets/js/newtab.js         minimal new tab: search bar + settings
assets/js/search.js         Pixie + explore57/DuckDuckGo results
assets/js/explore57.js      explore57 index + anonymized topic signals
pixie/index.html            Talk to Pixie chat page
assets/js/pixie-chat.js     chat UI, Pollinations brain, local fallback
assets/js/pixie-config.js   brain config (free default, BYO OpenAI key, optional proxy)
pixielegacy/index.html      Pixie Legacy chat page (OG Pixie, preserved)
assets/js/pixie-legacy.js   frozen OG local brain snapshot
assets/js/pixie-legacy-chat.js  legacy chat UI, local brain only
worker/                     OPTIONAL advanced ChatGPT proxy (not needed for BYO key)
assets/img/xtt-logo-transparent.png   white XTT logo, transparent, small top-left
```

Plain static site — GitHub Pages ready (custom domain via `CNAME`,
`.nojekyll` included). No build step.

## Local test

```sh
node --check assets/js/common.js
node --check assets/js/newtab.js
node --check assets/js/search.js
node --check assets/js/pixie.js
node --check assets/js/pixie-chat.js
node --check assets/js/pixie-legacy.js
node --check assets/js/pixie-legacy-chat.js
python3 -m http.server 8000
# open http://localhost:8000/ and http://localhost:8000/search/?q=XTT
# (plain http.server has no 404 routing; /keyword:XTT needs GitHub Pages
#  or any static host that serves 404.html for unknown paths)
```

Note: absolute paths (`/assets/…`, `/keyword:…`) assume serving from the domain
root, which is how search.xtt.one will be hosted.
