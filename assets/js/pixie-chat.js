/* Pixie chat — talk to Pixie.
   Default brain: Pollinations free text API (no key, no signup),
   OpenAI-compatible POST https://text.pollinations.ai/openai with
   Pixie's system prompt. Free tier is rate-limited per IP, so XTT /
   maths / date questions are answered instantly by her local brain
   first, Quota/rate-limit errors show a clear notice, then try the free
   Pollinations brain; local is only the last resort.
   Optional upgrade — bring your own key: the visitor picks a
   provider (Pixie Dev (Gemini via XTT, suspended) / OpenAI / NVIDIA Build / Google Gemini / xAI Grok) and pastes their
   own key on /pixie/; it lives only in their browser's localStorage
   and is sent only to that provider's API host. NVIDIA Build may
   block direct browser (CORS) calls — that failure is shown clearly
   and Pixie falls back to the free Pollinations brain; a proxy
   would be needed for NVIDIA in that case. No proxy/workers.dev
   needed for the others. An optional self-hosted proxy URL
   (window.PIXIE_API_URL, see worker/) still works if configured.
   A key is NEVER in this file and never logged. */
(function () {
  "use strict";
  var HISTORY_KEY = "xttsearch.pixieChat.v1";
  var API_KEY = "xttsearch.pixieApiUrl.v1"; /* optional proxy URL only */
  var OPENAI_KEY = "xttsearch.pixieOpenAiKey.v1"; /* visitor's own key, this browser only */
  var PROVIDER_KEY = "xttsearch.pixieProvider.v1";
  /* All three speak OpenAI-compatible chat completions. Keys are
     stored per-provider in this browser only, never in site code. */
  var PROVIDERS = {
    openai: {
      id: "openai", label: "OpenAI (ChatGPT)", brain: "ChatGPT brain",
      endpoint: "https://api.openai.com/v1/chat/completions",
      host: "api.openai.com", modelVar: "PIXIE_OPENAI_MODEL",
      defaultModel: "gpt-4o-mini", keyStorage: OPENAI_KEY,
      prefix: "sk-", placeholder: "sk-…",
      quotaHint: "add billing/credits at platform.openai.com"
    },
    nvidia: {
      id: "nvidia", label: "NVIDIA Build", brain: "NVIDIA Build brain",
      endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
      host: "integrate.api.nvidia.com", modelVar: "PIXIE_NVIDIA_MODEL",
      defaultModel: "meta/llama-3.3-70b-instruct",
      keyStorage: "xttsearch.pixieNvidiaKey.v1",
      prefix: "nvapi-", placeholder: "nvapi-…",
      quotaHint: "check your credits/limits at build.nvidia.com"
    },
    xai: {
      id: "xai", label: "xAI Grok", brain: "Grok brain",
      endpoint: "https://api.x.ai/v1/chat/completions",
      host: "api.x.ai", modelVar: "PIXIE_XAI_MODEL",
      defaultModel: "grok-4-fast",
      keyStorage: "xttsearch.pixieXaiKey.v1",
      prefix: "xai- or grok_", placeholder: "xai-… (or grok_…)",
      quotaHint: "check your credits/limits at console.x.ai"
    },
    gemini: {
      id: "gemini", label: "Google Gemini", brain: "Gemini brain",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      host: "generativelanguage.googleapis.com", modelVar: "PIXIE_GEMINI_MODEL",
      defaultModel: "gemini-3.8-flash",
      keyStorage: "xttsearch.pixieGeminiKey.v1",
      prefix: "AQ.", placeholder: "AQ.… (or AIza…)",
      quotaHint: "check your free-tier limits in Google AI Studio"
    },
    pixiedev: {
      id: "pixiedev", label: "Pixie Dev (Gemini via XTT, suspended)", brain: "Gemini via XTT (suspended)",
      endpoint: "https://xttnotebook-main.vercel.app/api/chat",
      host: "xttnotebook-main.vercel.app", modelVar: "PIXIE_DEV_MODEL",
      defaultModel: "",
      keyStorage: "xttsearch.pixieDevKey.v1",
      prefix: "xtt_, xdev_, xtt.one_, xapi_ or pixiedev_",
      placeholder: "xtt_… / xdev_… / xtt.one_… / xapi_…",
      quotaHint: "Pixie APIs are suspended — replies were Google Gemini via an XTT proxy, not XTT's own model"
    }
  };
  function provider(id) { return PROVIDERS[id] || PROVIDERS.openai; }
  function detectProvider(key) {
    key = String(key || "").trim();
    /* XTT keys from api.xtt.one, by tier: xtt_ normal users,
       xdev_ Developer Accounts, xtt.one_ staff/verified/companies
       (also PIXIE CLI / PIXIE BUILD), xapi_ staff/verified/companies
       (most powerful, highest limits); pixiedev_ legacy founder keys.
       Limits rise with the tier. xtt.one_ is checked before xtt_ and
       its dot is escaped, so near-misses like xttxone_… or xtt.one-…
       don't match; a bare prefix with nothing after it isn't a key. */
    if (/^(xtt\.one_|xapi_|xdev_|xtt_|pixiedev_)\S/.test(key)) return "pixiedev";
    if (/^(xai-|grok_)/.test(key)) return "xai";
    if (/^nvapi-/.test(key)) return "nvidia";
    if (/^(AQ\.|AIza)/.test(key)) return "gemini";
    if (/^sk-/.test(key)) return "openai";
    return "";
  }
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

  function providerKey(id) {
    try { return (localStorage.getItem(provider(id).keyStorage) || "").trim(); }
    catch (e) { return ""; }
  }
  function saveProviderKey(id, key) {
    try {
      if (key) localStorage.setItem(provider(id).keyStorage, key);
      else localStorage.removeItem(provider(id).keyStorage);
    } catch (e) {}
  }
  function selectedProvider() {
    var saved = "";
    try { saved = localStorage.getItem(PROVIDER_KEY) || ""; } catch (e) {}
    if (PROVIDERS[saved]) return saved;
    /* Back-compat: existing OpenAI key users stay on OpenAI;
       everyone else starts on NVIDIA Build (free credits). */
    return providerKey("openai") ? "openai" : "nvidia";
  }
  function saveSelectedProvider(id) {
    try { localStorage.setItem(PROVIDER_KEY, provider(id).id); } catch (e) {}
  }
  function openAiKey() { return providerKey("openai"); }
  function saveOpenAiKey(key) { saveProviderKey("openai", key); }
  function maskKey(key) {
    return key ? "••••" + key.slice(-4) : "";
  }

  /* ---------- local brain fallback ---------- */
  /* Fallback only, for when pixie.js itself failed to load — the
     brain's smallTalkAnswer normally claims these first. Same
     equal-tier voice: Pixie helps in the project alongside Pixel
     and ChatGPT, she is not a mascot. */
  var SMALL_TALK = [
    [/^(hi|hello|hey|yo|hiya|howdy|greetings)\b/i, "Hello. I'm here and on the project — ask me about XTT, maths, dates, or just talk."],
    [/good (morning|afternoon|evening)/i, "Hello. What are we working on?"],
    [/how are you|how'?s it going|how are things|what'?s up|are you (okay|alright)/i, "Doing well, thanks. I'm helping with the XTT project alongside Pixel and ChatGPT — same team, same tier. How are you?"],
    [/who are you|your name/i, "I'm Pixie. I help with the XTT project alongside Pixel and ChatGPT — same tier, not a mascot. I know XTT's products and crunch numbers locally."],
    [/thank/i, "Anytime. That's what I'm here for."],
    [/bye|goodbye|good night|see you/i, "See you. Pixel, ChatGPT and I will keep the project warm."],
    [/joke/i, "Why did the search engine break up with the sponsored result? It was tired of being sold a relationship."],
    [/love you/i, "That's kind of you. I'm an AI teammate, so I'll take it as a five-star review and get back to work."],
    [/dumb|stupid|useless|brainwashed/i, "Fair criticism of the local brain, maybe — but I'm on the team with Pixel and ChatGPT, and I do know XTT cold. Try me on Paper Clash or a calculation."]
  ];
  function matureReply(text) {
    var P = (typeof window !== "undefined" && window.XTTPixie) || null;
    return (P && P.isMatureTopic && P.isMatureTopic(text))
      ? (P.MATURE_REPLY || "Sorry, I'm unable to help with mature topics.")
      : null;
  }
  function localReply(text, precomputedLocal) {
    var mature = matureReply(text);
    if (mature) return mature;
    var P = (typeof window !== "undefined" && window.XTTPixie) ||
            (typeof module !== "undefined" && module.exports && null);
    /* Local brain first (jokes/knock-knock are stateful and must not
       be shadowed by the small-talk one-liners). Callers that already
       ran localAnswer pass it in so joke state advances exactly once
       per message — checking-then-replying used to double-advance. */
    var local = arguments.length >= 2 ? precomputedLocal
      : (P && P.localAnswer ? P.localAnswer(text) : null);
    if (local && P) {
      return P.composeText(local, local.kind, local.headline, local.text, text);
    }
    for (var i = 0; i < SMALL_TALK.length; i++) {
      if (SMALL_TALK[i][0].test(text)) return SMALL_TALK[i][1];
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
    "honestly instead of inventing. Never claim to be human. " +
    "Only tell a math joke when the user explicitly asks for a math joke; " +
    "a general joke request gets a non-math joke. " +
    "For mature or explicit sexual topics, reply only: \"Sorry, I'm unable " +
    "to help with mature topics. If there's anything else you'd like to know, " +
    "feel free to ask! Think this was blocked by mistake? Contact XTT at " +
    "helloitsmilan_@xtt.one or submit a ticket and we'll take a look.\"";

  function askPixieDev(history, key) {
    var prov = provider("pixiedev");
    var messages = history.slice(-MAX_SEND).map(function (m) {
      return { role: m.role, content: m.content };
    });
    return fetch(prov.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-pixie-key": key
      },
      body: JSON.stringify({ messages: messages, system: SYSTEM_PROMPT })
    }).catch(function () {
      var err = new Error(prov.label + " couldn't be reached from your browser (network/CORS)");
      err.code = "cors_or_network"; err.provider = prov.id;
      throw err;
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.ok && data.reply) return String(data.reply).trim();
        var err;
        if (r.status === 401) {
          err = new Error(prov.label + " rejected that key (401) — check it and try again");
          err.code = "invalid_key"; err.status = 401;
        } else if (r.status === 429) {
          err = new Error(prov.label + " rate limit (429) — too many requests, wait a bit and try again");
          err.code = "rate_limit"; err.status = 429;
        } else {
          err = new Error(data.error ? prov.label + ": " + data.error : prov.label + " said " + r.status);
          err.code = "provider_error"; err.status = r.status;
        }
        err.provider = prov.id;
        throw err;
      });
    });
  }
  function askProvider(history, providerId, key) {
    var prov = provider(providerId);
    if (prov.id === "pixiedev") return askPixieDev(history, key);
    var model = (typeof window !== "undefined" && window[prov.modelVar]) || prov.defaultModel;
    var messages = [{ role: "system", content: SYSTEM_PROMPT }].concat(
      history.slice(-MAX_SEND).map(function (m) {
        return { role: m.role, content: m.content };
      }));
    return fetch(prov.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + key
      },
      body: JSON.stringify({ model: model, messages: messages, temperature: 0.8 })
    }).catch(function (netErr) {
      /* Browsers hide the reason; NVIDIA Build in particular is known
         to block direct browser CORS preflight calls. Say so honestly
         instead of pretending the key is wrong. */
      var err = new Error(prov.label + " couldn't be reached from your browser" +
        (prov.id === "nvidia"
          ? " — NVIDIA Build may block direct browser (CORS) calls, so this may need a proxy"
          : " (network/CORS)"));
      err.code = "cors_or_network"; err.provider = prov.id;
      throw err;
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        var reply = data && data.choices && data.choices[0] &&
                    data.choices[0].message && data.choices[0].message.content;
        if (r.ok && reply) return String(reply).trim();
        var errObj = (data && data.error) || {};
        var msg = (typeof errObj === "string" ? errObj : errObj.message) || data.detail || "";
        var code = String(errObj.code || errObj.type || data.code || "");
        var err;
        if (r.status === 429 && /insufficient_quota|quota|billing|credit|exhausted/i.test(code + " " + msg)) {
          err = new Error(prov.label + " key hit its limit (" + prov.quotaHint + ")");
          err.code = "insufficient_quota"; err.status = 429;
        } else if (r.status === 429) {
          err = new Error(prov.label + " rate limit (429) — too many requests, wait a bit and try again");
          err.code = "rate_limit"; err.status = 429;
        } else if (r.status === 401 || r.status === 403) {
          err = new Error(prov.label + " rejected that key (" + r.status + ") — check it and try again");
          err.code = "invalid_key"; err.status = r.status;
        } else {
          err = new Error(msg ? prov.label + ": " + msg : prov.label + " said " + r.status);
          err.code = code || "provider_error"; err.status = r.status;
        }
        err.provider = prov.id;
        throw err;
      });
    });
  }
  function askOpenAI(history, key) { return askProvider(history, "openai", key); }
  function askNvidia(history, key) { return askProvider(history, "nvidia", key); }
  function askGemini(history, key) { return askProvider(history, "gemini", key); }
  function askXai(history, key) { return askProvider(history, "xai", key); }
  function askPixieDevKey(history, key) { return askProvider(history, "pixiedev", key); }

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
    var prov = provider(err && err.provider);
    var label = (err && err.provider) ? prov.label : (source || "ChatGPT brain");
    if (err && err.code === "insufficient_quota")
      return label + " key hit its limit (" + prov.quotaHint + ") — switching to free brain";
    if (err && err.code === "rate_limit")
      return label + " rate limit hit (too many requests — wait a bit) — switching to free brain";
    if (err && err.code === "invalid_key")
      return label + " rejected that key — check it below. Switching to free brain";
    if (err && err.code === "cors_or_network")
      return err.message + " — switching to free brain";
    return label + " didn't answer (" + (err && err.message) + ") — switching to free brain";
  }
  function askWithFallback(history, text, opts) {
    var mature = matureReply(text);
    if (mature) return Promise.resolve({ reply: mature, notices: [], brain: "mature-filter" });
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
      var provId = provider(opts.provider).id;
      return askProvider(history, provId, opts.key).then(function (reply) {
        return { reply: reply, notices: notices, brain: provId };
      }).catch(function (err) {
        notices.push(noticeFor(err, provider(provId).label)); return freeBrain();
      });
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
    var providerSelect = document.querySelector("[data-provider]");
    var keyStatus = document.querySelector("[data-key-status]");
    var P = window.XTTPixie;

    var history = [];
    try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (e) {}
    if (!Array.isArray(history)) history = [];

    function save() {
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_HISTORY))); } catch (e) {}
    }
    function refreshNotice() {
      var provId = selectedProvider();
      var prov = provider(provId);
      var key = providerKey(provId);
      var url = apiUrl();
      if (providerSelect) providerSelect.value = provId;
      if (keyInput) {
        keyInput.placeholder = prov.placeholder;
        keyInput.setAttribute("aria-label", "Your " + prov.label + " API key");
        if (document.activeElement !== keyInput) keyInput.value = "";
      }
      if (key) {
        notice.innerHTML = prov.id === "pixiedev"
          ? "Pixie's <strong>" + esc(prov.brain) + "</strong> is connected — the " +
            "<strong>Google Gemini via an XTT proxy</strong> (Google's model, not XTT's; Pixie APIs suspended) with your XTT key (" + esc(maskKey(key)) + "), " +
            "stored only in this browser and sent only to " + esc(prov.host) + ". " +
            "XTT/maths questions still answer locally, free."
          : "Pixie's <strong>" + esc(prov.brain) + "</strong> is connected with " +
            "<strong>your own " + esc(prov.label) + " key</strong> (" + esc(maskKey(key)) + "), " +
            "stored only in this browser and sent only to " + esc(prov.host) + ". " +
            "XTT/maths questions still answer locally, free.";
      } else if (url) {
        notice.innerHTML = "Pixie's big brain is connected via a configured proxy. " +
          "Messages go to that proxy; history stays in your browser.";
      } else {
        notice.innerHTML = "Pixie is running on her <strong>free brain</strong> (Pollinations, no key needed) " +
          "plus her local XTT/maths tricks. Free brain is rate-limited, so she may " +
          "occasionally fall back to local answers. Bring your own key below " +
          "(NVIDIA Build / Gemini / Grok / OpenAI) for a bigger brain. Pixie APIs are suspended.";
      }
      if (keyStatus) {
        var saved = Object.keys(PROVIDERS).filter(function (id) { return providerKey(id); })
          .map(function (id) { return provider(id).label; });
        keyStatus.textContent = key
          ? prov.label + " key saved in this browser (" + maskKey(key) + "). Clear key removes it."
          : "No " + prov.label + " key saved — Pixie uses the free brain." +
            (saved.length ? " (Saved for: " + saved.join(", ") + " — switch the picker to use it.)" : "");
      }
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
      if (window.XTTExplore57) window.XTTExplore57.record(text);
      bubble("user", text);
      save();
      var typing = bubble("assistant", "Pixie is thinking…");
      typing.classList.add("chat-typing");
      var provId = selectedProvider();
      var key = providerKey(provId);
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
      var mature = matureReply(text);
      if (mature) {
        setTimeout(function () { done(mature); }, 350);
        return;
      }
      var P2 = window.XTTPixie;
      var local = P2 && P2.localAnswer ? P2.localAnswer(text) : null;
      var smallTalk = SMALL_TALK.some(function (pair) { return pair[0].test(text); });
      if (local || smallTalk) {
        /* XTT / maths / dates / greetings: instant, saves free-brain quota */
        setTimeout(function () { done(localReply(text, local)); }, 350);
      } else {
        askWithFallback(history, text, { key: key, provider: provId, url: url }).then(function (res) {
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
      if (P && P.resetJokeState) P.resetJokeState();
    });
    if (providerSelect) providerSelect.addEventListener("change", function () {
      saveSelectedProvider(providerSelect.value);
      refreshNotice();
      var prov = provider(selectedProvider());
      bubble("assistant", providerKey(prov.id)
        ? prov.label + " brain selected — your saved key (" + maskKey(providerKey(prov.id)) + ") is on."
        : prov.label + " selected. Paste your " + prov.placeholder.replace(/…/g, "") +
          " key below, or keep chatting on my free brain.");
    });
    var keyForm = document.querySelector("[data-key-form]");
    if (keyForm) keyForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = keyInput ? keyInput.value.trim() : "";
      var provId = selectedProvider();
      var prov = provider(provId);
      if (!v) {
        bubble("assistant", "Paste your " + prov.label + " key first — it starts with " +
          prov.prefix + ". It stays in this browser, promise.");
        return;
      }
      var detected = detectProvider(v);
      if (!detected) {
        bubble("assistant", "That doesn't look like a Pixie Dev (xtt_, xdev_, xtt.one_, xapi_ or pixiedev_), OpenAI (sk-), NVIDIA (nvapi-), " +
          "Gemini (AQ. or AIza) or Grok (xai- or grok_) key. Nothing saved.");
        return;
      }
      if (detected !== provId) {
        /* Pasted a different provider's key: switch the picker for them. */
        provId = detected; prov = provider(provId);
        saveSelectedProvider(provId);
      }
      saveProviderKey(provId, v);
      if (keyInput) keyInput.value = "";
      refreshNotice();
      bubble("assistant", prov.label + " key saved — in this browser only. " +
        prov.brain + " on. Say something clever and watch me keep up." +
        (provId === "nvidia"
          ? " Heads-up: NVIDIA may block direct browser calls; if it does, I'll say so and use my free brain."
          : ""));
    });
    var keyClear = document.querySelector("[data-key-clear]");
    if (keyClear) keyClear.addEventListener("click", function () {
      var prov = provider(selectedProvider());
      saveProviderKey(prov.id, "");
      if (keyInput) keyInput.value = "";
      refreshNotice();
      bubble("assistant", prov.label + " key cleared from this browser. Back to my free brain.");
    });

    renderAll();
    refreshNotice();
    var q = new URLSearchParams(location.search).get("q");
    if (q) { input.value = q; }
    input.focus();
  }

  var api = { localReply: localReply, matureReply: matureReply, apiUrl: apiUrl, askProxy: askProxy, askProvider: askProvider, askOpenAI: askOpenAI, askNvidia: askNvidia, askGemini: askGemini, askXai: askXai, askPixieDev: askPixieDevKey, askPollinations: askPollinations, askWithFallback: askWithFallback, noticeFor: noticeFor, openAiKey: openAiKey, saveOpenAiKey: saveOpenAiKey, providerKey: providerKey, saveProviderKey: saveProviderKey, selectedProvider: selectedProvider, saveSelectedProvider: saveSelectedProvider, detectProvider: detectProvider, PROVIDERS: PROVIDERS, maskKey: maskKey, SYSTEM_PROMPT: SYSTEM_PROMPT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") {
    window.XTTPixieChat = api;
    if (typeof document !== "undefined") {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
      else init();
    }
  }
})();
