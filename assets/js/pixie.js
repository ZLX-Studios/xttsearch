/* Pixie — the little AI-ish helper inside XTT Search.
   Honest by design: Pixie is NOT a big LLM and has no backend or API
   keys. She reads DuckDuckGo Instant Answers + Wikipedia live in your
   browser, plus a few local tricks (calculator, unit conversion,
   dates, definitions), then rephrases what she found with sources. */
(function () {
  "use strict";

  /* ---------- avatar: inline SVG fairy / pixel sparkle, no emoji ---------- */
  function avatarSvg(size) {
    size = size || 56;
    return '<svg class="pixie-avatar" width="' + size + '" height="' + size +
      '" viewBox="0 0 64 64" role="img" aria-label="Pixie" focusable="false">' +
      '<defs><linearGradient id="pixie-g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#f0abfc"/><stop offset=".55" stop-color="#a855f7"/>' +
      '<stop offset="1" stop-color="#38bdf8"/></linearGradient></defs>' +
      /* wings */
      '<g class="pixie-wings" fill="rgba(196,181,253,.75)">' +
      '<path d="M30 30 C14 12 4 16 8 28 C11 37 24 36 30 34 Z"/>' +
      '<path d="M34 30 C50 12 60 16 56 28 C53 37 40 36 34 34 Z"/>' +
      '<path d="M30 36 C18 34 12 42 17 48 C21 52 28 46 30 40 Z" opacity=".65"/>' +
      '<path d="M34 36 C46 34 52 42 47 48 C43 52 36 46 34 40 Z" opacity=".65"/></g>' +
      /* pixel sparkles */
      '<g class="pixie-sparkles" fill="#fde68a">' +
      '<rect x="6" y="8" width="4" height="4"/><rect x="54" y="6" width="3" height="3"/>' +
      '<rect x="50" y="50" width="4" height="4"/><rect x="10" y="52" width="3" height="3"/>' +
      '<path d="M14 20 l1.6 3.4 L19 25 l-3.4 1.6 L14 30 l-1.6-3.4 L9 25 l3.4-1.6 Z"/>' +
      '<path d="M52 22 l1.2 2.6 2.6 1.2-2.6 1.2L52 30l-1.2-2.6-2.6-1.2 2.6-1.2Z"/></g>' +
      /* body + head */
      '<path d="M32 34 L25 54 Q32 58 39 54 Z" fill="url(#pixie-g)"/>' +
      '<circle cx="32" cy="26" r="9" fill="#ffe4ec"/>' +
      '<path d="M23 25 Q24 15 32 15 Q41 15 41 26 Q37 20 32 21 Q27 20 23 25Z" fill="#7c3aed"/>' +
      '<circle cx="28.6" cy="27" r="1.5" fill="#191919"/><circle cx="35.4" cy="27" r="1.5" fill="#191919"/>' +
      '<path d="M29 31 Q32 33.4 35 31" stroke="#be185d" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="25.5" cy="30" r="2" fill="rgba(244,114,182,.55)"/>' +
      '<circle cx="38.5" cy="30" r="2" fill="rgba(244,114,182,.55)"/>' +
      /* wand */
      '<g class="pixie-wand"><line x1="39" y1="40" x2="50" y2="28" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M51 20 l1.8 3.9 3.9 1.8-3.9 1.8L51 31.4l-1.8-3.9-3.9-1.8 3.9-1.8Z" fill="#fde68a"/></g>' +
      "</svg>";
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function hashCode(s) {
    var h = 0, i;
    s = String(s || "");
    for (i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }
  function pick(list, seed) { return list[hashCode(seed) % list.length]; }
  function fmt(n) {
    if (!isFinite(n)) return String(n);
    if (Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 1e-9)) return n.toExponential(6).replace(/\.?0+e/, "e");
    var r = Math.round(n * 1e10) / 1e10;
    return r.toLocaleString("en-US", { maximumFractionDigits: 10 });
  }

  /* ---------- calculator: safe recursive-descent parser, no eval ---------- */
  function tokenize(expr) {
    var tokens = [], i = 0, c;
    expr = String(expr).toLowerCase()
      .replace(/,/g, "").replace(/×/g, "*").replace(/÷/g, "/")
      .replace(/\btimes\b/g, "*").replace(/\bdivided by\b/g, "/")
      .replace(/\bplus\b/g, "+").replace(/\bminus\b/g, "-")
      .replace(/\bsquared\b/g, "^2").replace(/\bcubed\b/g, "^3");
    while (i < expr.length) {
      c = expr.charAt(i);
      if (c === " " || c === "\t") { i++; continue; }
      if (/[0-9.]/.test(c)) {
        var num = "";
        while (i < expr.length && /[0-9.]/.test(expr.charAt(i))) num += expr.charAt(i++);
        if ((num.match(/\./g) || []).length > 1) return null;
        tokens.push({ t: "num", v: parseFloat(num) });
        continue;
      }
      if (/[a-z]/.test(c)) {
        var word = "";
        while (i < expr.length && /[a-z]/.test(expr.charAt(i))) word += expr.charAt(i++);
        tokens.push({ t: "name", v: word });
        continue;
      }
      if ("+-*/%^()!".indexOf(c) !== -1) { tokens.push({ t: c }); i++; continue; }
      return null;
    }
    return tokens;
  }

  function evaluate(expr) {
    var tokens = tokenize(expr);
    if (!tokens || !tokens.length) return null;
    var pos = 0;
    function peek() { return tokens[pos]; }
    function next() { return tokens[pos++]; }
    function parseExpr() {
      var v = parseTerm();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        var op = next().t, rhs = parseTerm();
        if (rhs === null) return null;
        v = op === "+" ? v + rhs : v - rhs;
      }
      return v;
    }
    function parseTerm() {
      var v = parsePower();
      while (peek() && (peek().t === "*" || peek().t === "/" || peek().t === "%")) {
        var op = next().t, rhs = parsePower();
        if (rhs === null) return null;
        v = op === "*" ? v * rhs : op === "/" ? v / rhs : v % rhs;
      }
      return v;
    }
    function parsePower() {
      var v = parseUnary();
      if (peek() && peek().t === "^") {
        next();
        var rhs = parsePower();
        if (rhs === null) return null;
        v = Math.pow(v, rhs);
      }
      return v;
    }
    function parseUnary() {
      if (peek() && peek().t === "-") { next(); var v = parseUnary(); return v === null ? null : -v; }
      if (peek() && peek().t === "+") { next(); return parseUnary(); }
      return parsePostfix();
    }
    function parsePostfix() {
      var v = parseAtom();
      while (peek() && peek().t === "!") {
        next();
        if (v === null || v < 0 || Math.floor(v) !== v || v > 170) return null;
        var f = 1; for (var i = 2; i <= v; i++) f *= i;
        v = f;
      }
      return v;
    }
    function parseAtom() {
      var tk = next();
      if (!tk) return null;
      if (tk.t === "num") return tk.v;
      if (tk.t === "(") {
        var v = parseExpr();
        if (!peek() || peek().t !== ")") return null;
        next(); return v;
      }
      if (tk.t === "name") {
        if (tk.v === "pi") return Math.PI;
        if (tk.v === "e") return Math.E;
        if (tk.v === "tau") return Math.PI * 2;
        var fns = { sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos,
                    tan: Math.tan, log: Math.log10, ln: Math.log, round: Math.round,
                    floor: Math.floor, ceil: Math.ceil };
        if (fns[tk.v] && peek() && peek().t === "(") {
          next();
          var arg = parseExpr();
          if (arg === null || !peek() || peek().t !== ")") return null;
          next(); return fns[tk.v](arg);
        }
        return null;
      }
      return null;
    }
    var result = parseExpr();
    if (result === null || pos !== tokens.length || typeof result !== "number" || isNaN(result)) return null;
    return result;
  }

  function tryCalculator(q) {
    var s = String(q || "").trim().replace(/\?+$/, "");
    var m = s.match(/^what(?:'s| is)\s+(.+)$/i) || s.match(/^calculate\s+(.+)$/i) ||
            s.match(/^calc\s+(.+)$/i) || s.match(/^(.+?)\s*=\s*\??$/);
    var expr = (m ? m[1] : s).trim();
    var pct = expr.match(/^([\d.]+)\s*%\s+of\s+(.+)$/i);
    if (pct) {
      var base = evaluate(pct[2]);
      if (base !== null) {
        return { kind: "calculator", headline: fmt(parseFloat(pct[1]) / 100 * base),
          text: pct[1] + "% of " + fmt(base) + " is " + fmt(parseFloat(pct[1]) / 100 * base) + ".",
          followups: ["what is " + pct[1] + "% of " + fmt(base * 2), "what is " + (100 - parseFloat(pct[1])) + "% of " + fmt(base)] };
      }
      return null;
    }
    /* only treat as math if it actually looks like math */
    if (!/\d/.test(expr) || !/[+\-*/%^!()]|\b(sqrt|times|plus|minus|divided|squared|cubed)\b/i.test(expr)) return null;
    if (/[a-z]{3,}/i.test(expr.replace(/\b(sqrt|abs|sin|cos|tan|log|ln|round|floor|ceil|times|plus|minus|divided by|squared|cubed|pi|tau)\b/gi, ""))) return null;
    var v = evaluate(expr);
    if (v === null) return null;
    return { kind: "calculator", headline: fmt(v),
      text: expr + " = " + fmt(v) + ".",
      followups: ["(" + expr + ") * 2", "sqrt(" + fmt(Math.abs(v)) + ")"] };
  }

  /* ---------- unit conversion ---------- */
  var UNITS = {
    /* length -> metres */ mm: ["length", .001], cm: ["length", .01], m: ["length", 1],
    km: ["length", 1000], inch: ["length", .0254], inches: ["length", .0254], in: ["length", .0254],
    ft: ["length", .3048], feet: ["length", .3048], foot: ["length", .3048],
    yd: ["length", .9144], yards: ["length", .9144], mi: ["length", 1609.344], miles: ["length", 1609.344],
    /* mass -> grams */ mg: ["mass", .001], g: ["mass", 1], kg: ["mass", 1000],
    oz: ["mass", 28.349523125], lb: ["mass", 453.59237], lbs: ["mass", 453.59237],
    pounds: ["mass", 453.59237], tonnes: ["mass", 1e6], tons: ["mass", 907184.74],
    /* volume -> litres */ ml: ["volume", .001], l: ["volume", 1], litres: ["volume", 1],
    liters: ["volume", 1], gallon: ["volume", 3.785411784], gallons: ["volume", 3.785411784],
    cup: ["volume", .2365882365], cups: ["volume", .2365882365],
    /* time -> seconds */ ms: ["time", .001], seconds: ["time", 1], sec: ["time", 1],
    minutes: ["time", 60], min: ["time", 60], hours: ["time", 3600], hr: ["time", 3600],
    days: ["time", 86400], weeks: ["time", 604800], years: ["time", 31557600],
    /* data -> bytes */ bytes: ["data", 1], kb: ["data", 1024], mb: ["data", 1048576],
    gb: ["data", 1073741824], tb: ["data", 1099511627776],
    /* speed -> m/s */ kmh: ["speed", 1 / 3.6], mph: ["speed", .44704]
  };
  function tryConversion(q) {
    var s = String(q || "").trim().replace(/\?+$/, "");
    var temp = s.match(/^(-?[\d.]+)\s*(?:°\s*)?([cf])\s+(?:in|to)\s+(?:°\s*)?([cf])$/i) ||
               s.match(/^(?:convert\s+)?(-?[\d.]+)\s*(?:degrees?\s+)?(celsius|fahrenheit)\s+(?:in|to)\s+(?:degrees?\s+)?(celsius|fahrenheit)$/i);
    if (temp) {
      var val = parseFloat(temp[1]);
      var from = temp[2].charAt(0).toLowerCase(), to = temp[3].charAt(0).toLowerCase();
      var out = from === to ? val : from === "c" ? val * 9 / 5 + 32 : (val - 32) * 5 / 9;
      return { kind: "conversion", headline: fmt(out) + " °" + to.toUpperCase(),
        text: fmt(val) + " °" + from.toUpperCase() + " is " + fmt(out) + " °" + to.toUpperCase() + ".",
        followups: [fmt(out) + " " + to + " in " + from, "0 c in f"] };
    }
    var m = s.match(/^(?:convert\s+)?(-?[\d.,]+)\s*([a-z/]+)\s+(?:in|to)\s+([a-z/]+)$/i) ||
            s.match(/^how many\s+([a-z/]+)\s+(?:are\s+)?in\s+(-?[\d.,]+)\s*([a-z/]+)$/i);
    if (!m) return null;
    var amount, fromU, toU;
    if (/^how many/i.test(s)) { toU = m[1].toLowerCase(); amount = parseFloat(m[2].replace(/,/g, "")); fromU = m[3].toLowerCase(); }
    else { amount = parseFloat(m[1].replace(/,/g, "")); fromU = m[2].toLowerCase(); toU = m[3].toLowerCase(); }
    fromU = fromU.replace("km/h", "kmh"); toU = toU.replace("km/h", "kmh");
    var a = UNITS[fromU], b = UNITS[toU];
    if (!a || !b || a[0] !== b[0] || !isFinite(amount)) return null;
    var result = amount * a[1] / b[1];
    return { kind: "conversion", headline: fmt(result) + " " + toU,
      text: fmt(amount) + " " + fromU + " is " + fmt(result) + " " + toU + ".",
      followups: [fmt(result) + " " + toU + " in " + fromU, fmt(amount * 2) + " " + fromU + " in " + toU] };
  }

  /* ---------- dates ---------- */
  var MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6,
                 august: 7, september: 8, october: 9, november: 10, december: 11,
                 jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  function parseDateText(s) {
    s = String(s || "").trim().replace(/[?.,]+$/, "");
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i) || s.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i);
    if (m) {
      var day = /^\d/.test(m[1]) ? +m[1] : +m[2];
      var mon = MONTHS[(/^\d/.test(m[1]) ? m[2] : m[1]).toLowerCase()];
      if (mon === undefined) return null;
      return new Date(+m[3], mon, day);
    }
    return null;
  }
  function dateLabel(d) {
    return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function tryDate(q, now) {
    now = now || new Date();
    var s = String(q || "").trim().replace(/\?+$/, "").toLowerCase();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (/^(what(?:'s| is) )?(the )?(date|day)( is it)?( today)?$/.test(s) || s === "today" || s === "what day is today") {
      return { kind: "date", headline: dateLabel(today), text: "Today is " + dateLabel(today) + ".",
        followups: ["what day is tomorrow", "days until 1 january " + (today.getFullYear() + 1)] };
    }
    if (/tomorrow/.test(s) && /^(what|when)/.test(s) || s === "tomorrow") {
      var tom = new Date(today); tom.setDate(tom.getDate() + 1);
      return { kind: "date", headline: dateLabel(tom), text: "Tomorrow is " + dateLabel(tom) + ".",
        followups: ["what day is today", "days until " + tom.getFullYear() + "-12-31"] };
    }
    var m = s.match(/^(?:how many )?days (until|to|since|from) (.+)$/) ||
            s.match(/^days (until|since) (.+)$/);
    if (m) {
      var target = parseDateText(m[2]);
      if (!target) return null;
      var diff = Math.round((target - today) / 86400000);
      var n = Math.abs(diff);
      var word = n === 1 ? "day" : "days";
      var text = diff === 0 ? "That is today — " + dateLabel(target) + "."
        : diff > 0 ? n + " " + word + " until " + dateLabel(target) + "."
        : n + " " + word + " since " + dateLabel(target) + ".";
      return { kind: "date", headline: n + " " + word, text: text,
        followups: ["what day is today", "days until 31 december " + today.getFullYear()] };
    }
    m = s.match(/^what day (?:of the week )?(?:is|was) (.+)$/);
    if (m) {
      var d = parseDateText(m[1]);
      if (!d) return null;
      return { kind: "date", headline: dateLabel(d), text: dateLabel(d) + " — that is the day.",
        followups: ["days until " + m[1], "what day is today"] };
    }
    return null;
  }

  /* ---------- definition / topic heuristics ---------- */
  function definitionTopic(q) {
    var s = String(q || "").trim().replace(/\?+$/, "");
    var m = s.match(/^(?:define|definition of|meaning of)\s+(.+)$/i) ||
            s.match(/^what does\s+(.+?)\s+mean$/i) ||
            s.match(/^what is the meaning of\s+(.+)$/i);
    return m ? m[1].trim().replace(/^["“]|["”]$/g, "") : null;
  }

  function localAnswer(q, now) {
    return tryCalculator(q) || tryConversion(q) || tryDate(q, now);
  }

  /* ---------- compose Pixie's answer from live sources ---------- */
  var OPENERS = [
    "Ooh, good one. ", "Let me sprinkle some facts on that. ", "Found it — ",
    "Pixie dust applied. ", "Okay, here's the sparkly version: ", "Dug this up for you: "
  ];
  function firstSentences(text, maxChars) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    if (text.length <= maxChars) return text;
    var cut = text.slice(0, maxChars);
    var end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    return (end > 80 ? cut.slice(0, end + 1) : cut.trim() + "…");
  }

  /* ddg: DuckDuckGo Instant Answer JSON (or null).
     wiki: top Wikipedia page {title, extract, fullurl} (or null). */
  function composeAnswer(q, ddg, wiki) {
    var local = localAnswer(q);
    var topic = definitionTopic(q);
    var sources = [], followups = [], headline = "", body = "", kind = "answer";

    if (local) {
      kind = local.kind; headline = local.headline; body = local.text;
      followups = local.followups || [];
      sources.push({ label: "Pixie's local " + (kind === "date" ? "calendar" : kind), url: "" });
    } else if (ddg && (ddg.Answer || "").trim()) {
      headline = ddg.Answer.trim();
      body = (ddg.AbstractText || "").trim();
      sources.push({ label: "DuckDuckGo Instant Answer", url: "https://duckduckgo.com/?q=" + encodeURIComponent(q) });
      if (ddg.AbstractURL) sources.push({ label: ddg.AbstractSource || "Source", url: ddg.AbstractURL });
    } else if (ddg && (ddg.Definition || "").trim()) {
      kind = "definition";
      headline = (topic || ddg.Heading || q) + " — " + ddg.Definition.trim();
      body = (ddg.AbstractText || "").trim();
      sources.push({ label: ddg.DefinitionSource || "DuckDuckGo definition", url: ddg.DefinitionURL || "" });
    } else if (ddg && (ddg.AbstractText || "").trim()) {
      headline = ddg.Heading || q;
      body = ddg.AbstractText.trim();
      if (ddg.AbstractURL) sources.push({ label: ddg.AbstractSource || "Source", url: ddg.AbstractURL });
      sources.push({ label: "DuckDuckGo Instant Answer", url: "https://duckduckgo.com/?q=" + encodeURIComponent(q) });
    } else if (wiki && (wiki.extract || "").trim()) {
      headline = wiki.title || q;
      body = wiki.extract.trim();
      sources.push({ label: "Wikipedia — " + (wiki.title || q), url: wiki.fullurl || "" });
    }

    if (!headline && !body) {
      return { found: false, kind: "none", headline: "",
        text: "Hmm, my sources came up empty for “" + q + "”. No sparkles were harmed — " +
              "try fewer words, or peek at the full-web links below and I'll cheer you on.",
        sources: [], followups: [q + " explained", "what is " + q] };
    }

    /* Wikipedia enriches a DDG answer when they are about the same thing */
    if (!local && wiki && (wiki.extract || "").trim() &&
        sources.every(function (s) { return s.label.indexOf("Wikipedia") !== 0; }) &&
        body.indexOf(wiki.extract.trim().slice(0, 40)) === -1) {
      sources.push({ label: "Wikipedia — " + wiki.title, url: wiki.fullurl || "" });
      if (!body) body = wiki.extract.trim();
    }

    body = firstSentences(body, 460);
    var subject = topic || (ddg && ddg.Heading) || (wiki && wiki.title) || q;
    if (!followups.length) {
      followups = kind === "definition"
        ? [subject + " in a sentence", subject + " synonyms", "examples of " + subject]
        : ["what is " + subject, subject + " history", subject + " examples"];
    }
    var text = (local ? "" : pick(OPENERS, q)) +
      (headline && body && headline !== body ? headline + " " + body : (body || headline));
    return { found: true, kind: kind, headline: headline, text: text,
             sources: sources, followups: followups.slice(0, 3) };
  }

  /* ---------- rendering ---------- */
  var FINE_PRINT = "Pixie is not a big LLM — she reads sources live in your browser " +
    "(DuckDuckGo + Wikipedia, plus her own calculator/calendar tricks). No API keys, " +
    "no backend, nothing sent to XTT. Always check the sources for important stuff.";

  function cardHtml(state) {
    /* state: "thinking" | composed answer object */
    var inner;
    if (state === "thinking") {
      inner = '<p class="pixie-status" aria-live="polite">Pixie is reading her sources' +
        '<span class="pixie-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></p>';
    } else {
      inner = '<p class="pixie-text" data-pixie-text aria-live="polite"></p>' +
        (state.sources && state.sources.length
          ? '<p class="pixie-sources">Sources: ' + state.sources.map(function (s) {
              return s.url
                ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + " ↗</a>"
                : "<span>" + esc(s.label) + "</span>";
            }).join(" · ") + "</p>"
          : "") +
        (state.followups && state.followups.length
          ? '<div class="pixie-chips" aria-label="Ask Pixie next">' +
            state.followups.map(function (f) {
              return '<button type="button" class="pixie-chip" data-pixie-followup="' + esc(f) + '">' +
                esc(f) + "</button>";
            }).join("") + "</div>"
          : "");
    }
    return '<article class="card pixie-card">' +
      '<div class="pixie-head">' + avatarSvg(58) +
      '<div><p class="pixie-name">Pixie <span class="badge">XTT Search AI</span></p>' +
      '<p class="pixie-tag">Tiny fairy, live sources, zero sponsored nonsense.</p></div></div>' +
      inner +
      '<p class="pixie-fine">' + esc(FINE_PRINT) + "</p></article>";
  }

  /* Typing animation: word-by-word, cancellable, reduced-motion safe. */
  var typeToken = 0;
  function typeText(el, text, opts) {
    opts = opts || {};
    var token = ++typeToken;
    var reduced = opts.reducedMotion ||
      (typeof window !== "undefined" && window.matchMedia &&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduced || typeof window === "undefined") { el.textContent = text; return token; }
    var words = String(text).split(/(\s+)/);
    var i = 0;
    el.textContent = "";
    el.classList.add("pixie-typing");
    (function step() {
      if (token !== typeToken) return;
      if (i >= words.length) { el.classList.remove("pixie-typing"); return; }
      el.textContent += words[i++];
      window.setTimeout(step, 26);
    })();
    return token;
  }
  function stopTyping() { typeToken++; }

  /* ---------- new-tab greeting ---------- */
  var GREETINGS = [
    "Hi, I'm Pixie! Ask me maths, meanings, dates — or anything, really.",
    "Pixie here. I read DuckDuckGo and Wikipedia live, then explain it sparkly.",
    "Psst. Try asking me what 15% of 200 is. I love that one.",
    "No sponsored results, no giant robot brain — just me and my sources.",
    "Give me a word and I'll define it. Give me numbers and I'll crunch them."
  ];
  function greetingFor(date) {
    date = date || new Date();
    var h = date.getHours();
    var when = h < 5 ? "Still up? " : h < 12 ? "Morning! " : h < 18 ? "Afternoon! " : "Evening! ";
    return when + pick(GREETINGS, date.toDateString() + h);
  }
  var EXAMPLES = ["15% of 200", "define serendipity", "100 km in miles", "what is Paper Clash"];
  function greetingHtml(date) {
    return '<section class="pixie-greeting" data-pixie-greeting aria-label="Pixie greeting">' +
      avatarSvg(64) +
      '<div class="pixie-bubble"><p class="pixie-name">Pixie</p>' +
      "<p>" + esc(greetingFor(date)) + "</p>" +
      '<div class="pixie-chips">' + EXAMPLES.map(function (e) {
        return '<button type="button" class="pixie-chip" data-pixie-example="' + esc(e) + '">' +
          esc(e) + "</button>";
      }).join("") + "</div>" +
      '<p class="pixie-fine">' + esc(FINE_PRINT) + "</p></div></section>";
  }

  var api = {
    avatarSvg: avatarSvg, evaluate: evaluate, tryCalculator: tryCalculator,
    tryConversion: tryConversion, tryDate: tryDate, parseDateText: parseDateText,
    definitionTopic: definitionTopic, localAnswer: localAnswer,
    composeAnswer: composeAnswer, cardHtml: cardHtml, typeText: typeText,
    stopTyping: stopTyping, greetingFor: greetingFor, greetingHtml: greetingHtml,
    EXAMPLES: EXAMPLES, FINE_PRINT: FINE_PRINT, fmt: fmt
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.XTTPixie = api;
})();
