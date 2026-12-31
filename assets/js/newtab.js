/* XTT Search — minimal new tab page: logo, search bar, Pixie stars, settings. */
(function () {
  "use strict";
  var X = window.XTTSearch;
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

  function openSettings() {
    X.openModal(settings, function (s) { settings = s; });
  }
  document.querySelector("[data-open-settings]").addEventListener("click", openSettings);
  if (window.location.hash === "#settings") openSettings();
})();
