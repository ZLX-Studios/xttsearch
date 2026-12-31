/* Pixie chat — talk to Pixie.
   Default brain: Pollinations free text API (no key, no signup),
   OpenAI-compatible POST https://text.pollinations.ai/openai with
   Pixie's system prompt. Free tier is rate-limited per IP, so XTT /
   maths / date questions are answered instantly by her local brain
   first, Quota/rate-limit errors show a clear notice, then try the free
   Pollinations brain; local is only the last resort.
   Optional upgrade — bring your own key: the visitor pastes their
   own OpenAI key on /pixie/; it lives only in their browser's
   localStorage and is sent only to api.openai.com (gpt-4o-mini).
   No proxy/workers.dev needed. An optional self-hosted proxy URL
   (window.PIXIE_API_URL, see worker/) still works if configured.
   A key is NEVER in this file and never logged. */
(function () {
  "use strict";
  var HISTORY_KEY = "xttsearch.pixieChat.v1";
  var API_KEY = "xttsearch.pixieApiUrl.v1"; /* optional proxy URL only */
  var OPENAI_KEY = "xttsearch.pixieOpenAiKey.v1"; /* visitor's own key, this browser only */
  var MAX_HISTORY = 40;      /* stored locally */
  var MAX_SEND = 16;         /* messages sent to the proxy per turn */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function apiUrl() {
    var saved = "";
    try { saved = localStorage.getItem(API_KEY) || ""; } catch (e) {}
    var url = (saved || (typeof window !== "undefined" && window.PIXIE_API_URL) || "").trim();
    return url.replace(/\/+$/, "");
  }

  function openAiKey() {
    try { return (localStorage.getItem(OPENAI_KEY) || "").trim(); } catch (e) { return ""; }
  }
  function saveOpenAiKey(key) {
    try {
      if (key) localStorage.setItem(OPENAI_KEY, key);
      else localStorage.removeItem(OPENAI_KEY);
    } catch (e) {}
  }
  function maskKey(key) {
    return key ? "••••" + key.slice(-4) : "";
  }

  /* ---------- local brain fallback ---------- */
  var SMALL_TALK = [
    [/^(hi|hello|hey|yo|hiya|sup)\b/i, "Hey hey! Tiny fairy, big opinions. Ask me maths, dates, meanings — or anything about XTT."],
    [/how are you/i, "Sparkly, thanks for asking. Slightly underpowered until someone brings me an OpenAI key, but sparkly."],
    [/who are you|your name/i, "I'm Pixie, XTT Search's tiny AI fairy. I know XTT's products by heart and I crunch numbers like a champ."],
    [/thank/i, "Anytime! That's what the sparkles are for."],
    [/bye|goodbye/i, "Bye! I'll be here, hovering."],
    [/joke/i, "Why did the search engine break up with the sponsored result? It was tired of being sold a relationship. …I'll stick to maths."],
    [/love you/i, "Aww. I love you too, in a strictly platonic fairy way."],
    [/dumb|stupid|useless/i, "Rude. Accurate about my current brain size, but rude. Bring your own OpenAI key and I'll be devastatingly smart."]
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

  /* ---------- proxy call ---------- */
  function askProxy(url, history) {
    var messages = history.slice(-MAX_SEND).map(function (m) {
      return { role: m.role, content: m.content };
    });
    return fetch(url + "/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: messages })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok || !data.reply) {
          throw new Error(data.error || ("Pixie proxy said " + r.status));
        }
        return data.reply;
      });
    });
  }

  var SYSTEM_PROMPT =
    "You are Pixie, XTT Search's tiny AI fairy. Playful, warm, a bit cheeky, " +
    "never rude, no profanity. Keep answers short (2-5 sentences) unless asked " +
    "for more. You know XTT by heart: XTT (xtt.one, free forever, by MNGamez) " +
    "makes XTTCHAT (chat.xtt.one), XTT Docs (docs.xtt.one), XTT Search " +
    "(search.xtt.one, no sponsored results — that's you!), Paper Clash " +
    "(territory-claiming multiplayer game, full version via XTT Launcher, " +
    "Paper Clash LITE from the website), and XTT Launcher (Android + Windows, " +
    "updates XTT apps). Paper Clash is a game, NOT the band The Clash. " +
    "MNGamez's YouTube is @MNGamez; XTT's is @xtt57. If you don't know, say so " +
    "honestly instead of inventing. Never claim to be human.";

  function askOpenAI(history, key) {
    var model = (typeof window !== "undefined" && window.PIXIE_OPENAI_MODEL) || "gpt-4o-mini";
    var messages = [{ role: "system", content: SYSTEM_PROMPT }].concat(
      history.slice(-MAX_SEND).map(function (m) {
        return { role: m.role, content: m.content };
      }));
    return fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + key
      },
      body: JSON.stringify({ model: model, messages: messages, temperature: 0.8 })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        var reply = data && data.choices && data.choices[0] &&
                    data.choices[0].message && data.choices[0].message.content;
        if (r.ok && reply) return String(reply).trim();
        var errObj = (data && data.error) || {};
        var msg = errObj.message || "";
        var code = String(errObj.code || errObj.type || "");
        var err;
        if (r.status === 429 && /insufficient_quota|quota|billing|credit/i.test(code + " " + msg)) {
          err = new Error("OpenAI key hit its limit (add billing/credits at platform.openai.com)");
          err.code = "insufficient_quota"; err.status = 429;
        } else if (r.status === 429) {
          err = new Error("OpenAI rate limit (429) — too many requests, wait a bit and try again");
          err.code = "rate_limit"; err.status = 429;
        } else if (r.status === 401) {
          err = new Error("OpenAI rejected that key (401) — check it and try again");
          err.code = "invalid_key"; err.status = 401;
        } else {
          err = new Error(msg ? "OpenAI: " + msg : "OpenAI said " + r.status);
          err.code = code || "openai_error"; err.status = r.status;
        }
        throw err;
      });
    });
  }

  function askPollinations(history) {
    var url = (typeof window !== "undefined" && window.PIXIE_POLLINATIONS_URL) ||
              "https://text.pollinations.ai/openai";
    var messages = [{ role: "system", content: SYSTEM_PROMPT }].concat(
      history.slice(-MAX_SEND).map(function (m) {
        return { role: m.role, content: m.content };
      }));
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" }, /* NO Authorization: anonymous = free */
      body: JSON.stringify({ model: "openai", messages: messages, temperature: 0.8 })
    }).then(function (r) {
      if (r.status === 429) throw new Error("rate-limited");
      return r.json().catch(function () { return {}; }).then(function (data) {
        var reply = data && data.choices && data.choices[0] &&
                    data.choices[0].message && data.choices[0].message.content;
        if (!r.ok || !reply) throw new Error("Pixie's free brain said " + r.status);
        return String(reply).trim();
      });
    });
  }

  /* Fallback chain: key/proxy -> free Pollinations brain -> local last.
     Never silently drop to local: every switch adds a visible notice. */
  function noticeFor(err, source) {
    if (err && err.code === "insufficient_quota")
      return "OpenAI key hit its limit (add billing/credits at platform.openai.com) — switching to free brain";
    if (err && err.code === "rate_limit")
      return "OpenAI rate limit hit (too many requests — wait a bit) — switching to free brain";
    if (err && err.code === "invalid_key")
      return "OpenAI rejected that key — check it below. Switching to free brain";
    return (source || "ChatGPT brain") + " didn't answer (" + (err && err.message) + ") — switching to free brain";
  }
  function askWithFallback(history, text, opts) {
    opts = opts || {};
    var notices = [];
    function freeBrain() {
      return askPollinations(history).then(function (reply) {
        return { reply: reply, notices: notices, brain: "pollinations" };
      }).catch(function (err) {
        notices.push(err.message === "rate-limited"
          ? "Free brain is rate-limited right now — tiny local Pixie meanwhile"
          : "Free brain didn't answer (" + err.message + ") — tiny local Pixie meanwhile");
        return { reply: localReply(text), notices: notices, brain: "local" };
      });
    }
    if (opts.key) {
      return askOpenAI(history, opts.key).then(function (reply) {
        return { reply: reply, notices: notices, brain: "openai" };
      }).catch(function (err) { notices.push(noticeFor(err, "OpenAI")); return freeBrain(); });
    }
    if (opts.url) {
      return askProxy(opts.url, history).then(function (reply) {
        return { reply: reply, notices: notices, brain: "proxy" };
      }).catch(function (err) { notices.push(noticeFor(err, "ChatGPT brain")); return freeBrain(); });
    }
    return freeBrain();
  }

  /* ---------- UI ---------- */
  function init() {
    var log = document.querySelector("[data-chat-log]");
    if (!log) return;
    var form = document.querySelector("[data-chat-form]");
    var input = document.querySelector("[data-chat-input]");
    var notice = document.querySelector("[data-chat-notice]");
    var keyInput = document.querySelector("[data-openai-key]");
    var keyStatus = document.querySelector("[data-key-status]");
    var P = window.XTTPixie;

    var history = [];
    try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (e) {}
    if (!Array.isArray(history)) history = [];

    function save() {
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_HISTORY))); } catch (e) {}
    }
    function refreshNotice() {
      var key = openAiKey();
      var key = openAiKey();
      var url = apiUrl();
      if (key) {
        notice.innerHTML = "Pixie's ChatGPT brain is connected with <strong>your own " +
          "OpenAI key</strong> (" + esc(maskKey(key)) + "), stored only in this browser " +
          "and sent only to api.openai.com. XTT/maths questions still answer locally, free.";
      } else if (url) {
        notice.innerHTML = "Pixie's ChatGPT brain is connected via a configured proxy. " +
          "Messages go to that proxy; history stays in your browser.";
      } else {
        notice.innerHTML = "Pixie is running on her <strong>free brain</strong> (Pollinations, no key needed) " +
          "plus her local XTT/maths tricks. Free brain is rate-limited, so she may " +
          "occasionally fall back to local answers. Bring your own OpenAI key below for ChatGPT.";
      }
      if (keyStatus) {
        keyStatus.textContent = key
          ? "Key saved in this browser (" + maskKey(key) + "). Clear key removes it."
          : "No key saved — Pixie uses the free brain.";
      }
      if (keyInput && document.activeElement !== keyInput) keyInput.value = "";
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
        bubble("assistant", "Hi, I'm Pixie! Talk to me. Ask about Paper Clash, throw maths at me, or just chat — I don't bite, I sparkle.");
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
      var key = openAiKey();
      var url = apiUrl();
      var showNotices = function (notices) {
        (notices || []).forEach(function (n) {
          var nb = bubble("assistant", "⚠ " + n);
          nb.classList.add("chat-notice-bubble");
          /* notice goes BEFORE the reply bubble, not after it */
          var row = nb.parentNode, typingRow = typing.parentNode;
          if (row && typingRow && row !== typingRow) log.insertBefore(row, typingRow);
        });
      };
      var done = function (reply, notices) {
        showNotices(notices);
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
      var P2 = window.XTTPixie;
      var local = P2 && P2.localAnswer ? P2.localAnswer(text) : null;
      var smallTalk = SMALL_TALK.some(function (pair) { return pair[0].test(text); });
      if (local || smallTalk) {
        /* XTT / maths / dates / greetings: instant, saves free-brain quota */
        setTimeout(function () { done(localReply(text)); }, 350);
      } else {
        askWithFallback(history, text, { key: key, url: url }).then(function (res) {
          done(res.reply, res.notices);
        });
      }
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
    var keyForm = document.querySelector("[data-key-form]");
    if (keyForm) keyForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = keyInput ? keyInput.value.trim() : "";
      if (!v) {
        bubble("assistant", "Paste your OpenAI key first — it starts with sk-. It stays in this browser, promise.");
        return;
      }
      if (!/^sk-/.test(v)) {
        bubble("assistant", "That doesn't look like an OpenAI key (they start with sk-). Nothing saved.");
        return;
      }
      saveOpenAiKey(v);
      if (keyInput) keyInput.value = "";
      refreshNotice();
      bubble("assistant", "Key saved — in this browser only. ChatGPT brain on. Say something clever and watch me keep up.");
    });
    var keyClear = document.querySelector("[data-key-clear]");
    if (keyClear) keyClear.addEventListener("click", function () {
      saveOpenAiKey("");
      if (keyInput) keyInput.value = "";
      refreshNotice();
      bubble("assistant", "Key cleared from this browser. Back to my free brain.");
    });

    renderAll();
    refreshNotice();
    var q = new URLSearchParams(location.search).get("q");
    if (q) { input.value = q; }
    input.focus();
  }

  var api = { localReply: localReply, apiUrl: apiUrl, askProxy: askProxy, askOpenAI: askOpenAI, askPollinations: askPollinations, askWithFallback: askWithFallback, noticeFor: noticeFor, openAiKey: openAiKey, saveOpenAiKey: saveOpenAiKey, maskKey: maskKey, SYSTEM_PROMPT: SYSTEM_PROMPT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") {
    window.XTTPixieChat = api;
    if (typeof document !== "undefined") {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
      else init();
    }
  }
})();
