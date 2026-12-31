/* Pixie Legacy chat — OG Pixie, local brain only.
   Preserved as-is: small talk + built-in XTT knowledge +
   calculator/conversions/dates. No Pollinations, no Muse,
   no API keys, nothing leaves the browser. */
(function () {
  "use strict";
  var HISTORY_KEY = "xttsearch.pixieLegacyChat.v1";
  var MAX_HISTORY = 40;      /* stored locally */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- local brain fallback ---------- */
  var SMALL_TALK = [
    [/^(hi|hello|hey|yo|hiya|sup)\b/i, "Hey hey! Tiny fairy, big opinions. Ask me maths, dates, meanings — or anything about XTT."],
    [/how are you/i, "Sparkly, thanks for asking. OG Pixie, local brain only, exactly as preserved."],
    [/who are you|your name/i, "I'm Pixie, XTT Search's tiny AI fairy. I know XTT's products by heart and I crunch numbers like a champ."],
    [/thank/i, "Anytime! That's what the sparkles are for."],
    [/bye|goodbye/i, "Bye! I'll be here, hovering."],
    [/joke/i, "Why did the search engine break up with the sponsored result? It was tired of being sold a relationship. …I'll stick to maths."],
    [/love you/i, "Aww. I love you too, in a strictly platonic fairy way."],
    [/dumb|stupid|useless/i, "Rude. Accurate about my tiny local brain, but rude. I'm the OG Pixie — preserved, not upgraded."]
  ];
  function localReply(text) {
    var P = (typeof window !== "undefined" && window.XTTPixie) ||
            (typeof module !== "undefined" && module.exports && null);
    for (var i = 0; i < SMALL_TALK.length; i++) {
      if (SMALL_TALK[i][0].test(text)) return SMALL_TALK[i][1];
    }
    if (P && P.localAnswer) {
      var local = P.localAnswer(text);
      if (local) return P.composeText(local, local.kind, local.headline, local.text, text);
    }
    return "That one's beyond my tiny local brain. " +
      "I can still do maths (try “10x100”), conversions (“100 km in miles”), dates, " +
      "and anything about XTT, Paper Clash or the Launcher. For everything else, " +
      "search it on XTT Search and I'll read the sources there.";
  }


  /* ---------- UI ---------- */
  function init() {
    var log = document.querySelector("[data-chat-log]");
    if (!log) return;
    var form = document.querySelector("[data-chat-form]");
    var input = document.querySelector("[data-chat-input]");
    var notice = document.querySelector("[data-chat-notice]");
    var P = window.XTTPixie;

    var history = [];
    try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (e) {}
    if (!Array.isArray(history)) history = [];

    function save() {
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_HISTORY))); } catch (e) {}
    }
    function refreshNotice() {
      notice.innerHTML = "This is <strong>Pixie Legacy</strong> — the OG Pixie, " +
        "preserved as-is on her tiny local brain only. No Pollinations, no Muse, " +
        "nothing leaves your browser.";
    }
    function bubble(role, text) {
      var row = document.createElement("div");
      row.className = "chat-row " + role;
      if (role === "assistant" && P) row.innerHTML = P.avatarSvg(40);
      var b = document.createElement("div");
      b.className = "chat-bubble";
      b.innerHTML = esc(text).replace(/\n/g, "<br>");
      row.appendChild(b);
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
      return b;
    }
    function renderAll() {
      log.innerHTML = "";
      if (!history.length) {
        bubble("assistant", "Hi, I'm Pixie Legacy — the OG Pixie! Talk to me. Ask about Paper Clash, throw maths at me, or just chat — I don't bite, I sparkle.");
      }
      history.forEach(function (m) { bubble(m.role, m.content); });
    }

    var busy = false;
    function send(text) {
      text = String(text || "").trim();
      if (!text || busy) return;
      busy = true;
      history.push({ role: "user", content: text });
      bubble("user", text);
      save();
      var typing = bubble("assistant", "Pixie is thinking…");
      typing.classList.add("chat-typing");
      var done = function (reply) {
        typing.classList.remove("chat-typing");
        typing.innerHTML = "";
        history.push({ role: "assistant", content: reply });
        save();
        if (P && P.typeText) P.typeText(typing, reply);
        else typing.textContent = reply;
        log.scrollTop = log.scrollHeight;
        busy = false;
        input.focus();
      };
      /* OG Pixie: local brain only, always */
      setTimeout(function () { done(localReply(text)); }, 350);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = input.value;
      input.value = "";
      send(v);
    });
    document.querySelectorAll("[data-chat-suggest]").forEach(function (btn) {
      btn.addEventListener("click", function () { send(btn.getAttribute("data-chat-suggest")); });
    });
    var clear = document.querySelector("[data-chat-clear]");
    if (clear) clear.addEventListener("click", function () {
      history = []; save(); renderAll(); input.focus();
    });

    renderAll();
    refreshNotice();
    var q = new URLSearchParams(location.search).get("q");
    if (q) { input.value = q; }
    input.focus();
  }

  var api = { localReply: localReply };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") {
    window.XTTPixieLegacyChat = api;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();
