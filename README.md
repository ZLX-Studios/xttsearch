# XTT Search

A stylish new-tab page and honest search for **search.xtt.one**.
Free forever. **No sponsored results, ever.**

## What it is

- **New tab page** (`/`) — clock and date, a glowing frosted-glass search bar
  with live suggestions, a shortcuts grid (XTTCHAT, Docs, Play, Download,
  YouTube @xtt57, xtt.one, plus your own), recent searches, and an honest
  weather placeholder (not connected, so no invented forecast).
- **Results page** (`/keyword:…`, e.g. `search.xtt.one/keyword:paper+clash`) —
  XTT's own results page. Spaces are `+`; bangs work in the URL too
  (`/keyword:!yt+cats`). The legacy `/search/?q=…` form still works and
  rewrites itself to the canonical `/keyword:…` URL in place. GitHub Pages
  has no rewrites, so `404.html` routes `/keyword:…` to the results page,
  which restores the exact keyword URL with `history.replaceState`.
  `opensearch.xml` lets browsers add XTT Search as a search engine using
  the same `keyword:{searchTerms}` template:
  - Instant answer / definition / abstract / facts from the
    [DuckDuckGo Instant Answer API](https://api.duckduckgo.com)
    (`format=json`, CORS-enabled),
  - article results from the Wikipedia API (`origin=*` for CORS),
  - related topics from DuckDuckGo,
  - filter chips: All / Instant answer / Wikipedia / Related,
  - a "More on the web" card linking out to full search engines.

## No sponsored, honestly

Google is **never scraped**. The Google link opens Google's plain **Web tab**
(`https://www.google.com/search?q=…&udm=14`) — the web-results view without
the sponsored blocks of the default tab. Everything XTT Search renders itself
comes from the DuckDuckGo and Wikipedia APIs above. If DuckDuckGo has no
instant answer for a query, the page says so instead of faking results.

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

Settings (gear icon) include **25 background presets** — Violet Void,
XTT Grey (#191919), Sunset, Aurora, Ocean, Mono, Neon Grape, Ultraviolet,
Magenta Pulse, Cotton Candy, Peach Sorbet, Golden Hour, Solar Flare,
Emerald City, Mint Fresh, Lagoon, Deep Sea, Arctic, Royal Blue, Indigo Night,
Lavender Haze, Rose Quartz, Crimson Dusk, Forest Floor, Lime Punch — plus an
editor with live sliders:

- search-bar **glow color** (swatches + any custom color) and **glow intensity**
- **frosted-glass blur** and **opacity**
- wallpaper **blur**, **brightness**, **saturation**, and **vignette**

The search bar is frosted glass (`backdrop-filter`) with a glow in your chosen
color; shortcut tiles are colorful gradients. Everything persists in
`localStorage` (`xttsearch.settings.v1`), along with recent searches
(`xttsearch.history.v1`) and custom shortcuts (`xttsearch.shortcuts.v1`).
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
assets/js/newtab.js         clock, shortcuts, recent searches
assets/js/search.js         DuckDuckGo + Wikipedia results
assets/img/xtt-logo-transparent.png   white XTT logo, transparent, small top-left
```

Plain static site — GitHub Pages ready (custom domain via `CNAME`,
`.nojekyll` included). No build step.

## Local test

```sh
node --check assets/js/common.js
node --check assets/js/newtab.js
node --check assets/js/search.js
python3 -m http.server 8000
# open http://localhost:8000/ and http://localhost:8000/search/?q=XTT
# (plain http.server has no 404 routing; /keyword:XTT needs GitHub Pages
#  or any static host that serves 404.html for unknown paths)
```

Note: absolute paths (`/assets/…`, `/keyword:…`) assume serving from the domain
root, which is how search.xtt.one will be hosted.
