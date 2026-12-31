/* XTT Search — new tab page */
(function () {
  "use strict";
  var X = window.XTTSearch;
  var Pixie = window.XTTPixie;
  var settings = X.loadSettings();
  X.applySettings(settings);

  var input = document.querySelector("[data-search-input]");
  var list = document.querySelector("[data-suggestions]");
  X.attachSearchBox({ input: input, list: list, settings: settings });
  document.querySelector("[data-search-form]").addEventListener("submit", function (ev) {
    ev.preventDefault();
    X.submitQuery(input.value, settings);
  });
  if (window.matchMedia("(pointer:fine)").matches) input.focus();

  /* clock + date + greeting (device local time — no fake data) */
  var clockEl = document.querySelector("[data-clock]");
  var dateEl = document.querySelector("[data-date]");
  var greetEl = document.querySelector("[data-greeting]");
  function tick() {
    var now = new Date();
    var h = now.getHours();
    var shown = settings.clock24h ? h : ((h + 11) % 12) + 1;
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var time = (settings.clock24h ? pad(shown) : shown) + ":" + pad(now.getMinutes());
    if (settings.showSeconds) time += ":" + pad(now.getSeconds());
    if (!settings.clock24h) time += h >= 12 ? " PM" : " AM";
    clockEl.textContent = time;
    dateEl.textContent = now.toLocaleDateString(undefined, {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    greetEl.innerHTML =
      (h < 5 ? "Still up? " : h < 12 ? "Good morning. " : h < 18 ? "Good afternoon. " : "Good evening. ") +
      '<span class="shine">Search anything.</span>';
  }
  tick();
  window.setInterval(tick, 1000);

  /* shortcuts */
  var grid = document.querySelector("[data-shortcuts]");
  function renderShortcuts() {
    var custom = X.getCustomShortcuts();
    var all = X.DEFAULT_SHORTCUTS.map(function (s) { return { s: s, custom: -1 }; })
      .concat(custom.map(function (s, i) { return { s: s, custom: i }; }));
    grid.innerHTML = all.map(function (item) {
      var s = item.s;
      return '<a class="shortcut" href="' + X.escapeHtml(X.safeUrl(s.url)) + '">' +
        '<span class="mark" aria-hidden="true">' + X.escapeHtml(s.mark || s.name.charAt(0)) + "</span>" +
        '<span class="name">' + X.escapeHtml(s.name) + "</span>" +
        (item.custom >= 0
          ? '<button type="button" class="remove" data-remove="' + item.custom +
            '" aria-label="Remove shortcut ' + X.escapeHtml(s.name) + '">✕</button>'
          : "") +
        "</a>";
    }).join("");
    Array.prototype.forEach.call(grid.querySelectorAll("[data-remove]"), function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        var listNow = X.getCustomShortcuts();
        listNow.splice(Number(btn.getAttribute("data-remove")), 1);
        X.saveCustomShortcuts(listNow);
        renderShortcuts();
      });
    });
  }
  renderShortcuts();
  document.addEventListener("xtt:shortcuts-changed", renderShortcuts);

  /* recent searches */
  var recentEl = document.querySelector("[data-recent]");
  function renderRecent() {
    var h = settings.saveHistory ? X.getHistory().slice(0, 6) : [];
    recentEl.innerHTML = h.map(function (q) {
      return '<button type="button" class="chip" data-recent-q="' + X.escapeHtml(q) + '">↺ ' +
        X.escapeHtml(q) + "</button>";
    }).join("");
    recentEl.hidden = !h.length;
    Array.prototype.forEach.call(recentEl.querySelectorAll("[data-recent-q]"), function (btn) {
      btn.addEventListener("click", function () {
        X.submitQuery(btn.getAttribute("data-recent-q"), settings);
      });
    });
  }
  renderRecent();
  document.addEventListener("xtt:history-cleared", renderRecent);

  /* Pixie greeting (toggle in Settings -> New tab page) */
  var pixieEl = document.querySelector("[data-pixie-slot]");
  function renderPixieGreeting() {
    if (!pixieEl) return;
    if (!settings.pixieGreeting) { pixieEl.innerHTML = ""; pixieEl.hidden = true; return; }
    pixieEl.hidden = false;
    pixieEl.innerHTML = Pixie.greetingHtml(new Date());
    Array.prototype.forEach.call(pixieEl.querySelectorAll("[data-pixie-example]"), function (btn) {
      btn.addEventListener("click", function () {
        X.submitQuery(btn.getAttribute("data-pixie-example"), settings);
      });
    });
  }
  renderPixieGreeting();

  document.querySelector("[data-open-settings]").addEventListener("click", function () {
    X.openModal(settings, function (s) { settings = s; tick(); renderRecent(); renderPixieGreeting(); });
  });
  if (window.location.hash === "#settings") {
    X.openModal(settings, function (s) { settings = s; tick(); renderRecent(); renderPixieGreeting(); });
  }
})();
