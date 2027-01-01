/* XTT Search — results page, powered by explore57, starring Pixie.
   explore57 is the search engine behind XTT Search (it replaced the
   old Wikipedia-only results): primary results are the explore57
   local index (XTT sites) merged with DuckDuckGo Instant/related.
   If that yields fewer than 3 results, explore57 pulls more from a
   public search engine — DuckDuckGo HTML via the Jina reader, then
   Bing RSS via AllOrigins — labelled as public-web results. If both
   are unreachable, honest link cards to public engines are shown.
   No Wikipedia in the results. Pixie still reads her sources
   (DuckDuckGo + Wikipedia) for her answer card, KB/local first.
   No sponsored results. Google is never scraped — we only link to its
   plain Web tab (udm=14) when you choose it. */
(function () {
  "use strict";
  var X = window.XTTSearch;
  var Pixie = window.XTTPixie;
  var settings = X.loadSettings();
  X.applySettings(settings);

  /* Canonical URL is /keyword:<query>; /search/?q=<query> is legacy
     (and where the 404 router lands). Rewrite legacy to canonical
     in place — no reload, no extra history entry. */
  var q = X.queryFromLocation(window.location);
  if (q && X.isLegacySearchPath(window.location.pathname) &&
      window.history && window.history.replaceState) {
    window.history.replaceState(null, "", X.keywordUrl(q));
  }

  var input = document.querySelector("[data-search-input]");
  var list = document.querySelector("[data-suggestions]");
  input.value = q;
  X.attachSearchBox({ input: input, list: list, settings: settings });
  document.querySelector("[data-search-form]").addEventListener("submit", function (ev) {
    ev.preventDefault();
    X.submitQuery(input.value, settings);
  });
  document.querySelector("[data-open-settings]").addEventListener("click", function () {
    X.openModal(settings, function (s) { settings = s; });
  });

  var main = document.querySelector("[data-results]");

  if (!q) {
    main.innerHTML =
      '<div class="card empty-card"><h3>Nothing to search yet</h3>' +
      '<p>Type something above, or head back to the new tab page.</p>' +
      '<p style="margin-top:16px"><a class="btn" href="/">Open XTT Search home</a></p></div>';
    return;
  }

  /* Direct bang links work too: /keyword:!yt+cats (legacy ?q= form as well) */
  var bang = X.parseBang(q);
  if (bang) { window.location.replace(bang.url); return; }

  document.title = q + " — XTT Search";
  X.addHistory(q, settings);

  var target = settings.openInNewTab ? ' target="_blank" rel="noopener"' : ' rel="noopener"';

  function engineButtons() {
    return '<div class="engine-row">' +
      '<a class="btn" href="' + X.escapeHtml(X.googleWebUrl(q)) + '"' + target + ">Google Web (no sponsored) ↗</a>" +
      '<a class="btn ghost" href="https://duckduckgo.com/?q=' + X.enc(q) + '"' + target + ">DuckDuckGo ↗</a>" +
      '<a class="btn ghost" href="https://www.bing.com/search?q=' + X.enc(q) + '"' + target + ">Bing ↗</a>" +
      '<a class="btn ghost" href="https://search.brave.com/search?q=' + X.enc(q) + '"' + target + ">Brave ↗</a>" +
      "</div>";
  }

  main.innerHTML =
    '<h1 class="query-title"><span class="shine">' + X.escapeHtml(q) + "</span></h1>" +
    '<p class="query-sub"><strong>Powered by explore57</strong>, XTT\'s own search engine. ' +
    "<strong>No sponsored results.</strong> explore57 searches its index and DuckDuckGo first; " +
    "if it finds too little, it pulls more from a public search engine. Pixie answers at the top.</p>" +
    '<div class="filter-row" role="group" aria-label="Filter results">' +
    ["all", "pixie", "explore57", "web"].map(function (f, i) {
      var label = { all: "All", pixie: "Pixie", explore57: "explore57", web: "Public web" }[f];
      return '<button type="button" class="filter-chip" data-filter="' + f +
        '" aria-pressed="' + (i === 0) + '">' + label + "</button>";
    }).join("") + "</div>" +
    '<section data-section="pixie" aria-label="Pixie answer"></section>' +
    '<section data-section="explore57" aria-label="explore57 results"></section>' +
    '<section data-section="web" aria-label="Public web results" hidden></section>';

  Array.prototype.forEach.call(main.querySelectorAll("[data-filter]"), function (chip) {
    chip.addEventListener("click", function () {
      var f = chip.getAttribute("data-filter");
      Array.prototype.forEach.call(main.querySelectorAll("[data-filter]"), function (c) {
        c.setAttribute("aria-pressed", String(c === chip));
      });
      Array.prototype.forEach.call(main.querySelectorAll("[data-section]"), function (sec) {
        var name = sec.getAttribute("data-section");
        /* public results already appear inside explore57 under All */
        sec.hidden = f === "all" ? name === "web" : f !== name;
      });
    });
  });

  function section(name) { return main.querySelector('[data-section="' + name + '"]'); }

  function resultCard(item) {
    var url = X.safeUrl(item.url);
    if (!url) return "";
    return '<article class="card">' +
      (item.thumb ? '<img class="thumb" src="' + X.escapeHtml(X.safeUrl(item.thumb)) +
        '" alt="" loading="lazy" onerror="this.remove()">' : "") +
      '<p class="source">' + X.escapeHtml(item.source || X.hostOf(url)) + "</p>" +
      '<h3><a href="' + X.escapeHtml(url) + '"' + target + ">" + X.escapeHtml(item.title) + "</a></h3>" +
      (item.text ? "<p>" + X.escapeHtml(item.text) + "</p>" : "") +
      "</article>";
  }


  /* ---- explore57: the primary results engine ----
     Local index renders instantly; DuckDuckGo Instant/related merges
     in when it lands. Fewer than 3 total triggers the public-engine
     pull (see pullPublicWeb). */
  var E57 = window.XTTExplore57 || {};
  var localHits = E57.searchIndex ? E57.searchIndex(q, 8) : [];
  var webHits = [];       /* from DDG Instant/related */
  var publicHits = [];    /* from the public-engine fallback pull */
  var publicVia = "";     /* which public engine supplied them */
  var publicState = "idle"; /* idle | pulling | done | failed */

  function renderExplore57() {
    var seen = {};
    var primary = E57.dedupe ? E57.dedupe(localHits.concat(webHits), seen)
      : localHits.concat(webHits);
    var extra = E57.dedupe ? E57.dedupe(publicHits, seen) : publicHits;
    var html = '<h2 class="section-label">Results · powered by explore57</h2>';
    if (primary.length) html += primary.map(resultCard).join("");
    if (publicState === "pulling")
      html += '<div class="card"><p>explore57 found ' +
        (primary.length ? "only " + primary.length + " result" + (primary.length === 1 ? "" : "s") : "nothing yet") +
        " — pulling more from a public search engine…</p></div>";
    if (extra.length)
      html += '<h2 class="section-label">More from the public web' +
        (publicVia ? " via " + X.escapeHtml(publicVia) : "") + "</h2>" +
        extra.map(resultCard).join("");
    if (!primary.length && !extra.length && publicState === "done")
      html += '<div class="card"><h3>explore57 found nothing for that</h3>' +
        "<p>Try different words, or continue on a public search engine below.</p></div>";
    if (publicState === "failed")
      html += '<div class="card"><h3>Couldn\'t pull public results inline</h3>' +
        "<p>explore57 tried DuckDuckGo and Bing but neither answered from your browser " +
        "(they block direct reads). Open the same search on a public engine instead:</p>" +
        engineButtons() + "</div>";
    else if (publicState === "done" || primary.length >= 3)
      html += '<div class="card"><h3>Keep exploring</h3>' +
        "<p>Same search on a public engine — Google opens its plain Web tab " +
        "(<code>udm=14</code>), linked, never scraped.</p>" + engineButtons() + "</div>";
    section("explore57").innerHTML = html;
    /* mirror public results into their own filterable section */
    section("web").innerHTML = extra.length
      ? '<h2 class="section-label">Public web' + (publicVia ? " via " + X.escapeHtml(publicVia) : "") +
        "</h2>" + extra.map(resultCard).join("")
      : "";
  }
  renderExplore57();

  function fetchText(url, ms) {
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 7000) : null;
    return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).catch(function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  /* Public-engine pull, only when explore57 + DDG Instant found < 3.
     DuckDuckGo HTML through the Jina reader (CORS-friendly), then
     Bing RSS through AllOrigins. The query is sent to that public
     engine/proxy only in this fallback case. */
  function pullPublicWeb() {
    if (publicState !== "idle") return;
    publicState = "pulling"; renderExplore57();
    var ddgHtml = "https://html.duckduckgo.com/html/?q=" + X.enc(q);
    fetchText("https://r.jina.ai/" + ddgHtml)
      .then(function (md) {
        var hits = E57.parseDuckMarkdown ? E57.parseDuckMarkdown(md, 8) : [];
        if (!hits.length) throw new Error("empty");
        publicHits = hits; publicVia = "DuckDuckGo";
      })
      .catch(function () {
        var rss = "https://www.bing.com/search?format=rss&q=" + X.enc(q);
        return fetchText("https://api.allorigins.win/raw?url=" + encodeURIComponent(rss))
          .then(function (xml) {
            var hits = E57.parseBingRss ? E57.parseBingRss(xml, 8) : [];
            if (!hits.length) throw new Error("empty");
            publicHits = hits; publicVia = "Bing";
          });
      })
      .then(function () { publicState = "done"; renderExplore57(); })
      .catch(function () { publicState = "failed"; renderExplore57(); });
  }

  /* ---- Pixie: reads DuckDuckGo + Wikipedia live, answers with sources ---- */
  var officialHtml = "";
  function renderPixie(answer, extraHtml) {
    var sec = section("pixie");
    sec.innerHTML = '<h2 class="section-label">Pixie</h2>' + Pixie.cardHtml(answer) +
      (extraHtml || "") + officialHtml;
    var textEl = sec.querySelector("[data-pixie-text]");
    if (textEl) Pixie.typeText(textEl, answer.text);
    Array.prototype.forEach.call(sec.querySelectorAll("[data-pixie-followup]"), function (btn) {
      btn.addEventListener("click", function () {
        X.submitQuery(btn.getAttribute("data-pixie-followup"), settings);
      });
    });
  }

  /* Local tricks (calculator / units / dates) answer instantly,
     before any network source comes back. */
  var local = Pixie.localAnswer(q);
  /* Pass the precomputed local answer: re-running localAnswer would
     advance Pixie's knock-knock joke state a second time. */
  if (local) renderPixie(Pixie.composeAnswer(q, null, null, local));
  else section("pixie").innerHTML =
    '<h2 class="section-label">Pixie</h2>' + Pixie.cardHtml("thinking");

  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  /* DuckDuckGo Instant Answer API (CORS-enabled) — one of Pixie's sources */
  var ddgPromise = fetchJson("https://api.duckduckgo.com/?q=" + X.enc(q) +
    "&format=json&no_html=1&no_redirect=1&skip_disambig=1&t=xttsearch")
    .catch(function () { return null; });

  /* Wikipedia API — Pixie's source only. Never rendered as results:
     explore57 results are the XTT index + DuckDuckGo below. */
  var wikiPromise = fetchJson("https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*" +
    "&generator=search&gsrsearch=" + X.enc(q) + "&gsrlimit=8&gsrnamespace=0" +
    "&prop=extracts|info|pageimages&exintro=1&explaintext=1&exsentences=3" +
    "&inprop=url&piprop=thumbnail&pithumbsize=208")
    .then(function (d) {
      var pages = (d.query && d.query.pages) ? Object.values(d.query.pages) : [];
      pages.sort(function (a, b) { return (a.index || 99) - (b.index || 99); });
      return pages;
    })
    .catch(function () { return null; });

  ddgPromise.then(function (d) {
    if (d) {
      /* Official site + related topics merge into explore57 results */
      var topics = [];
      (d.Results || []).forEach(function (r) { topics.push(r); });
      (d.RelatedTopics || []).forEach(function (t) {
        if (t.Topics) t.Topics.forEach(function (sub) { topics.push(sub); });
        else topics.push(t);
      });
      webHits = topics.filter(function (t) { return t.FirstURL && t.Text; })
        .map(function (t) {
          var text = stripTags(t.Text), split = text.indexOf(" - ");
          return {
            title: split > 0 ? text.slice(0, split) : text,
            text: split > 0 ? text.slice(split + 3) : "",
            url: t.FirstURL, source: X.hostOf(t.FirstURL),
            thumb: t.Icon && t.Icon.URL ? t.Icon.URL : ""
          };
        });
      if (E57.dedupe) webHits = E57.dedupe(webHits); /* drops Wikipedia too */
      var official = (d.Results || []).map(function (r) {
        return resultCard({ title: stripTags(r.Text), text: "", url: r.FirstURL, source: X.hostOf(r.FirstURL) });
      }).join("");
      if (official) {
        officialHtml = '<h2 class="section-label">Official site</h2>' + official;
        if (!section("pixie").querySelector("[data-pixie-official]")) {
          var holder = document.createElement("div");
          holder.setAttribute("data-pixie-official", "");
          holder.innerHTML = officialHtml;
          section("pixie").appendChild(holder);
        }
      }
    }
    renderExplore57();
    var count = (E57.dedupe ? E57.dedupe(localHits.concat(webHits)) : localHits.concat(webHits)).length;
    if (!E57.needsFallback || E57.needsFallback(count)) pullPublicWeb();
    else { publicState = "done"; renderExplore57(); }
  });


  /* Pixie speaks once both sources have had their say (local answers
     already spoke; she only re-speaks if a source adds something). */
  Promise.all([ddgPromise, wikiPromise]).then(function (res) {
    var ddg = res[0], pages = res[1];
    var topWiki = pages && pages.length ? {
      title: pages[0].title,
      extract: (pages[0].extract || "").trim(),
      fullurl: pages[0].fullurl || ""
    } : null;
    if (local) return; /* calculator/calendar already answered */
    var answer = Pixie.composeAnswer(q, ddg, topWiki);
    var facts = ddg ? factGrid(ddg.Infobox) : "";
    renderPixie(answer, facts
      ? '<div class="card"><h3>Quick facts</h3>' + facts + "</div>" : "");
  });

  function factGrid(infobox) {
    if (!infobox || !Array.isArray(infobox.content)) return "";
    var rows = infobox.content.filter(function (c) {
      return c && c.label && typeof c.value === "string" && c.value.trim();
    }).slice(0, 6);
    if (!rows.length) return "";
    return '<dl class="fact-grid">' + rows.map(function (c) {
      return "<div><dt>" + X.escapeHtml(c.label) + "</dt><dd>" + X.escapeHtml(c.value) + "</dd></div>";
    }).join("") + "</dl>";
  }

  function stripTags(s) {
    var el = document.createElement("div");
    el.innerHTML = String(s || "");
    return (el.textContent || "").trim();
  }
})();
