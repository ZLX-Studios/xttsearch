/* Pixie — the little AI-ish helper inside XTT Search.
   Honest by design: Pixie is NOT a big LLM and has no backend or API
   keys. She knows XTT's own products from a built-in knowledge base
   (checked first, so Paper Clash is never confused with The Clash),
   reads DuckDuckGo Instant Answers + Wikipedia live in your browser,
   plus a few local tricks (calculator, unit conversion, dates,
   definitions), then rephrases what she found with sources. */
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

  /* ---------- follow-up chip hygiene ----------
     Chips must be fixed, sane questions: never grow the query by
     appending words like "explained" (that looped forever:
     "xyzzy explained" -> "xyzzy explained explained" -> ...),
     never repeat, and never be absurdly long. */
  var MAX_CHIP_LEN = 64;
  var MAX_QUERY_DISPLAY = 80;
  function collapseWs(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function truncateDisplay(s, max) {
    s = collapseWs(s);
    if (s.length <= max) return s;
    var cut = s.slice(0, max - 1);
    var sp = cut.lastIndexOf(" ");
    return (sp > 20 ? cut.slice(0, sp) : cut).trim() + "…";
  }
  /* Remove standalone explained/explain tokens anywhere, repeatedly. */
  function stripExplained(s) {
    var out = collapseWs(s), prev;
    do {
      prev = out;
      out = collapseWs(out.replace(/\b(explained|explain|explaining)\b/gi, " "));
    } while (out !== prev);
    return out;
  }
  /* Reduce a query/heading to a short, stable subject for chip
     templates. Stripping the template suffixes back off makes chips
     idempotent: clicking "xyzzy history" regenerates the same chips
     instead of "xyzzy history history". */
  function cleanSubject(raw) {
    var s = stripExplained(raw).replace(/[?!.]+$/, "");
    var prev;
    do {
      prev = s;
      s = s.replace(/^(what(?:'s| is)|who is|define|definition of|meaning of|examples of|tell me about)\s+/i, "");
      s = s.replace(/\s+(history|examples?|synonyms?|in a sentence|meaning|definition)$/i, "");
      s = collapseWs(s);
    } while (s !== prev && s);
    if (s.length > 48) s = truncateDisplay(s, 48).replace(/…$/, "").trim();
    return s;
  }
  function sanitizeFollowups(list, currentQuery) {
    var seen = {}, out = [];
    var current = stripExplained(currentQuery).toLowerCase();
    (list || []).forEach(function (f) {
      var chip = stripExplained(f);
      if (!chip) return;
      if (chip.length > MAX_CHIP_LEN) chip = truncateDisplay(chip, MAX_CHIP_LEN).replace(/…$/, "").trim();
      var key = chip.toLowerCase();
      if (!key || seen[key] || key === current) return;
      seen[key] = true;
      out.push(chip);
    });
    return out.slice(0, 3);
  }
  /* Fixed sane follow-ups for a subject (or fixed examples when the
     subject is unusable). Templates only, never query + suffix. */
  function fixedFollowups(subject, kind) {
    var subj = cleanSubject(subject);
    if (!subj || subj.length < 2) return ["what is Paper Clash", "what is XTT", "15% of 200"];
    return kind === "definition"
      ? ["define " + subj, subj + " synonyms", "examples of " + subj]
      : ["what is " + subj, subj + " history", "examples of " + subj];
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
        var num = "", numStart = i;
        while (i < expr.length && /[0-9.]/.test(expr.charAt(i))) num += expr.charAt(i++);
        if ((num.match(/\./g) || []).length > 1) return null;
        tokens.push({ t: "num", v: parseFloat(num), raw: num, start: numStart, end: i });
        continue;
      }
      if (/[a-z]/.test(c)) {
        var word = "", wordStart = i;
        while (i < expr.length && /[a-z]/.test(expr.charAt(i))) word += expr.charAt(i++);
        /* "x" between operands is multiplication: 10x100, 10 x 100,
           (2+3)x4, 4x(2+3). A lone/leading x stays a name (so it
           fails as math), and 0x100 stays hex-looking, not 0 * 100. */
        var prev = tokens[tokens.length - 1];
        var rest = expr.slice(i).replace(/^\s+/, "");
        var prevIsOperand = prev && (prev.t === "num" || prev.t === ")" || prev.t === "!" ||
          (prev.t === "name" && /^(pi|e|tau)$/.test(prev.v)));
        var nextIsOperand = /^[\d(.\-+]/.test(rest) ||
          /^(pi|tau|e|sqrt|abs|sin|cos|tan|log|ln|round|floor|ceil)\b/.test(rest);
        var hexLike = prev && prev.t === "num" && prev.raw === "0" && prev.end === wordStart;
        if (word === "x" && prevIsOperand && nextIsOperand && !hexLike) {
          tokens.push({ t: "*" });
        } else {
          tokens.push({ t: "name", v: word });
        }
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
    /* only treat as math if it actually looks like math — including
       x/× multiplication between numbers (10x100, 10 x 100, 10×100) */
    var xMultiply = /(?:\d|\))\s*[x×]\s*(?:[\d(.\-+]|pi\b|tau\b)/i.test(expr) &&
      !/(?:^|[^\d.])0x[\da-f]/i.test(expr);
    if (!/\d/.test(expr) || (!/[+\-*/%^!()×]|\b(sqrt|times|plus|minus|divided|squared|cubed)\b/i.test(expr) && !xMultiply)) return null;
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

  /* ---------- built-in XTT knowledge base ----------
     Checked before DuckDuckGo/Wikipedia (and before the local tricks),
     so XTT's own products are never confused with similarly named
     things out on the web — Paper Clash the game, not The Clash the
     band. Matching is deliberately specific: "the clash", "paper" or
     "pixie cut" do NOT trigger an XTT answer. */
  function normalizeQuery(q) {
    return " " + String(q || "").toLowerCase()
      .replace(/\b([a-z])\.([a-z])\.([a-z])\b/g, "$1 $2 $3")
      .replace(/\b([a-z])\.([a-z])\b/g, "$1 $2")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9.]+/g, " ")
      .replace(/\s+/g, " ").trim() + " ";
  }
  function has(s, phrase) { return s.indexOf(" " + phrase + " ") !== -1; }
  function hasAny(s, phrases) {
    for (var i = 0; i < phrases.length; i++) if (has(s, phrases[i])) return true;
    return false;
  }

  var XTT_KB = [
    {
      id: "paper-clash-lite",
      match: function (s) {
        return hasAny(s, ["paper clash lite", "paperclash lite"]) ||
          (has(s, "paper clash") && hasAny(s, ["lite", "website download", "download from the website"]));
      },
      headline: "Paper Clash LITE — the website-download edition of Paper Clash",
      text: "Paper Clash LITE is what you get when you download Paper Clash from the website " +
        "(download.xtt.one) instead of through the XTT Launcher. It carries only the Venture " +
        "resources it actually needs — real multiplayer, saving your account/progress, and " +
        "updating — so it is much smaller than the full version. Same game, standard tier: " +
        "claim territory, cut rival trails, do not crash into your own. When you are ready " +
        "for the full-fat version, LITE updates into it through the XTT Launcher.",
      sources: [
        { label: "Download Paper Clash LITE", url: "https://download.xtt.one/" },
        { label: "Play Paper Clash in the browser", url: "https://xtt.one/games/paper-clash/" }
      ],
      followups: ["what is Paper Clash", "Paper Clash LITE vs full", "what is XTT Launcher"]
    },
    {
      id: "paper-clash",
      match: function (s) { return hasAny(s, ["paper clash", "paperclash"]); },
      headline: "Paper Clash — XTT's territory-claiming multiplayer game",
      text: "Paper Clash is XTT's own game (not a band, whatever Wikipedia says): you steer a " +
        "cube with a whole-screen joystick, loop out of your territory to claim new land, and " +
        "cut other players' trails to eliminate them — crash into your own trail or a wall " +
        "and you are done. It has real online multiplayer with real players (bots only fill " +
        "empty slots and never fake-revive as themselves), local accounts, 3D graphics and " +
        "absolutely no faces anywhere. Play free in the browser at xtt.one, grab Paper Clash " +
        "LITE from the website, or get the full, much fancier APK through the XTT Launcher — " +
        "the web version is deliberately the scruffier one.",
      intents: [
        { when: ["multiplayer", "online", "real players", "play with friends"],
          text: "Yes, Paper Clash has real multiplayer: real players join the same arena over " +
            "PeerJS, and bots only fill empty slots while the lobby is quiet. Bots never " +
            "revive as themselves and nobody pretends a bot is a human — that honesty is " +
            "kind of the whole point. Play at xtt.one/games/paper-clash/ or in the APK." },
        { when: ["download", "install", "apk", "android", "get"],
          text: "Two ways to download Paper Clash: Paper Clash LITE from download.xtt.one " +
            "(small, only the resources needed for multiplayer, saving and updating), or the " +
            "full version through the XTT Launcher, which is the fancy one. You can also " +
            "just play in the browser at xtt.one/games/paper-clash/." },
        { when: ["lite", "difference", "vs", "full version"],
          text: "Paper Clash LITE is the website download: small, standard tier, with just the " +
            "Venture resources needed for multiplayer, saving and updating. The full version " +
            "comes through the XTT Launcher and is deliberately far better — richer graphics " +
            "and extras the web and LITE versions do not get. LITE can update into full " +
            "through the Launcher." },
        { when: ["free", "price", "cost", "pay"],
          text: "Paper Clash is free — XTT's rule is free forever. Browser, LITE and the full " +
            "Launcher version all cost exactly nothing." }
      ],
      sources: [
        { label: "Play Paper Clash", url: "https://xtt.one/games/paper-clash/" },
        { label: "Download (LITE / Launcher)", url: "https://download.xtt.one/" },
        { label: "XTTPLAY games", url: "https://xtt.one/play/" }
      ],
      followups: ["Paper Clash multiplayer", "Paper Clash LITE vs full", "download Paper Clash"]
    },
    {
      id: "xtt-search",
      match: function (s) {
        return hasAny(s, ["xttsearch", "xtt search", "search.xtt.one", "search xtt one", "search xtt"]);
      },
      headline: "XTT Search — search without the sponsored nonsense",
      text: "XTT Search (search.xtt.one) is XTT's search engine and very stylish new-tab " +
        "page: frosted-glass search bar with a customizable glow, the white XTT logo in the " +
        "top-left, and a pile of colorful background presets. Searches live at " +
        "search.xtt.one/keyword:your+query, results have no sponsored links ever, and Pixie " +
        "(that's me) answers at the top. It is based on the Google-style experience, minus " +
        "the sponsored stuff.",
      sources: [
        { label: "XTT Search", url: "https://search.xtt.one/" },
        { label: "Download XTT stuff", url: "https://download.xtt.one/" }
      ],
      followups: ["who is Pixie", "what is XTT", "what is Paper Clash"]
    },
    {
      id: "pixie",
      match: function (s) {
        var t = s.trim();
        return t === "pixie" || hasAny(s, ["who is pixie", "what is pixie", "pixie ai",
          "pixie xtt", "xtt pixie", "pixie search", "about pixie"]) ||
          (has(s, "pixie") && hasAny(s, ["xtt", "search", "ai", "answer", "answers"]));
      },
      headline: "Pixie — that's me, the tiny AI inside XTT Search",
      text: "I'm Pixie, the little fairy who answers at the top of XTT Search, replacing the " +
        "old Instant Answer card. Honest truth: I'm not a big LLM and I have no backend — " +
        "I know XTT's own products by heart (ask me about Paper Clash), I do calculator, " +
        "unit-conversion and date tricks locally, and for everything else I read " +
        "DuckDuckGo and Wikipedia live in your browser and explain what I found, sources " +
        "cited. Small wings, no sponsored nonsense.",
      sources: [
        { label: "XTT Search", url: "https://search.xtt.one/" },
        { label: "xtt.one", url: "https://xtt.one/" }
      ],
      followups: ["what is XTT Search", "what is Paper Clash", "15% of 200"]
    },
    {
      id: "xtt-launcher",
      match: function (s) {
        return hasAny(s, ["xtt launcher", "launcher xtt", "venture launcher"]) ||
          (has(s, "launcher") && hasAny(s, ["xtt", "venture", "paper clash", "windows", "android"]));
      },
      headline: "XTT Launcher — home base for XTT apps and updates",
      text: "The XTT Launcher is where XTT apps live: it downloads and updates them from " +
        "inside the launcher (no browser trips), keeps everything current, and wears a " +
        "black/white/XTT-Grey outfit with 25 editable background presets. It runs on " +
        "Android and Windows (64-bit and 32-bit), and it is how you get the full version " +
        "of Paper Clash. XTT apps need it, so install it once from download.xtt.one and " +
        "it handles the rest.",
      intents: [
        { when: ["windows", "pc", "exe", "32 bit", "64 bit"],
          text: "Yes, the XTT Launcher works on Windows — there is a 64-bit build and a " +
            "32-bit build for older PCs, both at download.xtt.one. If Windows ever says " +
            "“This app can't run on your PC”, grab the 32-bit one. SmartScreen may grumble " +
            "because the app is unsigned: More info, then Run anyway." },
        { when: ["download", "install", "get", "android"],
          text: "Get the XTT Launcher from download.xtt.one — Android APK, or Windows " +
            "64-bit/32-bit. Once it is in, downloads and updates for XTT apps happen " +
            "inside the launcher itself." }
      ],
      sources: [
        { label: "Download XTT Launcher", url: "https://download.xtt.one/" },
        { label: "xtt.one", url: "https://xtt.one/" }
      ],
      followups: ["download XTT Launcher", "XTT Launcher on Windows", "what is Paper Clash"]
    },
    {
      id: "xttchat",
      match: function (s) { return hasAny(s, ["xttchat", "xtt chat", "chat.xtt.one", "chat xtt one", "chat xtt"]); },
      headline: "XTTCHAT — XTT's chat app",
      text: "XTTCHAT is XTT's own chat, living at chat.xtt.one. It is one of the three big " +
        "buttons on the xtt.one home page, next to direct57 and XTTCREATE. Free forever, " +
        "like everything XTT.",
      sources: [
        { label: "Open XTTCHAT", url: "https://chat.xtt.one" },
        { label: "About XTTCHAT", url: "https://xtt.one/about/chat" }
      ],
      followups: ["what is XTT", "what is direct57", "what is XTTCREATE"]
    },
    {
      id: "xtt-docs",
      match: function (s) {
        return hasAny(s, ["xttdocs", "xtt docs", "docs.xtt.one", "docs xtt one", "docs xtt", "xtt documentation", "documentation xtt"]);
      },
      headline: "XTT Docs — the black-and-white manual for everything XTT",
      text: "XTT Docs (docs.xtt.one) is the documentation home for XTT: a slim #191919 top " +
        "bar, sidebar, remembered light mode, optional menu music, and articles explaining " +
        "things like direct57, XTTCHAT, XTTCREATE and XTTPLAY. Articles open in the " +
        "stormy reader skin by default — direct:null if you want it plain white instead.",
      sources: [
        { label: "XTT Docs", url: "https://docs.xtt.one/index/" },
        { label: "direct57 article", url: "https://docs.xtt.one/articles/?id=direct57/direct:stormy" }
      ],
      followups: ["what is direct57", "what is XTTCHAT", "what is XTT"]
    },
    {
      id: "direct57",
      match: function (s) { return hasAny(s, ["direct57", "direct 57", "xttdirect", "xtt direct", "direct57 xtt"]); },
      headline: "direct57 — XTT's internal redirect and provenance system",
      text: "direct57 (XTTDIRECT) is XTT's internal redirect link system — the one exception " +
        "to the free-forever rule, because it is plumbing, not a product. Links carry " +
        "provenance tags like direct:play (from XTTPLAY), direct:sunset (from xtt.one, " +
        "whose site name is Sunset), direct:docs and direct:venture, so XTT sites know " +
        "where a visitor came from and can dress accordingly. A direct57 link with no " +
        "target lands on the snowy NO TARGET page. The full story is in XTT Docs.",
      sources: [
        { label: "direct57 in XTT Docs", url: "https://docs.xtt.one/articles/?id=direct57/direct:stormy" },
        { label: "xtt.one", url: "https://xtt.one/" }
      ],
      followups: ["what is XTT Docs", "what is XTT", "what is XTTCHAT"]
    },
    {
      id: "xttcreate",
      match: function (s) { return hasAny(s, ["xttcreate", "xtt create", "create xtt"]); },
      headline: "XTTCREATE — XTT's coming-soon all-in-one creator tool",
      text: "XTTCREATE is XTT's planned all-in-one creation tool — video, photo, 3D and even " +
        "PCB editing in one place. It is one of the three buttons on the xtt.one home page " +
        "and currently says COMING SOON at xtt.one/create, so the sparkles are still being " +
        "installed.",
      sources: [
        { label: "XTTCREATE", url: "https://xtt.one/create" },
        { label: "xtt.one", url: "https://xtt.one/" }
      ],
      followups: ["what is XTT", "what is XTTCHAT", "what is Paper Clash"]
    },
    {
      id: "mngamez",
      match: function (s) { return hasAny(s, ["mngamez", "mn gamez"]); },
      headline: "MNGamez — the creator behind XTT",
      text: "MNGamez is the person behind XTT: he built xtt.one and everything hanging off " +
        "it, made the XTT logo in Canva in about fifteen minutes (three Montserrat text " +
        "boxes and some lines), and releases music as MNGamez too. Find him on YouTube at " +
        "@MNGamez (XTT has its own channel, @xtt57 — different things, do not mix them " +
        "up) and on TikTok at @itz.mngamez.",
      sources: [
        { label: "MNGamez on YouTube", url: "https://youtube.com/@MNGamez" },
        { label: "XTT on YouTube", url: "https://youtube.com/@xtt57" },
        { label: "xtt.one", url: "https://xtt.one/" }
      ],
      followups: ["what is XTT", "what is Paper Clash", "what is XTTCHAT"]
    },
    {
      id: "xtt",
      match: function (s) {
        return hasAny(s, ["xtt", "x t t", "xtt.one", "xtt one", "xttplay", "xtt play", "sunset xtt", "xtt website", "xtt site", "xtt games", "xtt download", "xtt downloads", "download.xtt.one", "download xtt one"]);
      },
      headline: "XTT — free-forever apps, games and web stuff by MNGamez",
      text: "XTT is MNGamez's corner of the internet, based at xtt.one (the site's name is " +
        "Sunset). The home page is three buttons — XTTCHAT, direct57 and XTTCREATE — and " +
        "around it orbit XTT Docs (docs.xtt.one), XTTPLAY games like Paper Clash, the XTT " +
        "Launcher for Android and Windows, downloads at download.xtt.one, and XTT Search " +
        "with me, Pixie, answering questions. The rule for all of it: free forever, no " +
        "paywall nonsense.",
      intents: [
        { when: ["who made", "who created", "who owns", "owned by", "creator", "owner", "made xtt", "behind"],
          text: "XTT is made by MNGamez — xtt.one, Paper Clash, XTTCHAT, the Launcher, " +
            "Search, all of it. His YouTube is @MNGamez; XTT's own channel is @xtt57." },
        { when: ["free", "price", "cost", "pay"],
          text: "XTT is free forever — that is the house rule. Games, chat, launcher, " +
            "search, all of it. The only exception is direct57, and that is internal " +
            "plumbing, not something you buy." },
        { when: ["games", "play", "xttplay"],
          text: "XTTPLAY is XTT's free games shelf at xtt.one/play/ — Paper Clash is the " +
            "star, alongside Scheduled Scrolling and community games. Free forever, " +
            "obviously." }
      ],
      sources: [
        { label: "xtt.one", url: "https://xtt.one/" },
        { label: "XTTPLAY", url: "https://xtt.one/play/" },
        { label: "Downloads", url: "https://download.xtt.one/" }
      ],
      followups: ["what is Paper Clash", "what is XTTCHAT", "who is MNGamez"]
    }
  ];

  function xttAnswer(q) {
    /* Fuzzy: drop filler like "explained" (however many times it was
       appended) before matching, so "paper clash explained explained
       explained" still lands on Paper Clash. */
    var s = normalizeQuery(stripExplained(q));
    if (!s.trim()) return null;
    /* Question forms: "who is XTT", "what's the XTT Launcher?",
       "where is XTT Docs", "tell me about Pixie" — strip the
       question scaffolding and match the bare product name too, so
       every KB entry answers who/what/where-is forms, not just
       exact-name queries. Intents still read the full query. */
    var core = s.trim(), prevCore;
    do {
      prevCore = core;
      core = core
        .replace(/^(who|what|where|when|why|how)(s| is| are| was| were| does| do)?\s+/, "")
        .replace(/^(tell me about|about|the|a|an)\s+/, "")
        .trim();
    } while (core !== prevCore && core);
    var coreS = " " + core + " ";
    /* "paperclash" / "paper-clash" / "paper clash" anywhere in the
       query matches, LITE first so it keeps priority. */
    var compact = s.replace(/[^a-z0-9]/g, "");
    if (compact.indexOf("paperclash") !== -1) {
      var lite = compact.indexOf("paperclashlite") !== -1 ||
        hasAny(s, ["lite", "website download", "download from the website"]);
      var pc = null;
      for (var k = 0; k < XTT_KB.length; k++) {
        if (XTT_KB[k].id === (lite ? "paper-clash-lite" : "paper-clash")) { pc = XTT_KB[k]; break; }
      }
      if (pc) {
        var pcText = pc.text;
        if (pc.intents) {
          for (var m = 0; m < pc.intents.length; m++) {
            if (hasAny(s, pc.intents[m].when)) { pcText = pc.intents[m].text; break; }
          }
        }
        return { kind: "xtt", id: pc.id, headline: pc.headline, text: pcText,
                 sources: pc.sources.slice(),
                 followups: sanitizeFollowups(pc.followups, q) };
      }
    }
    for (var i = 0; i < XTT_KB.length; i++) {
      var entry = XTT_KB[i];
      if (!entry.match(s) && !entry.match(coreS)) continue;
      var text = entry.text;
      if (entry.intents) {
        for (var j = 0; j < entry.intents.length; j++) {
          if (hasAny(s, entry.intents[j].when)) { text = entry.intents[j].text; break; }
        }
      }
      return { kind: "xtt", id: entry.id, headline: entry.headline, text: text,
               sources: entry.sources.slice(),
               followups: sanitizeFollowups(entry.followups, q) };
    }
    return null;
  }

  /* ---------- jokes, including the knock-knock dance ----------
     Local mode used to die here: "knock knock" / "who's there?"
     matched nothing, fell through to the flaky free brain, and came
     back as "beyond my tiny local brain". Jokes are a multi-turn
     dance, so this keeps a little state between messages:
       Pixie knocks:  "Knock knock." -> "Who's there?" -> "Lettuce."
                      -> "Lettuce who?" -> punchline.
       User knocks:   "Knock knock" -> Pixie: "Who's there?"
                      -> "Boo" -> Pixie: "Boo who?" -> punchline
                      -> Pixie laughs.
     Only replies that fit the current step are claimed; anything
     else returns null so maths/XTT questions still work mid-joke
     (and the joke can still be finished afterwards). State expires
     after 10 minutes, and a bare "who's there?" / known "<name>
     who?" recovers the flow even after a page reload. */
  var KNOCK_KNOCK = [
    ["Lettuce", "Lettuce in, it's freezing out here!"],
    ["Boo", "Don't cry, it's only a joke!"],
    ["Orange", "Orange you glad I didn't say banana?"],
    ["Atch", "Bless you!"],
    ["Tank", "You're welcome!"],
    ["Wooden shoe", "Wooden shoe like to hear another joke?"],
    ["Olive", "Olive you, and I miss you!"],
    ["Canoe", "Canoe come out and play?"],
    ["Donut", "Donut worry, be happy!"],
    ["Muffin", "Muffin much — what's up with you?"],
    ["Anita", "Anita break from all this knocking!"],
    ["Ice cream", "Ice cream if you don't let me in!"],
    ["Howard", "Howard I know? You're the one who knocked!"],
    ["Interrupting cow", "MOO!"],
    ["Ad", "Ad-ore me all you want — still no sponsored results!"],
    ["Fairy", "Fairy nice to meet you. I'm Pixie, by the way!"]
  ];
  var ONE_LINERS = [
    "Why did the search engine break up with the sponsored result? It was tired of being sold a relationship.",
    "Why don't scientists trust atoms? Because they make up everything.",
    "Why did the scarecrow win an award? He was outstanding in his field.",
    "What do you call a fish with no eyes? A fsh.",
    "What did the ocean say to the beach? Nothing — it just waved.",
    "Why don't skeletons ever fight each other? They don't have the guts.",
    "I used to hate facial hair, but then it grew on me.",
    "What did one wall say to the other wall? I'll meet you at the corner.",
    "How does a fairy start a race? Ready, set, glow!",
    "Why did Pixie bring a ladder to XTT Search? To reach the top results — no sponsored shortcuts.",
    "What do you call a can opener that doesn't work? A can't opener."
  ];
  /* Math jokes live apart from the general rotation: Pixie only
     tells one when the user explicitly asks for a math joke. */
  var MATH_JOKES = [
    "Why did the maths book look so sad? It had too many problems.",
    "Why was six afraid of seven? Because seven eight nine.",
    "What did the zero say to the eight? Nice belt!",
    "Why do plants hate maths? It gives them square roots.",
    "What do you call a number that can't keep still? A roamin' numeral.",
    "Why did the two fours skip lunch? They already eight."
  ];
  var LAUGH_REPLIES = [
    "😂 Okay, that one got me. Another?",
    "🤣 Ha! Classic. Want another one, or is it my turn to knock?",
    "😂 Terrible. Wonderful. Terrible. Say “another joke” and I'll retaliate.",
    "🤣 You may enter. That punchline earned it."
  ];
  var jokeState = null; /* {stage, name, punchline, at} */
  var knockIndex = Math.floor(Math.random() * KNOCK_KNOCK.length);
  var oneLinerIndex = Math.floor(Math.random() * ONE_LINERS.length);
  var mathJokeIndex = Math.floor(Math.random() * MATH_JOKES.length);
  var laughIndex = 0;
  var jokeTurns = 0; /* alternates knock-knock / one-liner for "a joke" */
  var JOKE_TTL_MS = 10 * 60 * 1000;

  function jokeResult(text, followups) {
    return { kind: "joke", headline: text, text: text,
             sources: [{ label: "Pixie's joke book", url: "" }],
             followups: followups || ["Tell me another joke", "Tell me a knock knock joke"] };
  }
  function resetJokeState() { jokeState = null; }
  function normJoke(s) {
    return collapseWs(String(s == null ? "" : s)
      .replace(/[’‘]/g, "'").replace(/[*_~]/g, " "))
      .toLowerCase().replace(/[.!?,;:]+$/g, "").trim();
  }
  function startPixieKnock() {
    var pair = KNOCK_KNOCK[knockIndex++ % KNOCK_KNOCK.length];
    jokeState = { stage: "awaiting-whos-there", name: pair[0],
                  punchline: pair[1], at: Date.now() };
    return jokeResult("Knock knock.", ["Who's there?"]);
  }
  function tellJoke() {
    /* Alternate: one knock-knock dance, one one-liner, repeat —
       "another joke" never just repeats the same line. */
    if (jokeTurns++ % 2 === 0) return startPixieKnock();
    jokeState = { stage: "done", at: Date.now() };
    return jokeResult(ONE_LINERS[oneLinerIndex++ % ONE_LINERS.length]);
  }
  function tellMathJoke() {
    jokeState = { stage: "done", at: Date.now() };
    return jokeResult(MATH_JOKES[mathJokeIndex++ % MATH_JOKES.length],
                      ["Tell me another math joke", "Tell me a joke"]);
  }
  function knownKnock(name) {
    var n = normJoke(name);
    for (var i = 0; i < KNOCK_KNOCK.length; i++) {
      if (normJoke(KNOCK_KNOCK[i][0]) === n) return KNOCK_KNOCK[i];
    }
    return null;
  }

  function jokeAnswer(q) {
    var raw = collapseWs(q);
    if (!raw) return null;
    var norm = normJoke(raw);
    if (jokeState && Date.now() - jokeState.at > JOKE_TTL_MS) jokeState = null;
    var stage = jokeState && jokeState.stage;
    var active = stage && stage !== "done";

    /* Shelve an in-progress joke on request. */
    if (active && /^(stop|never ?mind|forget it|cancel|not now)$/.test(norm)) {
      jokeState = null;
      return jokeResult("Okay, joke shelved. The door stays closed… for now.",
                        ["Tell me a joke"]);
    }
    /* A whole knock-knock told in one message: just applaud it. */
    if (/knock[ -]?knock/.test(norm) && /who('s| is)? there/.test(norm) &&
        (norm.match(/\bwho\b/g) || []).length >= 2 &&
        !/^(tell|give|say|do|got|know)\b/.test(norm)) {
      jokeState = { stage: "done", at: Date.now() };
      return jokeResult(LAUGH_REPLIES[laughIndex++ % LAUGH_REPLIES.length]);
    }
    /* Explicit requests restart cleanly, even mid-joke. */
    if (/\bknock[ -]?knock\b/.test(norm) &&
        (/\bjokes?\b/.test(norm) || /^(tell|give|say|do|start)\b/.test(norm))) {
      return startPixieKnock();
    }
    if (/^knock[ ,-]*knock( pixie)?$/.test(norm)) {
      jokeState = { stage: "awaiting-user-name", at: Date.now() };
      return jokeResult("Who's there?", []);
    }
    /* "Knock knock, who's there?" in one breath: Pixie answers
       with the name and waits for "<name> who?". */
    if (/^knock[ ,-]*knock[ ,]+who('s| is)? there$/.test(norm)) {
      var pair0 = KNOCK_KNOCK[knockIndex++ % KNOCK_KNOCK.length];
      jokeState = { stage: "awaiting-name-who", name: pair0[0],
                    punchline: pair0[1], at: Date.now() };
      return jokeResult(pair0[0] + ".", [pair0[0] + " who?"]);
    }
    if (/^(who('s| is|se)? there|who'?s that|who dat)$/.test(norm)) {
      if (stage === "awaiting-whos-there") {
        jokeState.stage = "awaiting-name-who";
        jokeState.at = Date.now();
        return jokeResult(jokeState.name + ".", [jokeState.name + " who?"]);
      }
      /* Standalone (or after a reload): assume Pixie knocked. */
      var pair = KNOCK_KNOCK[knockIndex++ % KNOCK_KNOCK.length];
      jokeState = { stage: "awaiting-name-who", name: pair[0],
                    punchline: pair[1], at: Date.now() };
      return jokeResult(pair[0] + ".", [pair[0] + " who?"]);
    }
    var informational = /^(what|who|why|how|when|where|which|explain|define|calculate|tell me about)\b/.test(norm);
    var wantsJoke = !informational &&
      (/\b(tell|give|gimme|say|got|know|do|make|another|more|funny|cheer)\b[^?]*\bjokes?\b/.test(norm) ||
       /^jokes?$/.test(norm) || /\bmake me laugh\b/.test(norm) ||
       /\bcheer me up\b/.test(norm) || /\bsomething funny\b/.test(norm));
    /* Math jokes are opt-in only: the request itself must name
       math/maths (or a branch of it), e.g. "tell me a math joke",
       "another maths joke" or "a joke about algebra". A plain
       "tell me a joke" never draws from MATH_JOKES. */
    var wantsMathJoke = !informational &&
      (/\b(math|maths|mathematics|algebra|geometry|calculus|arithmetic)[ -]+(themed[ -]+)?jokes?\b/.test(norm) ||
       /\bjokes?\s+about\s+(math|maths|mathematics|algebra|geometry|calculus|arithmetic)\b/.test(norm));
    /* Mid-punchline, only an exact fresh request restarts the joke —
       a punchline that merely mentions "another joke" still lands. */
    var freshRequest = stage !== "awaiting-user-punchline" ||
      /^(tell|give|gimme) me (a |another )?(math|maths|mathematics|algebra|geometry|calculus|arithmetic)? ?joke$/.test(norm) ||
      /^(another|one more) (math|maths|mathematics|algebra|geometry|calculus|arithmetic)? ?joke$/.test(norm);
    if (wantsMathJoke && freshRequest) return tellMathJoke();
    if (wantsJoke && freshRequest) return tellJoke();

    if (stage === "awaiting-whos-there" || stage === "awaiting-name-who") {
      if (/^(i don'?t know|dunno|what|huh|and|go on|then what)$/.test(norm)) {
        return stage === "awaiting-whos-there"
          ? jokeResult("You're supposed to say “Who's there?” — go on, try it.", ["Who's there?"])
          : jokeResult("Now you say “" + jokeState.name + " who?” — that's the fun part.",
                       [jokeState.name + " who?"]);
      }
    }
    if (stage === "awaiting-name-who") {
      var m = norm.match(/^(.{1,40}?)[ ,]+who$/);
      if (m) {
        var punch = jokeState.punchline;
        jokeState = { stage: "done", at: Date.now() };
        return jokeResult(punch);
      }
      return null; /* not the expected line — let other brains try */
    }
    if (stage === "awaiting-user-name") {
      /* The user's knock-knock name: a short phrase, not a question
         or a greeting. Longer stuff falls through untouched. */
      if (/^(hi|hello|hey|thanks|thank you|bye)$/.test(norm)) return null;
      if (!informational && norm.split(" ").length <= 4 &&
          /^[a-z][a-z' -]*$/.test(norm)) {
        var name = raw.replace(/[.!?,;:]+$/g, "").trim();
        name = name.charAt(0).toUpperCase() + name.slice(1);
        jokeState = { stage: "awaiting-user-punchline", name: name, at: Date.now() };
        return jokeResult(name + " who?", []);
      }
      return null;
    }
    if (stage === "awaiting-user-punchline") {
      /* Whatever they say next is the punchline — unless they
         clearly abandoned the joke for a real question. */
      if (informational || /^(hi|hello|hey|thanks|thank you|bye)$/.test(norm) ||
          /^[\d\s+\-*/x().%]+$/.test(norm)) return null;
      jokeState = { stage: "done", at: Date.now() };
      return jokeResult(LAUGH_REPLIES[laughIndex++ % LAUGH_REPLIES.length]);
    }
    /* Bare "<known name> who?" with no state (e.g. after reload). */
    var bare = norm.match(/^(.{1,40}?)[ ,]+who$/);
    if (bare) {
      var known = knownKnock(bare[1]);
      if (known) {
        jokeState = { stage: "done", at: Date.now() };
        return jokeResult(known[1]);
      }
    }
    /* Follow-ups right after a joke lands. */
    if (stage === "done") {
      if (/^(another( one| joke)?|one more|more|again|next( one)?|yes|yeah|yep|ok|okay|sure|please)$/.test(norm)) {
        return tellJoke();
      }
      if (/^(ha+|lol|lmao|😂+|🤣+|good one|nice one|that('s| is) (funny|good|terrible|awful))$/.test(norm)) {
        jokeState.at = Date.now();
        return jokeResult("😄 I have more where that came from. Say “another joke”.");
      }
    }
    return null;
  }

  /* ---------- mature topics filter ----------
     Runs before everything else (jokes, KB, providers): explicit
     sexual requests get one polite refusal, never a source lookup
     or an LLM call. Word boundaries + context patterns keep normal
     words safe: Middlesex, sextant, Essex, breast cancer, nude
     lipstick, a pet cat, sex education and sexual health all pass. */
  var MATURE_REPLY = "Sorry, I'm unable to help with mature topics. " +
    "If there's anything else you'd like to know, feel free to ask!\n\n" +
    "Think this was blocked by mistake? Contact XTT at " +
    "helloitsmilan_@xtt.one or submit a ticket and we'll take a look.";
  var MATURE_TICKET_URL = "mailto:helloitsmilan_@xtt.one?subject=" +
    encodeURIComponent("XTT ticket: Pixie mature-topic filter");
  /* Legitimate phrases stripped before testing, so they never trip it. */
  var MATURE_ALLOW = /\b(sex education|sexual health|sexual orientation|sexual harassment|sexual assault|sex chromosomes?|sex determination|gender reveal|breast cancer|breastfeeding|nude (lipstick|makeup|color|colour|shade|palette|heels|shoes)|naked eye|naked truth|strip mall|strip of|paper strip|comic strip|film strip|adult (education|learning|literacy|supervision)|mature (student|cheese|tree|plant|audience rating))\b/gi;
  var MATURE_PATTERNS = [
    /\b(porn|porno|pornography|pornographic|hentai|erotica|erotic|nsfw|onlyfans|camgirl|cam ?girl|sexting|sex ?tape|sex ?toy|sex ?chat|dirty talk|blow ?job|hand ?job|masturbat\w*|orgasm|fetish|bdsm|horny|aroused|stripper|strip club|prostitut\w*|escort service|adult (content|video|videos|movie|movies|film|films|site|sites|website|websites|entertainment)|xxx|18\+ (content|video|videos|movie|movies|site|sites))\b/i,
    /\b(send|show|give|share|post|find|get|want|need|looking for)\b[^.?!]{0,30}\b(nudes?|naked|sexy|hot) (pics?|photos?|pictures?|images?|videos?|selfies?)\b/i,
    /\b(nudes?|dick ?pics?|naked (pics?|photos?|pictures?|images?|videos?|woman|women|man|men|girl|girls|boy|boys|body|bodies))\b/i,
    /\b(sex|sexual|sexy)\b/i,
    /\b(undress|strip) (for me|yourself|naked|now)\b/i,
    /\b(talk|chat|roleplay|role-play) (dirty|sexy|naughty)\b/i,
    /\b(mature|adult|explicit|naughty) (topics?|content|stuff|things?|talk|chat|jokes?|stories|story|roleplay|only)\b/i,
    /(^|\s)18\+(?=$|[\s?.!,])/i,
    /\b(explicit|naughty)\b/i,
    /\b(be|get) (my )?(girlfriend|boyfriend) (and|then)? ?(talk dirty|sext)\b/i
  ];
  function isMatureTopic(q) {
    var s = String(q || "");
    if (!s.trim()) return false;
    var cleaned = s.replace(MATURE_ALLOW, " ");
    for (var i = 0; i < MATURE_PATTERNS.length; i++) {
      if (MATURE_PATTERNS[i].test(cleaned)) return true;
    }
    /* Obfuscation: p0rn, p.o.r.n, p o r n — compact distinctive terms
       only, so innocent words containing letters never match. */
    var compact = cleaned.toLowerCase()
      .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e")
      .replace(/4/g, "a").replace(/5/g, "s").replace(/@/g, "a")
      .replace(/[^a-z]/g, "");
    return /(porn|hentai|erotica|onlyfans|sexting|masturbat)/.test(compact) &&
      cleaned.replace(/[^A-Za-z]/g, "").length <= compact.length + 8;
  }
  function matureAnswer() {
    return { kind: "mature", headline: "", text: MATURE_REPLY,
      sources: [
        { label: "Submit a ticket", url: MATURE_TICKET_URL },
        { label: "helloitsmilan_@xtt.one", url: "mailto:helloitsmilan_@xtt.one" }
      ],
      followups: [] };
  }


  /* ---------- small talk ----------
     Greetings and check-ins are conversation, not search queries:
     "how are you?" used to fall through every brain and come back
     as "I don't know that one yet", which reads as brainwashed.
     Intents are anchored to the whole message (optional greeting /
     "Pixie" vocative around them), so substantive questions that
     merely start with a greeting — "hi, what is Paper Clash" —
     still reach the KB/calculator untouched. Pixie answers as an
     equal-tier teammate who helps in the project alongside Pixel
     and ChatGPT, not as a mascot. */
  function normSmallTalk(q) {
    var s = collapseWs(q).toLowerCase().replace(/[’‘]/g, "'");
    s = s.replace(/[^a-z0-9'\s]/g, " ").replace(/\s+/g, " ").trim();
    /* Vocative: "Pixie, how are you" / "how are you, Pixie". */
    s = s.replace(/^pixie\s+/, "");
    if (!/^(hi |hello |hey )?(are you|you are) pixie$/.test(s)) s = s.replace(/\s+pixie$/, "");
    s = s.trim();
    return s;
  }
  function smallTalkResult(text, followups) {
    return { kind: "smalltalk", headline: text, text: text,
             sources: [], followups: followups || [] };
  }
  function smallTalkAnswer(q) {
    var s = normSmallTalk(q);
    if (!s) return null;
    var G = "(?:(?:hi|hello|hey|yo|hiya|howdy|greetings|" +
            "good (?:morning|afternoon|evening))(?: there)?\\s+)?";
    var m;
    /* Time-of-day greetings keep their own words back. */
    if ((m = s.match(/^good (morning|afternoon|evening)$/))) {
      var when = m[1].charAt(0).toUpperCase() + m[1].slice(1);
      return smallTalkResult("Good " + m[1] + ". What are we working on?",
        ["what is XTT", "tell me a joke"]);
    }
    /* How-are-you family, incl. what's up / are you okay. */
    if (new RegExp("^" + G + "(how are (you|u)( feeling)?|how'?re you|" +
        "how r (you|u)|hru|how is it going|how'?s it going|how goes it|" +
        "how are things|how is your day( going)?|how was your day|" +
        "how do you feel|how'?s life|how (are )?you doing|" +
        "how ya doing|are you (okay|ok|alright)|you (okay|ok|alright|good))" +
        "( today| tonight)?$").test(s)) {
      return smallTalkResult(pick([
        "Doing well, thanks. I'm helping with the XTT project alongside " +
          "Pixel and ChatGPT — same team, same tier. How are you?",
        "All good here. Keeping XTT Search honest and helping where I'm " +
          "needed. How's your day going?",
        "Pretty good. On the project with Pixel and ChatGPT — same " +
          "tier, same team. What's up with you?"
      ], s), ["what is XTT", "tell me a joke"]);
    }
    if (new RegExp("^" + G + "(what'?s up|what is up|wassup|sup|" +
        "what'?s new|anything new)$").test(s)) {
      return smallTalkResult(pick([
        "Not much — helping with XTT alongside Pixel and ChatGPT. " +
          "What's up with you?",
        "Same as ever: XTT Search, the project, and keeping the " +
          "sponsored results out. What are you up to?"
      ], s), ["what is XTT", "what is Paper Clash"]);
    }
    /* Identity: who/what are you, name, human-or-AI, age. */
    if (new RegExp("^" + G + "(who are you|what are you|are you pixie|" +
        "what'?s your name|what is your name|tell me your name|" +
        "introduce yourself|who am i talking to)( exactly| really)?$").test(s)) {
      return smallTalkResult(
        "I'm Pixie. I help with the XTT project alongside Pixel and " +
        "ChatGPT — same tier, not a mascot. I know XTT's products, do " +
        "maths, conversions and dates locally, and read live sources " +
        "for the rest.", ["what is XTT Search", "what is Paper Clash"]);
    }
    if (/^(are you (an? )?(ai|robot|human|real|person|alive)|are you real)$/.test(s)) {
      return smallTalkResult(
        "I'm an AI — Pixie, part of the XTT project team with Pixel and " +
        "ChatGPT. No pretending otherwise.");
    }
    if (/^how old are you$/.test(s)) {
      return smallTalkResult(
        "I don't have an age. I was built for XTT, and I've been " +
        "helping with the project since.");
    }
    if (new RegExp("^" + G + "(what are you doing|what'?re you up to|" +
        "what are you up to|what you doing)$").test(s)) {
      return smallTalkResult(
        "Helping with XTT — answering here, and working alongside " +
        "Pixel and ChatGPT on the project. What do you need?");
    }
    /* Thanks / bye / sorry / plain greeting. */
    if (new RegExp("^" + G + "(thanks|thank you|thx|ty|many thanks)" +
        "( a lot| so much| very much)?( for (your|the) help)?$").test(s)) {
      return smallTalkResult(pick([
        "Anytime. That's what I'm here for.",
        "You're welcome. Shout if you need anything else."
      ], s));
    }
    if (new RegExp("^" + G + "(bye|goodbye|good night|see you|" +
        "see ya|cya|later|gotta go|i have to go)" +
        "( later| soon| tomorrow| for now)?$").test(s)) {
      return smallTalkResult(pick([
        "See you. I'll be here when you're back.",
        "Bye for now — Pixel, ChatGPT and I will keep the project warm."
      ], s));
    }
    if (/^(sorry|i'?m sorry|my bad|oops)$/.test(s)) {
      return smallTalkResult("No worries. What were we doing?");
    }
    if (/^(sounds good|perfect thanks|great thanks|awesome thanks)$/.test(s)) {
      return smallTalkResult("Glad to hear it. What's next?");
    }
    if (/^(i love you|love you)$/.test(s)) {
      return smallTalkResult(
        "That's kind of you. I'm an AI teammate, so I'll take it as " +
        "a five-star review and get back to work.");
    }
    if (/^(you'?re|you are) (dumb|stupid|useless|broken|brainwashed)$/.test(s)) {
      return smallTalkResult(
        "Fair criticism of the local brain, maybe — but I'm on the " +
        "team with Pixel and ChatGPT, and I do know XTT cold. " +
        "Try me on Paper Clash or a calculation.");
    }
    if (/^(hi|hello|hey|yo|hiya|howdy|greetings|hey there|hi there|hello there)$/.test(s)) {
      return smallTalkResult(pick([
        "Hello. Ask me about XTT, a calculation, a conversion — or " +
          "just talk, that works too.",
        "Hi. I'm here and on the project. What do you need?"
      ], s), ["what is XTT", "tell me a joke", "15% of 200"]);
    }
    return null;
  }

  function localAnswer(q, now) {
    if (isMatureTopic(q)) return matureAnswer();
    var joke = jokeAnswer(q);
    if (joke) return joke;
    var other = smallTalkAnswer(q) || xttAnswer(q) ||
                tryCalculator(q) || tryConversion(q) ||
                tryDate(q, now);
    /* A real local answer ends the "another one?" window, so a stray
       "yes" later doesn't summon a joke out of nowhere. An active
       knock-knock, though, survives side questions. */
    if (other && jokeState && jokeState.stage === "done") jokeState = null;
    return other;
  }

  /* ---------- compose Pixie's answer from live sources ---------- */
  /* Openers are complete sentences, so whatever follows starts a
     fresh, properly capitalised sentence — never "Found it — Vehicle
     identification number A vehicle identification number is…". */
  var OPENERS = [
    "Ooh, good one. ", "Let me sprinkle some facts on that. ", "Found it. ",
    "Pixie dust applied. ", "Okay, here's the sparkly version. ",
    "Dug this up for you. "
  ];
  function capitalizeFirst(text) {
    /* Only a leading letter gets capitalised — "15% of 200" must not
       become "15% Of 200". */
    return String(text || "").replace(/^[A-Za-z]/, function (c) { return c.toUpperCase(); });
  }
  /* One clean sentence: collapsed whitespace, capitalised, and
     terminated with punctuation. */
  function asSentence(text) {
    var t = collapseWs(text).replace(/\s+([,.!?;:])/g, "$1");
    if (!t) return "";
    t = capitalizeFirst(t);
    if (!/[.!?…]["'”’)]?$/.test(t)) t += ".";
    return t;
  }
  /* Join headline + body grammatically. A bare title is never glued
     onto the abstract ("Vehicle identification number A vehicle…"):
     when the body already says it, the body stands alone; a real
     headline becomes its own sentence first. */
  function composeText(local, kind, headline, body, q) {
    headline = collapseWs(headline);
    body = collapseWs(body);
    var opener = local ? "" : pick(OPENERS, q);
    if (!body) return opener + asSentence(headline);
    if (!headline || headline === body) return opener + asSentence(body);
    var h = headline.toLowerCase(), b = body.toLowerCase();
    if (b.indexOf(h) === 0 || h.indexOf(b.slice(0, 40)) !== -1) {
      return opener + asSentence(body);
    }
    /* Local tricks: the body is the whole answer ("15% of 200 is 30."),
       the headline is just the number/date again. */
    if (local && (kind === "calculator" || kind === "conversion" || kind === "date" || kind === "joke" || kind === "mature" || kind === "smalltalk")) {
      return asSentence(body);
    }
    /* Source abstracts (Wikipedia/DuckDuckGo): the title is metadata,
       shown in Sources — the abstract speaks for itself. */
    if (!local && kind === "answer") return opener + asSentence(body);
    /* XTT KB + definitions: headline is a real statement, so it
       becomes its own sentence before the body. */
    return opener + asSentence(headline) + " " + asSentence(body);
  }
  function firstSentences(text, maxChars) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    if (text.length <= maxChars) return text;
    var cut = text.slice(0, maxChars);
    var end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    return (end > 80 ? cut.slice(0, end + 1) : cut.trim() + "…");
  }

  /* ddg: DuckDuckGo Instant Answer JSON (or null).
     wiki: top Wikipedia page {title, extract, fullurl} (or null). */
  function composeAnswer(q, ddg, wiki, precomputedLocal) {
    /* Callers that already ran localAnswer pass it in: joke state
       must advance exactly once per message, never twice. */
    var local = arguments.length >= 4 ? precomputedLocal : localAnswer(q);
    var topic = definitionTopic(q);
    var sources = [], followups = [], headline = "", body = "", kind = "answer";

    if (local) {
      /* includes the built-in XTT knowledge base, which outranks
         DuckDuckGo/Wikipedia for XTT's own products */
      kind = local.kind; headline = local.headline; body = local.text;
      followups = local.followups || [];
      if (local.sources && local.sources.length) sources = local.sources.slice();
      else sources.push({ label: "Pixie's local " + (kind === "date" ? "calendar" : kind), url: "" });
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
        text: "Hmm, my sources came up empty for “" +
              truncateDisplay(stripExplained(q), MAX_QUERY_DISPLAY) +
              "”. No sparkles were harmed — " +
              "try fewer words, or peek at the full-web links below and I'll cheer you on.",
        sources: [], followups: sanitizeFollowups(fixedFollowups(topic || q, kind), q) };
    }

    /* Wikipedia enriches a DDG answer when they are about the same thing */
    if (!local && wiki && (wiki.extract || "").trim() &&
        sources.every(function (s) { return s.label.indexOf("Wikipedia") !== 0; }) &&
        body.indexOf(wiki.extract.trim().slice(0, 40)) === -1) {
      sources.push({ label: "Wikipedia — " + wiki.title, url: wiki.fullurl || "" });
      if (!body) body = wiki.extract.trim();
    }

    body = firstSentences(body, kind === "xtt" ? 1200 : 460);
    var subject = topic || (ddg && ddg.Heading) || (wiki && wiki.title) || q;
    if (!followups.length) followups = fixedFollowups(subject, kind);
    followups = sanitizeFollowups(followups, q);
    var text = composeText(local, kind, headline, body, q);
    return { found: true, kind: kind,
             headline: truncateDisplay(headline, MAX_QUERY_DISPLAY), text: text,
             sources: sources, followups: followups.slice(0, 3) };
  }

  /* ---------- rendering ---------- */
  var FINE_PRINT = "Pixie is not a big LLM — she knows XTT's own products by heart, " +
    "reads other sources live in your browser (DuckDuckGo + Wikipedia, plus her own " +
    "calculator/calendar tricks). No API keys, no backend, nothing sent to XTT. " +
    "Always check the sources for important stuff.";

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
        (state.followups && sanitizeFollowups(state.followups, "").length
          ? '<div class="pixie-chips" aria-label="Ask Pixie next">' +
            sanitizeFollowups(state.followups, "").map(function (f) {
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
    isMatureTopic: isMatureTopic, matureAnswer: matureAnswer, MATURE_REPLY: MATURE_REPLY,
    jokeAnswer: jokeAnswer, resetJokeState: resetJokeState,
    smallTalkAnswer: smallTalkAnswer,
    KNOCK_KNOCK: KNOCK_KNOCK, ONE_LINERS: ONE_LINERS,
    xttAnswer: xttAnswer, XTT_KB: XTT_KB,
    composeAnswer: composeAnswer, composeText: composeText, asSentence: asSentence, cardHtml: cardHtml, typeText: typeText,
    stopTyping: stopTyping, greetingFor: greetingFor, greetingHtml: greetingHtml,
    EXAMPLES: EXAMPLES, FINE_PRINT: FINE_PRINT, fmt: fmt,
    stripExplained: stripExplained, cleanSubject: cleanSubject,
    sanitizeFollowups: sanitizeFollowups, fixedFollowups: fixedFollowups,
    truncateDisplay: truncateDisplay
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.XTTPixie = api;
})();
