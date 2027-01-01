/* Pixie Dev — a tiny trainable AI that lives entirely in your browser.
   No backend, no keys, no network. You teach her Q->A pairs, patterns
   (with * wildcards) and intents (keyword sets); she stores them in
   localStorage and gets smarter every time you train or correct her.
   Built-in skills: maths, conversions, dates, XTT knowledge, jokes
   (knock knock included) and small talk — via window.XTTPixie. */
(function () {
  "use strict";
  var STORE_KEY = "xttsearch.pixieDev.v1";
  var MAX_LOG = 120;

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[’']/g, "'")
      .replace(/[^a-z0-9*'\s]/g, " ").replace(/\s+/g, " ").trim();
  }
  function tokens(s) {
    return norm(s).split(" ").filter(function (w) { return w.length > 1; });
  }
  var STOP = { the:1, a:1, an:1, is:1, are:1, what:1, who:1, how:1, do:1,
    does:1, i:1, you:1, me:1, to:1, of:1, in:1, on:1, it:1, that:1, this:1 };
  function keywords(s) {
    return tokens(s).filter(function (w) { return !STOP[w]; });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- storage ---------- */
  function blank() {
    return { v: 1, rules: [], stats: { taught: 0, asked: 0, answered: 0,
      unknown: 0, corrections: 0, autoTrained: 0 }, log: [] };
  }
  var memoryFallback = null;
  function load() {
    try {
      var raw = (typeof localStorage !== "undefined")
        ? localStorage.getItem(STORE_KEY) : memoryFallback;
      if (!raw) return blank();
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.rules)) return blank();
      d.stats = Object.assign(blank().stats, d.stats || {});
      d.log = Array.isArray(d.log) ? d.log : [];
      return d;
    } catch (e) { return blank(); }
  }
  function save(db) {
    var raw = JSON.stringify(db);
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(STORE_KEY, raw);
      else memoryFallback = raw;
    } catch (e) { memoryFallback = raw; }
  }
  function log(db, kind, text) {
    db.log.unshift({ at: new Date().toISOString(), kind: kind, text: String(text).slice(0, 200) });
    db.log = db.log.slice(0, MAX_LOG);
  }

  /* ---------- teaching ---------- */
  /* rule: {id, type:"qa"|"pattern"|"intent", trigger, answer, hits, source, at} */
  function teach(db, type, trigger, answer, source) {
    trigger = String(trigger || "").trim();
    answer = String(answer || "").trim();
    if (!trigger || !answer) return null;
    if (["qa", "pattern", "intent"].indexOf(type) === -1) {
      type = trigger.indexOf("*") !== -1 ? "pattern" : "qa";
    }
    var key = norm(trigger);
    for (var i = 0; i < db.rules.length; i++) {
      if (norm(db.rules[i].trigger) === key && db.rules[i].type === type) {
        db.rules[i].answer = answer; /* re-teaching = correction */
        db.rules[i].at = new Date().toISOString();
        log(db, "corrected", trigger + " -> " + answer);
        save(db);
        return db.rules[i];
      }
    }
    var rule = { id: "r" + Date.now().toString(36) + Math.floor(Math.random() * 1e4),
      type: type, trigger: trigger, answer: answer, hits: 0,
      source: source || "manual", at: new Date().toISOString() };
    db.rules.push(rule);
    db.stats.taught++;
    log(db, "taught", "[" + type + "] " + trigger + " -> " + answer);
    save(db);
    return rule;
  }
  function forget(db, id) {
    var before = db.rules.length;
    db.rules = db.rules.filter(function (r) { return r.id !== id; });
    if (db.rules.length !== before) { log(db, "forgot", id); save(db); return true; }
    return false;
  }

  /* ---------- matching ---------- */
  function patternMatch(trigger, qNorm) {
    var parts = norm(trigger).split("*").map(function (p) { return p.trim(); });
    if (parts.length < 2) return null;
    var pos = 0, captures = [];
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) { if (i === parts.length - 1) captures.push(qNorm.slice(pos).trim()); continue; }
      var idx = qNorm.indexOf(parts[i], pos);
      if (idx === -1) return null;
      if (i > 0) captures.push(qNorm.slice(pos, idx).trim());
      pos = idx + parts[i].length;
    }
    return captures;
  }
  function fillAnswer(answer, captures) {
    return String(answer).replace(/\$(\d+)/g, function (_, n) {
      return captures[+n - 1] || "";
    }).replace(/\s+/g, " ").trim();
  }
  function matchRules(db, q) {
    var qn = norm(q), qk = keywords(q);
    var best = null;
    db.rules.forEach(function (r) {
      var score = 0, captures = [];
      if (r.type === "qa") {
        if (norm(r.trigger) === qn) score = 100;
        else {
          var tk = keywords(r.trigger);
          if (tk.length) {
            var hit = tk.filter(function (w) { return qk.indexOf(w) !== -1; }).length;
            score = (hit / tk.length) * 70; /* fuzzy: all trigger words present ~70 */
            if (hit < tk.length) score *= 0.6;
          }
        }
      } else if (r.type === "pattern") {
        var cap = patternMatch(r.trigger, qn);
        if (cap) { score = 90; captures = cap; }
      } else if (r.type === "intent") {
        var words = norm(r.trigger).split(/[\s,]+/).filter(Boolean);
        if (words.length) {
          var n = words.filter(function (w) { return qn.indexOf(w) !== -1; }).length;
          score = Math.min(85, (n / words.length) * 80 + (n >= 2 ? 15 : 0));
          if (n >= 1 && words.length <= 2) score = Math.max(score, 60);
        }
      }
      if (score >= 55 && (!best || score > best.score)) {
        best = { rule: r, score: Math.round(score), captures: captures };
      }
    });
    return best;
  }

  /* ---------- built-in small talk (simple tasks) ---------- */
  var SMALLTALK = [
    [/^(hi|hello|hey|yo|hiya|sup)\b/, "Hi! I'm Pixie Dev. Teach me things, or ask me maths, jokes and XTT stuff."],
    [/how are you/, "Sparkly and learning. Every lesson makes me a tiny bit smarter."],
    [/who are you|your name/, "I'm Pixie Dev — the development version of Pixie. A custom little AI you train yourself, right here in your browser."],
    [/what can you do|help$/, "I do maths (try 15% of 200), conversions (100 km in miles), dates, XTT questions, jokes (say knock knock) — plus anything you teach me below."],
    [/thank/, "Anytime! Training me is thanks enough."],
    [/^(bye|goodbye|see you)/, "Bye! I'll remember everything you taught me — it's saved in this browser."],
    [/are you (a )?(real )?ai|are you smart/, "I'm a real tiny AI: pattern matching + skills + your training data. No giant robot brain, but I learn non-stop."],
    [/train you|teach you/, "Use the Training panel: give me a question and the answer, a pattern with * wildcards, or intent keywords. Or correct me in chat: “no, the answer is …”."],
    [/flip a coin|heads or tails/, function () { return Math.random() < 0.5 ? "Heads! 🪙" : "Tails! 🪙"; }],
    [/roll (a )?(dice|die|d6)/, function () { return "You rolled a " + (1 + Math.floor(Math.random() * 6)) + ". 🎲"; }],
    [/random number/, function () { return "Your random number is " + Math.floor(Math.random() * 100) + "."; }],
    [/what time|the time/, function () { return "It's " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + "."; }]
  ];
  function smallTalk(q) {
    var qn = norm(q);
    for (var i = 0; i < SMALLTALK.length; i++) {
      if (SMALLTALK[i][0].test(qn)) {
        var a = SMALLTALK[i][1];
        return typeof a === "function" ? a() : a;
      }
    }
    return null;
  }

  /* ---------- corrections in chat ---------- */
  /* "no, the answer is X" / "wrong, say X" / "actually it's X" after a miss
     or a wrong answer teaches the previous question. */
  function parseCorrection(q) {
    var m = String(q).match(/^(?:no|wrong|actually|nope)[,!. ]+(?:the answer is|say|it's|it is|you should say)\s+(.+)$/i);
    return m ? m[1].trim() : null;
  }

  /* ---------- ask ---------- */
  var lastQuestion = "";
  function ask(db, q) {
    q = String(q || "").trim();
    db.stats.asked++;
    /* Mature filter first: trained rules/corrections can't bypass it. */
    var PM = (typeof window !== "undefined" && window.XTTPixie) ||
            (typeof module !== "undefined" && module.exports && module.exports._pixie);
    if (PM && PM.isMatureTopic && PM.isMatureTopic(q)) {
      db.stats.answered++;
      save(db);
      return { text: PM.MATURE_REPLY, kind: "mature", confidence: 100 };
    }
    var correction = parseCorrection(q);
    if (correction && lastQuestion) {
      teach(db, "qa", lastQuestion, correction, "correction");
      db.stats.corrections++;
      log(db, "correction", lastQuestion + " -> " + correction);
      save(db);
      return { text: "Got it — learned! Next time you ask “" + lastQuestion +
        "” I'll say: " + correction, kind: "learned", confidence: 100 };
    }
    /* 1. What you taught her wins. */
    var m = matchRules(db, q);
    if (m) {
      m.rule.hits++;
      db.stats.answered++;
      lastQuestion = q;
      save(db);
      return { text: fillAnswer(m.rule.answer, m.captures), kind: "trained",
        confidence: m.score, rule: m.rule };
    }
    /* 2. Built-in skills: jokes/knock knock, XTT, maths, conversions, dates. */
    var P = (typeof window !== "undefined" && window.XTTPixie) ||
            (typeof module !== "undefined" && module.exports && module.exports._pixie);
    if (P && P.localAnswer) {
      var local = P.localAnswer(q);
      if (local && (local.text || local.headline)) {
        db.stats.answered++;
        lastQuestion = q;
        save(db);
        var text = local.text || local.headline;
        if (local.headline && local.text && local.kind === "xtt" &&
            local.text.indexOf(local.headline) !== 0) {
          text = local.headline + " " + local.text;
        }
        return { text: text, kind: local.kind || "skill", confidence: 95 };
      }
    }
    /* 3. Small talk. */
    var st = smallTalk(q);
    if (st) {
      db.stats.answered++;
      lastQuestion = q;
      save(db);
      return { text: st, kind: "smalltalk", confidence: 85 };
    }
    /* 4. Honest miss — and an invitation to train. */
    db.stats.unknown++;
    lastQuestion = q;
    save(db);
    return { text: "I don't know that yet — I'm still in training. Teach me below, " +
      "or reply “no, the answer is …” and I'll learn it instantly.",
      kind: "unknown", confidence: 0, teachQuestion: q };
  }

  /* ---------- auto-train starter pack ---------- */
  var STARTER = [
    ["qa", "what is xtt", "XTT is a free-forever corner of the internet by MNGamez: chat, docs, games, search and more at xtt.one."],
    ["qa", "who made you", "Pixel built me, and you train me. Team effort."],
    ["qa", "what is pixie dev", "I'm the development version of Pixie — a custom AI you can train non-stop in your browser until I can do simple tasks."],
    ["qa", "what is explore57", "explore57 is XTT's own search engine, powering XTT Search results."],
    ["qa", "what is paper clash", "Paper Clash is XTT's territory game — claim land, dodge trails, real multiplayer. Play it at xtt.one/play."],
    ["pattern", "my name is *", "Nice to meet you, $1! I'll remember that name for this chat."],
    ["pattern", "say *", "$1"],
    ["pattern", "repeat after me *", "$1"],
    ["pattern", "i like *", "Good taste. $1 is great."],
    ["pattern", "i love *", "Aww. $1 loves you back, probably."],
    ["pattern", "do you like *", "I like $1. I like most things. I'm a fairy."],
    ["intent", "favourite color colour", "Violet, obviously. Have you seen this website?"],
    ["intent", "favourite food hungry", "Pixie dust and cookies. The evil cookie banner kind."],
    ["intent", "bored boring", "Play Paper Clash at xtt.one/play, or teach me a new trick below."],
    ["intent", "sad tired", "Sending sparkles. Bad days end; XTT is free forever."],
    ["intent", "happy awesome", "Love that energy. Keep it going!"],
    ["qa", "tell me a secret", "The XTT logo is three Montserrat text boxes and some lines. Fifteen minutes in Canva."],
    ["qa", "are you free", "Free forever, like everything XTT."],
    ["qa", "where do you live", "In your browser's localStorage. Cosy, no rent."],
    ["qa", "can you learn", "Yes! Teach me Q&A, patterns with *, or intent keywords — I save it all and use it forever."]
  ];
  function autoTrain(db) {
    var added = 0;
    STARTER.forEach(function (s) {
      var exists = db.rules.some(function (r) {
        return norm(r.trigger) === norm(s[1]) && r.type === s[0];
      });
      if (!exists) { teach(db, s[0], s[1], s[2], "auto"); added++; }
    });
    db.stats.autoTrained += added;
    log(db, "auto-train", added + " starter lessons");
    save(db);
    return added;
  }

  /* ---------- import / export ---------- */
  function exportData(db) {
    return JSON.stringify({ app: "pixie-dev", v: 1,
      exportedAt: new Date().toISOString(), rules: db.rules }, null, 2);
  }
  function importData(db, text) {
    var d = JSON.parse(text);
    var rules = Array.isArray(d) ? d : d.rules;
    if (!Array.isArray(rules)) throw new Error("No rules found in that file.");
    var added = 0;
    rules.forEach(function (r) {
      if (r && r.trigger && r.answer) {
        teach(db, r.type || "qa", r.trigger, r.answer, "import");
        added++;
      }
    });
    log(db, "import", added + " rules");
    save(db);
    return added;
  }

  var api = { norm: norm, load: load, save: save, teach: teach, forget: forget,
    ask: ask, matchRules: matchRules, patternMatch: patternMatch,
    fillAnswer: fillAnswer, parseCorrection: parseCorrection,
    autoTrain: autoTrain, exportData: exportData, importData: importData,
    STARTER: STARTER, STORE_KEY: STORE_KEY, esc: esc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.XTTPixieDev = api;
})();
