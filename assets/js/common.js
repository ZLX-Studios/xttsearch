/* XTT Search — shared logic. Free forever. No sponsored results. */
(function () {
  "use strict";

  var SETTINGS_KEY = "xttsearch.settings.v1";
  var HISTORY_KEY = "xttsearch.history.v1";
  var SHORTCUTS_KEY = "xttsearch.shortcuts.v1";

  var DEFAULT_SETTINGS = {
    wallpaper: "violet-void",
    /* Look editor (all persisted in localStorage) */
    glowColor: "#8b5cf6",
    glowIntensity: 60,   /* 0-100: search-bar glow strength */
    glassBlur: 16,       /* 0-32 px: frosted-glass blur */
    glassOpacity: 58,    /* 25-92 %: frosted-glass opacity */
    glassStyle: "frosted", /* "frosted" (white) | "liquid" (iPhone only) */
    bgBlur: 0,           /* 0-24 px: wallpaper blur */
    brightness: 100,     /* 55-135 % */
    saturation: 120,     /* 40-200 % */
    vignette: 35,        /* 0-100 */
    clock24h: true,
    showSeconds: false,
    suggestions: true,
    saveHistory: true,
    openInNewTab: false,
    shine: true,
    pixieGreeting: true
  };

  var GLOW_SWATCHES = ["#8b5cf6", "#ec4899", "#f97316", "#facc15", "#22c55e",
                       "#2dd4bf", "#38bdf8", "#6366f1", "#f43f5e", "#ffffff"];

  /* Plain background presets only: solids and gradients, no patterns.
     colors: [glow A, glow B, base]; solid: one flat color.
     Bases stay dark so white text and the white XTT logo always read. */
  var WALLPAPERS = [
    { id: "solid-black",  name: "Solid Black",  solid: "#050505" },
    { id: "solid-grey",   name: "Solid XTT Grey", solid: "#191919" },
    { id: "solid-violet", name: "Solid Violet", solid: "#1b0f33" },
    { id: "solid-navy",   name: "Solid Navy",   solid: "#071426" },
    { id: "solid-plum",   name: "Solid Plum",   solid: "#200a24" },
    { id: "violet-void",  name: "Violet Void",  colors: ["#7c3aed", "#8b5cf6", "#0a0614"] },
    { id: "xtt-grey",     name: "XTT Grey",     colors: ["#8b5cf6", "#3f3f46", "#191919"] },
    { id: "sunset",       name: "Sunset",       colors: ["#ec4899", "#f97316", "#160a1e"] },
    { id: "aurora",       name: "Aurora",       colors: ["#34d399", "#3b82f6", "#04120e"] },
    { id: "ocean",        name: "Ocean",        colors: ["#0ea5e9", "#7c3aed", "#04121f"] },
    { id: "mono",         name: "Mono",         colors: ["#e5e5e5", "#525252", "#0a0a0a"] },
    { id: "neon-grape",   name: "Neon Grape",   colors: ["#a855f7", "#ec4899", "#15051f"] },
    { id: "ultraviolet",  name: "Ultraviolet",  colors: ["#6d28d9", "#2563eb", "#07031a"] },
    { id: "magenta-pulse",name: "Magenta Pulse",colors: ["#d946ef", "#f43f5e", "#1a0416"] },
    { id: "cotton-candy", name: "Cotton Candy", colors: ["#f9a8d4", "#93c5fd", "#1b1026"] },
    { id: "peach-sorbet", name: "Peach Sorbet", colors: ["#fdba74", "#f9a8d4", "#1f0f14"] },
    { id: "golden-hour",  name: "Golden Hour",  colors: ["#f59e0b", "#ef4444", "#1c0f04"] },
    { id: "solar-flare",  name: "Solar Flare",  colors: ["#facc15", "#f97316", "#1a1002"] },
    { id: "emerald-city", name: "Emerald City", colors: ["#10b981", "#84cc16", "#02150d"] },
    { id: "mint-fresh",   name: "Mint Fresh",   colors: ["#6ee7b7", "#22d3ee", "#031714"] },
    { id: "lagoon",       name: "Lagoon",       colors: ["#2dd4bf", "#0ea5e9", "#02181c"] },
    { id: "deep-sea",     name: "Deep Sea",     colors: ["#0369a1", "#155e75", "#020d18"] },
    { id: "arctic",       name: "Arctic",       colors: ["#bae6fd", "#818cf8", "#0a1226"] },
    { id: "royal-blue",   name: "Royal Blue",   colors: ["#2563eb", "#7c3aed", "#050a24"] },
    { id: "indigo-night", name: "Indigo Night", colors: ["#6366f1", "#4338ca", "#070714"] },
    { id: "lavender-haze",name: "Lavender Haze",colors: ["#c4b5fd", "#f0abfc", "#150f26"] },
    { id: "rose-quartz",  name: "Rose Quartz",  colors: ["#fda4af", "#e879f9", "#1d0a18"] },
    { id: "crimson-dusk", name: "Crimson Dusk", colors: ["#ef4444", "#9a3412", "#180606"] },
    { id: "forest-floor", name: "Forest Floor", colors: ["#16a34a", "#65a30d", "#04120a"] },
    { id: "lime-punch",   name: "Lime Punch",   colors: ["#a3e635", "#14b8a6", "#0d1603"] }
  ];

  function clamp(n, lo, hi, fallback) {
    n = Number(n);
    if (!isFinite(n)) return fallback;
    return Math.min(hi, Math.max(lo, n));
  }
  function hexToRgba(hex, alpha) {
    var m = /^#([0-9a-f]{6})$/i.exec(String(hex || ""));
    if (!m) return "rgba(139,92,246," + alpha + ")";
    var v = parseInt(m[1], 16);
    return "rgba(" + (v >> 16 & 255) + "," + (v >> 8 & 255) + "," + (v & 255) + "," + alpha + ")";
  }
  /* Liquid Glass is an iPhone-only option (Apple's material, and Safari
     on iPhone renders the backdrop refraction/highlights best). Detect
     a real iPhone from the UA; iPad/Android/desktop get white frosted. */
  function isIPhone(ua) {
    var s = ua != null ? String(ua)
      : (typeof navigator !== "undefined" ? String(navigator.userAgent || "") : "");
    return /iPhone/.test(s);
  }
  function effectiveGlassStyle(s, ua) {
    return (s && s.glassStyle === "liquid" && isIPhone(ua)) ? "liquid" : "frosted";
  }

  function wallpaperCss(w) {
    if (w && w.solid) return "linear-gradient(" + w.solid + "," + w.solid + ")";
    var c = (w && w.colors) || WALLPAPERS[5].colors;
    return "radial-gradient(920px 540px at 16% -10%, " + hexToRgba(c[0], .55) + ", transparent 62%)," +
           "radial-gradient(840px 520px at 90% 112%, " + hexToRgba(c[1], .45) + ", transparent 62%)," +
           "radial-gradient(560px 380px at 62% 42%, " + hexToRgba(c[1], .20) + ", transparent 65%)," +
           "linear-gradient(160deg, " + c[2] + " 0%, #050505 58%, " + c[2] + " 100%)";
  }

  /* Bang shortcuts. !g deliberately uses Google's Web tab (udm=14),
     which is the plain web-results view without the sponsored blocks
     of the default tab. We link out — we never scrape Google. */
  var BANGS = {
    g:    { name: "Google Web (no sponsored)", home: "https://www.google.com/search?udm=14",
            url: function (q) { return "https://www.google.com/search?q=" + enc(q) + "&udm=14"; } },
    img:  { name: "Google Images", home: "https://www.google.com/search?udm=2",
            url: function (q) { return "https://www.google.com/search?q=" + enc(q) + "&udm=2"; } },
    news: { name: "Google News", home: "https://www.google.com/search?udm=12",
            url: function (q) { return "https://www.google.com/search?q=" + enc(q) + "&udm=12"; } },
    yt:   { name: "YouTube", home: "https://www.youtube.com",
            url: function (q) { return "https://www.youtube.com/results?search_query=" + enc(q); } },
    w:    { name: "Wikipedia", home: "https://en.wikipedia.org",
            url: function (q) { return "https://en.wikipedia.org/w/index.php?search=" + enc(q); } },
    ddg:  { name: "DuckDuckGo", home: "https://duckduckgo.com",
            url: function (q) { return "https://duckduckgo.com/?q=" + enc(q); } },
    bing: { name: "Bing", home: "https://www.bing.com",
            url: function (q) { return "https://www.bing.com/search?q=" + enc(q); } },
    gh:   { name: "GitHub", home: "https://github.com",
            url: function (q) { return "https://github.com/search?q=" + enc(q) + "&type=repositories"; } },
    maps: { name: "Google Maps", home: "https://maps.google.com",
            url: function (q) { return "https://www.google.com/maps/search/" + enc(q); } },
    so:   { name: "Stack Overflow", home: "https://stackoverflow.com",
            url: function (q) { return "https://stackoverflow.com/search?q=" + enc(q); } },
    mdn:  { name: "MDN Web Docs", home: "https://developer.mozilla.org",
            url: function (q) { return "https://developer.mozilla.org/en-US/search?q=" + enc(q); } },
    npm:  { name: "npm", home: "https://www.npmjs.com",
            url: function (q) { return "https://www.npmjs.com/search?q=" + enc(q); } },
    chat: { name: "XTTCHAT", home: "https://chat.xtt.one",
            url: function () { return "https://chat.xtt.one"; } },
    docs: { name: "XTTDOCS", home: "https://docs.xtt.one/index/",
            url: function () { return "https://docs.xtt.one/index/"; } },
    play: { name: "XTTPLAY", home: "https://xtt.one/play/",
            url: function () { return "https://xtt.one/play/"; } },
    dl:   { name: "XTT Download", home: "https://download.xtt.one",
            url: function () { return "https://download.xtt.one"; } },
    xtt:  { name: "XTT", home: "https://xtt.one",
            url: function () { return "https://xtt.one"; } }
  };

  function enc(s) { return encodeURIComponent(String(s)); }

  function parseBang(raw) {
    var q = String(raw || "").trim();
    var m = q.match(/^!([a-z0-9]+)(?:\s+([\s\S]*))?$/i);
    if (!m) return null;
    var key = m[1].toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(BANGS, key)) return null;
    var rest = (m[2] || "").trim();
    return { bang: key, name: BANGS[key].name, query: rest,
             url: rest ? BANGS[key].url(rest) : BANGS[key].home };
  }

  /* Canonical search URL: search.xtt.one/keyword:SEARCHQUERY
     Spaces become "+" for readability; a literal "+" in the query is
     percent-encoded (%2B) so the two never collide. Bangs survive:
     "!yt cats" -> /keyword:!yt+cats. GitHub Pages has no rewrites, so
     404.html routes /keyword:... to the results page, which then
     restores this exact URL with history.replaceState. */
  function keywordUrl(raw) {
    var q = String(raw == null ? "" : raw).trim();
    return "/keyword:" + enc(q).replace(/%20/g, "+");
  }

  /* Parse a /keyword:<query> pathname. Returns the decoded query,
     "" for a bare /keyword:, or null when the path is not a keyword
     route. Tolerates %20 and + spaces, an encoded colon
     (/keyword%3A...), raw slashes inside the query, one trailing
     slash, and malformed percent escapes (kept literal). */
  function parseKeywordPath(pathname) {
    var m = /^\/keyword(?::|%3a)([\s\S]*)$/i.exec(String(pathname || ""));
    if (!m) return null;
    var rest = m[1];
    if (rest.length > 1 && rest.charAt(rest.length - 1) === "/") rest = rest.slice(0, -1);
    var spaced = rest.replace(/\+/g, " ");
    try { return decodeURIComponent(spaced).trim(); }
    catch (e) { return spaced.trim(); }
  }

  /* Query for the results page, from either URL form:
     canonical /keyword:<query>, or legacy /search/?q=<query>. */
  function queryFromLocation(loc) {
    var fromPath = parseKeywordPath(loc && loc.pathname);
    if (fromPath !== null) return fromPath;
    try { return (new URLSearchParams((loc && loc.search) || "").get("q") || "").trim(); }
    catch (e) { return ""; }
  }

  function isLegacySearchPath(pathname) {
    return /^\/search(?:\/index\.html)?\/?$/i.test(String(pathname || ""));
  }

  function googleWebUrl(q) {
    return "https://www.google.com/search?q=" + enc(q) + "&udm=14";
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function safeUrl(u) {
    if (!u) return "";
    var s = String(u).trim();
    if (s.indexOf("//") === 0) s = "https:" + s;
    if (s.indexOf("/") === 0) s = "https://duckduckgo.com" + s; // DDG relative image paths
    return /^https?:\/\//i.test(s) ? s : "";
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
  }

  /* ---------- storage ---------- */
  function readJSON(key, fallback) {
    if (typeof window === "undefined") return fallback;
    try {
      var v = window.localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    if (typeof window === "undefined") return;
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  function loadSettings() {
    var s = readJSON(SETTINGS_KEY, {});
    var out = {};
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      out[k] = Object.prototype.hasOwnProperty.call(s, k) ? s[k] : DEFAULT_SETTINGS[k];
    });
    if (!WALLPAPERS.some(function (w) { return w.id === out.wallpaper; })) out.wallpaper = "violet-void";
    if (!/^#[0-9a-f]{6}$/i.test(out.glowColor)) out.glowColor = DEFAULT_SETTINGS.glowColor;
    out.glowIntensity = clamp(out.glowIntensity, 0, 100, DEFAULT_SETTINGS.glowIntensity);
    out.glassBlur = clamp(out.glassBlur, 0, 32, DEFAULT_SETTINGS.glassBlur);
    out.glassOpacity = clamp(out.glassOpacity, 25, 92, DEFAULT_SETTINGS.glassOpacity);
    if (out.glassStyle !== "liquid") out.glassStyle = "frosted";
    out.bgBlur = clamp(out.bgBlur, 0, 24, DEFAULT_SETTINGS.bgBlur);
    out.brightness = clamp(out.brightness, 55, 135, DEFAULT_SETTINGS.brightness);
    out.saturation = clamp(out.saturation, 40, 200, DEFAULT_SETTINGS.saturation);
    out.vignette = clamp(out.vignette, 0, 100, DEFAULT_SETTINGS.vignette);
    return out;
  }
  function saveSettings(s) { writeJSON(SETTINGS_KEY, s); }

  function applySettings(s) {
    document.body.setAttribute("data-wallpaper", s.wallpaper);
    document.body.classList.toggle("no-shine", !s.shine);
    var preset = WALLPAPERS.filter(function (w) { return w.id === s.wallpaper; })[0] || WALLPAPERS[0];
    var root = document.documentElement.style;
    var glow = clamp(s.glowIntensity, 0, 100, 60) / 100;
    root.setProperty("--wallpaper-bg", wallpaperCss(preset));
    root.setProperty("--glow", s.glowColor);
    root.setProperty("--glow-soft", hexToRgba(s.glowColor, (0.10 + glow * 0.28).toFixed(3)));
    root.setProperty("--glow-border", hexToRgba(s.glowColor, (0.25 + glow * 0.65).toFixed(3)));
    root.setProperty("--glow-shadow",
      "0 0 " + Math.round(10 + glow * 46) + "px " + hexToRgba(s.glowColor, (glow * 0.55).toFixed(3)) +
      ", 0 0 " + Math.round(28 + glow * 110) + "px " + hexToRgba(s.glowColor, (glow * 0.30).toFixed(3)));
    root.setProperty("--glow-shadow-focus",
      "0 0 0 3px " + hexToRgba(s.glowColor, (0.18 + glow * 0.35).toFixed(3)) +
      ", 0 0 " + Math.round(18 + glow * 70) + "px " + hexToRgba(s.glowColor, (0.25 + glow * 0.55).toFixed(3)) +
      ", 0 0 " + Math.round(44 + glow * 150) + "px " + hexToRgba(s.glowColor, (glow * 0.38).toFixed(3)));
    var glassStyle = effectiveGlassStyle(s);
    document.body.setAttribute("data-glass-style", glassStyle);
    document.body.classList.toggle("glass-liquid", glassStyle === "liquid");
    root.setProperty("--glass-blur", clamp(s.glassBlur, 0, 32, 16) + "px");
    root.setProperty("--glass-alpha", (clamp(s.glassOpacity, 25, 92, 58) / 100).toFixed(3));
    root.setProperty("--glass-bg", "rgba(22,22,28," + (clamp(s.glassOpacity, 25, 92, 58) / 100) + ")");
    root.setProperty("--glass-bg-strong", "rgba(16,16,20," + Math.min(.96, clamp(s.glassOpacity, 25, 92, 58) / 100 + .22) + ")");
    root.setProperty("--wallpaper-filter",
      "brightness(" + clamp(s.brightness, 55, 135, 100) + "%) saturate(" +
      clamp(s.saturation, 40, 200, 120) + "%) blur(" + clamp(s.bgBlur, 0, 24, 0) + "px)");
    root.setProperty("--vignette-alpha", (clamp(s.vignette, 0, 100, 35) / 100 * 0.85).toFixed(3));
  }

  function getHistory() {
    var h = readJSON(HISTORY_KEY, []);
    return Array.isArray(h) ? h.filter(function (x) { return typeof x === "string"; }) : [];
  }
  function addHistory(q, settings) {
    if (settings && !settings.saveHistory) return;
    q = String(q || "").trim();
    if (!q || parseBang(q)) return;
    var h = getHistory().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
    h.unshift(q);
    writeJSON(HISTORY_KEY, h.slice(0, 20));
    if (window.XTTExplore57) window.XTTExplore57.record(q);
  }
  function clearHistory() { writeJSON(HISTORY_KEY, []); }

  var DEFAULT_SHORTCUTS = [
    { name: "XTTCHAT", url: "https://chat.xtt.one", mark: "C" },
    { name: "Docs", url: "https://docs.xtt.one/index/", mark: "D" },
    { name: "Play", url: "https://xtt.one/play/", mark: "P" },
    { name: "Download", url: "https://download.xtt.one", mark: "↓" },
    { name: "YouTube @xtt57", url: "https://youtube.com/@xtt57", mark: "▶" },
    { name: "xtt.one", url: "https://xtt.one", mark: "X" }
  ];
  function getCustomShortcuts() {
    var c = readJSON(SHORTCUTS_KEY, []);
    return Array.isArray(c) ? c.filter(function (x) { return x && x.name && safeUrl(x.url); }) : [];
  }
  function saveCustomShortcuts(list) { writeJSON(SHORTCUTS_KEY, list); }

  /* ---------- suggestions: history + bangs + Wikipedia opensearch ---------- */
  function bangSuggestions(q) {
    var needle = q.replace(/^!/, "").toLowerCase();
    return Object.keys(BANGS)
      .filter(function (k) { return k.indexOf(needle) === 0 || BANGS[k].name.toLowerCase().indexOf(needle) !== -1; })
      .slice(0, 6)
      .map(function (k) { return { text: "!" + k + " ", hint: BANGS[k].name, kind: "bang" }; });
  }

  function fetchSuggestions(q, signal) {
    q = String(q || "").trim();
    if (!q) return Promise.resolve([]);
    if (q.charAt(0) === "!" && q.indexOf(" ") === -1) return Promise.resolve(bangSuggestions(q));

    var local = [];
    var lower = q.toLowerCase();
    getHistory().forEach(function (h) {
      if (h.toLowerCase().indexOf(lower) !== -1 && h.toLowerCase() !== lower) {
        local.push({ text: h, hint: "Recent search", kind: "history" });
      }
    });

    var wikiUrl = "https://en.wikipedia.org/w/api.php?action=opensearch&limit=6&namespace=0" +
      "&format=json&origin=*&search=" + enc(q);
    return fetch(wikiUrl, { signal: signal })
      .then(function (r) { if (!r.ok) throw new Error("wiki " + r.status); return r.json(); })
      .then(function (data) {
        var titles = (data && data[1]) || [];
        var descs = (data && data[2]) || [];
        var seen = {};
        var out = [];
        local.concat(titles.map(function (t, i) {
          return { text: t, hint: descs[i] || "Wikipedia", kind: "wiki" };
        })).forEach(function (s) {
          var k = s.text.toLowerCase();
          if (!seen[k]) { seen[k] = 1; out.push(s); }
        });
        return out.slice(0, 8);
      })
      .catch(function () { return local.slice(0, 8); });
  }

  /* ---------- search box behaviour (shared by both pages) ---------- */
  function submitQuery(raw, settings) {
    var q = String(raw || "").trim();
    if (!q) return;
    var bang = parseBang(q);
    if (bang) { window.location.href = bang.url; return; }
    addHistory(q, settings);
    window.location.href = keywordUrl(q);
  }

  function attachSearchBox(opts) {
    var input = opts.input, list = opts.list, settings = opts.settings;
    var items = [], active = -1, timer = null, controller = null;

    function close() {
      items = []; active = -1;
      list.innerHTML = ""; list.hidden = true;
      input.setAttribute("aria-expanded", "false");
    }
    function render() {
      if (!items.length) { close(); return; }
      list.innerHTML = items.map(function (s, i) {
        return '<li role="option" id="sugg-' + i + '" aria-selected="' + (i === active) + '"' +
          ' class="sugg' + (i === active ? " active" : "") + '" data-i="' + i + '">' +
          '<span class="sugg-kind" aria-hidden="true">' +
            (s.kind === "bang" ? "!" : s.kind === "history" ? "↺" : "⌕") + "</span>" +
          '<span class="sugg-main"><span class="sugg-text">' + escapeHtml(s.text) + "</span>" +
          (s.hint ? '<span class="sugg-hint">' + escapeHtml(s.hint) + "</span>" : "") +
          "</span></li>";
      }).join("");
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      if (active >= 0) input.setAttribute("aria-activedescendant", "sugg-" + active);
      else input.removeAttribute("aria-activedescendant");
      Array.prototype.forEach.call(list.children, function (li) {
        li.addEventListener("mousedown", function (ev) {
          ev.preventDefault();
          choose(items[Number(li.getAttribute("data-i"))]);
        });
      });
    }
    function choose(s) {
      if (!s) return;
      if (s.kind === "bang") { input.value = s.text; close(); input.focus(); return; }
      input.value = s.text;
      close();
      submitQuery(s.text, settings);
    }
    function schedule() {
      window.clearTimeout(timer);
      if (!settings.suggestions) { close(); return; }
      var q = input.value.trim();
      if (q.length < 1) { close(); return; }
      timer = window.setTimeout(function () {
        if (controller) controller.abort();
        controller = ("AbortController" in window) ? new AbortController() : null;
        fetchSuggestions(q, controller && controller.signal).then(function (res) {
          if (input.value.trim() !== q) return; // stale
          items = res; active = -1; render();
        });
      }, 160);
    }

    input.addEventListener("input", schedule);
    input.addEventListener("focus", schedule);
    input.addEventListener("blur", function () { window.setTimeout(close, 120); });
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowDown" && items.length) {
        ev.preventDefault(); active = (active + 1) % items.length; render();
      } else if (ev.key === "ArrowUp" && items.length) {
        ev.preventDefault(); active = (active - 1 + items.length) % items.length; render();
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        if (active >= 0 && items[active]) choose(items[active]);
        else { close(); submitQuery(input.value, settings); }
      } else if (ev.key === "Escape") {
        if (!list.hidden) { close(); } else { input.blur(); }
      }
    });
    return { close: close };
  }

  /* ---------- settings + bang-help modal (injected, shared) ---------- */
  function openModal(settings, onChange) {
    closeModal();
    var wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.id = "xtt-modal";
    var bangRows = Object.keys(BANGS).map(function (k) {
      return '<button type="button" class="bang-chip" data-bang="!' + k + ' ">' +
        "<strong>!" + k + "</strong><span>" + escapeHtml(BANGS[k].name) + "</span></button>";
    }).join("");
    var wpRows = WALLPAPERS.map(function (w) {
      return '<button type="button" class="wp-swatch' +
        (settings.wallpaper === w.id ? " selected" : "") + '" data-wp="' + w.id + '"' +
        ' style="background:' + wallpaperCss(w) + '"' +
        ' aria-pressed="' + (settings.wallpaper === w.id) + '">' +
        "<span>" + escapeHtml(w.name) + "</span></button>";
    }).join("");
    var glowRows = GLOW_SWATCHES.map(function (c) {
      return '<button type="button" class="glow-swatch' +
        (settings.glowColor.toLowerCase() === c ? " selected" : "") +
        '" data-glow="' + c + '" style="background:' + c +
        ';box-shadow:0 0 14px ' + hexToRgba(c, .8) + '" aria-label="Glow color ' + c + '"></button>';
    }).join("");

    function glassStylePicker() {
      var iphone = isIPhone();
      var current = effectiveGlassStyle(settings);
      function option(value, label, desc, disabled) {
        return '<label class="glass-style-option' + (disabled ? " disabled" : "") + '">' +
          '<input type="radio" name="xtt-glass-style" data-glass-style="' + value + '"' +
          (current === value ? " checked" : "") + (disabled ? " disabled" : "") + ">" +
          "<span><strong>" + label + "</strong><small>" + desc + "</small></span></label>";
      }
      return '<div class="glass-style-row"><span><strong>Search-bar glass</strong>' +
        "<small>White frosted glass, or Liquid Glass on iPhone.</small></span>" +
        '<div class="glass-style-options" role="radiogroup" aria-label="Search-bar glass style">' +
        option("frosted", "Frosted Glass", "White, soft blur", false) +
        option("liquid", "Liquid Glass",
          iphone ? "Translucent, specular, refractive" : "Only available on iPhone",
          !iphone) +
        "</div>" +
        (iphone ? "" : '<p class="glass-style-note">Liquid Glass is only available on iPhone.</p>') +
        "</div>";
    }

    function slider(key, label, min, max, unit) {
      return '<div class="slider-row"><label for="rng-' + key + '"><strong>' + label + "</strong>" +
        '<output data-out="' + key + '">' + settings[key] + unit + "</output></label>" +
        '<input type="range" id="rng-' + key + '" data-range="' + key + '" data-unit="' + unit +
        '" min="' + min + '" max="' + max + '" step="1" value="' + settings[key] + '"></div>';
    }

    function toggle(key, label, desc) {
      return '<label class="setting-row"><span><strong>' + label + "</strong>" +
        (desc ? "<small>" + desc + "</small>" : "") + "</span>" +
        '<input type="checkbox" data-setting="' + key + '"' + (settings[key] ? " checked" : "") + "></label>";
    }

    wrap.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="XTT Search settings">' +
      '<div class="modal-head"><h2>Settings</h2>' +
      '<button type="button" class="icon-btn" data-close aria-label="Close settings">✕</button></div>' +
      '<div class="modal-body">' +
      "<h3>Background — plain solids &amp; gradients</h3><div class=\"wp-grid\">" + wpRows + "</div>" +
      "<h3>Look editor</h3>" +
      '<p class="modal-note">Everything updates live behind this panel and is saved in this browser.</p>' +
      glassStylePicker() +
      '<div class="glow-row"><span><strong>Search-bar glow color</strong>' +
      "<small>Pick a swatch or any color. The frosted-glass bar glows with it.</small></span>" +
      '<input type="color" data-glow-color value="' + settings.glowColor + '" aria-label="Custom glow color"></div>' +
      '<div class="glow-grid">' + glowRows + "</div>" +
      slider("glowIntensity", "Glow intensity", 0, 100, "%") +
      slider("glassBlur", "Frosted-glass blur", 0, 32, "px") +
      slider("glassOpacity", "Frosted-glass opacity", 25, 92, "%") +
      slider("bgBlur", "Wallpaper blur", 0, 24, "px") +
      slider("brightness", "Wallpaper brightness", 55, 135, "%") +
      slider("saturation", "Wallpaper saturation", 40, 200, "%") +
      slider("vignette", "Vignette", 0, 100, "%") +
      '<div class="setting-actions">' +
      '<button type="button" class="btn ghost" data-reset-look>Reset look</button></div>' +
      "<h3>Search</h3>" +
      toggle("suggestions", "Suggestions", "From your recent searches and Wikipedia. Nothing is sent to XTT.") +
      toggle("saveHistory", "Save recent searches", "Stored in this browser. Anonymized topics power explore57 on xtt.one.") +
      toggle("openInNewTab", "Open results in a new tab", "") +
      '<div class="setting-actions">' +
      '<button type="button" class="btn ghost" data-clear-history>Clear recent searches</button></div>' +
      "<h3>Bang shortcuts</h3>" +
      '<p class="modal-note">Type a bang before your query, e.g. <code>!yt lofi</code> or ' +
      "<code>!g xtt.one</code>. Tap one to start typing it.</p>" +
      '<div class="bang-grid">' + bangRows + "</div>" +
      '<p class="modal-note">XTT Search is free forever. No sponsored results, ever. ' +
      "Settings live in this browser only.</p>" +
      "</div></div>";

    document.body.appendChild(wrap);
    document.body.classList.add("modal-open");

    function changed() { saveSettings(settings); applySettings(settings); if (onChange) onChange(settings); }

    wrap.addEventListener("mousedown", function (ev) { if (ev.target === wrap) closeModal(); });
    wrap.querySelector("[data-close]").addEventListener("click", closeModal);
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-wp]"), function (btn) {
      btn.addEventListener("click", function () {
        settings.wallpaper = btn.getAttribute("data-wp");
        Array.prototype.forEach.call(wrap.querySelectorAll("[data-wp]"), function (b) {
          var on = b === btn;
          b.classList.toggle("selected", on);
          b.setAttribute("aria-pressed", String(on));
        });
        changed();
      });
    });
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-setting]"), function (box) {
      box.addEventListener("change", function () {
        settings[box.getAttribute("data-setting")] = box.checked;
        changed();
      });
    });
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-glass-style]"), function (radio) {
      radio.addEventListener("change", function () {
        var value = radio.getAttribute("data-glass-style");
        if (value === "liquid" && !isIPhone()) return; /* iPhone only */
        settings.glassStyle = value;
        changed();
      });
    });
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-range]"), function (range) {
      range.addEventListener("input", function () {
        var key = range.getAttribute("data-range");
        settings[key] = Number(range.value);
        var out = wrap.querySelector('[data-out="' + key + '"]');
        if (out) out.textContent = range.value + range.getAttribute("data-unit");
        changed();
      });
    });
    function setGlow(color) {
      settings.glowColor = color;
      var picker = wrap.querySelector("[data-glow-color]");
      if (picker) picker.value = color;
      Array.prototype.forEach.call(wrap.querySelectorAll("[data-glow]"), function (b) {
        b.classList.toggle("selected", b.getAttribute("data-glow") === color.toLowerCase());
      });
      changed();
    }
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-glow]"), function (btn) {
      btn.addEventListener("click", function () { setGlow(btn.getAttribute("data-glow")); });
    });
    wrap.querySelector("[data-glow-color]").addEventListener("input", function () {
      setGlow(this.value);
    });
    wrap.querySelector("[data-reset-look]").addEventListener("click", function () {
      ["wallpaper", "glowColor", "glowIntensity", "glassBlur", "glassOpacity", "glassStyle",
       "bgBlur", "brightness", "saturation", "vignette"].forEach(function (k) {
        settings[k] = DEFAULT_SETTINGS[k];
      });
      changed();
      openModal(settings, onChange); /* re-render editor with reset values */
    });
    wrap.querySelector("[data-clear-history]").addEventListener("click", function () {
      clearHistory();
      document.dispatchEvent(new CustomEvent("xtt:history-cleared"));
      this.textContent = "Cleared";
      var btn = this;
      window.setTimeout(function () { btn.textContent = "Clear recent searches"; }, 1400);
    });
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-bang]"), function (btn) {
      btn.addEventListener("click", function () {
        closeModal();
        var input = document.querySelector("[data-search-input]");
        if (input) { input.value = btn.getAttribute("data-bang"); input.focus(); }
      });
    });
    var closeBtn = wrap.querySelector("[data-close]");
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    var m = document.getElementById("xtt-modal");
    if (m) m.remove();
    document.body.classList.remove("modal-open");
  }

  if (typeof document !== "undefined") document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") closeModal();
    if (ev.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)) {
      var input = document.querySelector("[data-search-input]");
      if (input) { ev.preventDefault(); input.focus(); input.select(); }
    }
  });

  var api = {
    BANGS: BANGS, WALLPAPERS: WALLPAPERS, GLOW_SWATCHES: GLOW_SWATCHES,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS, wallpaperCss: wallpaperCss, hexToRgba: hexToRgba, clamp: clamp,
    isIPhone: isIPhone, effectiveGlassStyle: effectiveGlassStyle,
    DEFAULT_SHORTCUTS: DEFAULT_SHORTCUTS,
    parseBang: parseBang, keywordUrl: keywordUrl,
    parseKeywordPath: parseKeywordPath, queryFromLocation: queryFromLocation,
    isLegacySearchPath: isLegacySearchPath, googleWebUrl: googleWebUrl, escapeHtml: escapeHtml,
    safeUrl: safeUrl, hostOf: hostOf, enc: enc,
    loadSettings: loadSettings, saveSettings: saveSettings, applySettings: applySettings,
    getHistory: getHistory, addHistory: addHistory, clearHistory: clearHistory,
    getCustomShortcuts: getCustomShortcuts, saveCustomShortcuts: saveCustomShortcuts,
    fetchSuggestions: fetchSuggestions, submitQuery: submitQuery,
    attachSearchBox: attachSearchBox, openModal: openModal, closeModal: closeModal
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.XTTSearch = api;
})();
