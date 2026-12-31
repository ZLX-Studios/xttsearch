/* XTT Search — results page, starring Pixie.
   Pixie replaces the old Instant Answer card: she reads the DuckDuckGo
   Instant Answer API + Wikipedia live, adds local calculator / unit /
   date / definition tricks, and answers with sources cited.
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
      '<a class="btn ghost" href="https://en.wikipedia.org/w/index.php?search=' + X.enc(q) + '"' + target + ">Wikipedia ↗</a>" +
      "</div>";
  }

  main.innerHTML =
    '<h1 class="query-title"><span class="shine">' + X.escapeHtml(q) + "</span></h1>" +
    '<p class="query-sub"><strong>No sponsored results.</strong> Pixie reads DuckDuckGo and ' +
    "Wikipedia live and answers with sources. For the full web, open Google's plain Web tab — linked, never scraped.</p>" +
    '<div class="filter-row" role="group" aria-label="Filter results">' +
    ["all", "pixie", "wikipedia", "related"].map(function (f, i) {
      var label = { all: "All", pixie: "Pixie", wikipedia: "Wikipedia", related: "Related" }[f];
      return '<button type="button" class="filter-chip" data-filter="' + f +
        '" aria-pressed="' + (i === 0) + '">' + label + "</button>";
    }).join("") + "</div>" +
    '<section data-section="pixie" aria-label="Pixie answer"></section>' +
    '<section data-section="wikipedia" aria-label="Wikipedia results">' +
    '<div class="skeleton" aria-hidden="true"><div class="bar short"></div><div class="bar"></div><div class="bar mid"></div></div></section>' +
    '<section data-section="related" aria-label="Related topics"></section>' +
    '<section data-section="web" aria-label="More on the web">' +
    '<h2 class="section-label">More on the web</h2><div class="card">' +
    "<h3>Full web results</h3><p>Pixie answers from live sources and XTT Search shows encyclopedia results itself. " +
    "For everything else, continue on a full search engine — the Google link opens its Web tab " +
    "(<code>udm=14</code>), the plain results view without sponsored blocks.</p>" +
    engineButtons() + "</div></section>";

  Array.prototype.forEach.call(main.querySelectorAll("[data-filter]"), function (chip) {
    chip.addEventListener("click", function () {
      var f = chip.getAttribute("data-filter");
      Array.prototype.forEach.call(main.querySelectorAll("[data-filter]"), function (c) {
        c.setAttribute("aria-pressed", String(c === chip));
      });
      Array.prototype.forEach.call(main.querySelectorAll("[data-section]"), function (sec) {
        var name = sec.getAttribute("data-section");
        sec.hidden = !(f === "all" || f === name || name === "web");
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
  if (local) renderPixie(Pixie.composeAnswer(q, null, null));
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

  /* Wikipedia API (origin=* for CORS) — Pixie's other source + results */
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
    if (!d) { section("related").innerHTML = ""; return; }
    /* Official site + related topics still come from DuckDuckGo */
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
    var topics = [];
    (d.RelatedTopics || []).forEach(function (t) {
      if (t.Topics) t.Topics.forEach(function (sub) { topics.push(sub); });
      else topics.push(t);
    });
    var seen = {};
    var cards = topics.filter(function (t) {
      if (!t.FirstURL || !t.Text || seen[t.FirstURL]) return false;
      seen[t.FirstURL] = 1; return true;
    }).slice(0, 8).map(function (t) {
      var text = stripTags(t.Text);
      var split = text.indexOf(" - ");
      return resultCard({
        title: split > 0 ? text.slice(0, split) : text,
        text: split > 0 ? text.slice(split + 3) : "",
        url: t.FirstURL,
        source: X.hostOf(t.FirstURL),
        thumb: t.Icon && t.Icon.URL ? t.Icon.URL : ""
      });
    }).join("");
    section("related").innerHTML = cards
      ? '<h2 class="section-label">Related topics</h2>' + cards : "";
  });

  wikiPromise.then(function (pages) {
    if (pages === null) {
      section("wikipedia").innerHTML =
        '<h2 class="section-label">Wikipedia</h2><div class="card">' +
        "<h3>Wikipedia is unreachable right now</h3>" +
        "<p>The Wikipedia API did not respond. Pixie and the full-web links still work.</p></div>";
      return;
    }
    if (!pages.length) {
      section("wikipedia").innerHTML =
        '<h2 class="section-label">Wikipedia</h2><div class="card">' +
        "<h3>No Wikipedia articles match</h3><p>Try fewer words, or use the full-web links below.</p></div>";
      return;
    }
    section("wikipedia").innerHTML = '<h2 class="section-label">Wikipedia</h2>' + pages.map(function (p) {
      return resultCard({
        title: p.title,
        text: (p.extract || "").trim(),
        url: p.fullurl || ("https://en.wikipedia.org/wiki/" + X.enc(p.title.replace(/ /g, "_"))),
        source: "en.wikipedia.org",
        thumb: p.thumbnail && p.thumbnail.source ? p.thumbnail.source : ""
      });
    }).join("");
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
