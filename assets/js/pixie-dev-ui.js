/* Pixie Dev page UI: chat + training panel + stats/log + import/export. */
(function () {
  "use strict";
  var D = window.XTTPixieDev;
  var db = D.load();
  var $ = function (s) { return document.querySelector(s); };
  var esc = D.esc;

  var logEl = $("[data-dev-log]"), form = $("[data-dev-form]"),
      input = $("[data-dev-input]");

  function bubble(who, text, meta) {
    var row = document.createElement("div");
    row.className = "chat-row " + (who === "user" ? "user" : "assistant");
    row.innerHTML = '<div class="chat-bubble">' + esc(text) +
      (meta ? '<div class="dev-meta">' + esc(meta) + "</div>" : "") + "</div>";
    logEl.appendChild(row);
    logEl.scrollTop = logEl.scrollHeight;
    return row;
  }
  function renderStats() {
    var s = db.stats;
    var acc = s.asked ? Math.round((s.answered / s.asked) * 100) : 0;
    $("[data-dev-stats]").innerHTML =
      "<span><strong>" + db.rules.length + "</strong> lessons</span>" +
      "<span><strong>" + s.asked + "</strong> asked</span>" +
      "<span><strong>" + acc + "%</strong> answered</span>" +
      "<span><strong>" + s.unknown + "</strong> unknown</span>" +
      "<span><strong>" + s.corrections + "</strong> corrections</span>";
    var lvl = Math.min(10, 1 + Math.floor(db.rules.length / 10));
    $("[data-dev-level]").textContent = "Level " + lvl +
      (db.rules.length >= 100 ? " — fully trained fairy" :
       db.rules.length >= 40 ? " — getting clever" :
       db.rules.length >= 10 ? " — learning fast" : " — baby fairy");
    $("[data-dev-bar]").style.width = Math.min(100, db.rules.length) + "%";
  }
  function renderRules() {
    var el = $("[data-dev-rules]");
    if (!db.rules.length) {
      el.innerHTML = '<p class="pixie-fine">Nothing taught yet. Hit Auto-train or teach her yourself.</p>';
      return;
    }
    el.innerHTML = db.rules.slice().reverse().map(function (r) {
      return '<div class="dev-rule"><span class="badge">' + esc(r.type) + "</span> " +
        "<strong>" + esc(r.trigger) + "</strong> → " + esc(r.answer) +
        ' <span class="pixie-fine">(' + r.hits + " hits · " + esc(r.source) + ")</span>" +
        ' <button type="button" class="btn ghost dev-forget" data-forget="' + esc(r.id) +
        '">Forget</button></div>';
    }).join("");
    el.querySelectorAll("[data-forget]").forEach(function (b) {
      b.addEventListener("click", function () {
        D.forget(db, b.getAttribute("data-forget"));
        refresh();
      });
    });
  }
  function renderLog() {
    $("[data-dev-trainlog]").innerHTML = db.log.length
      ? db.log.slice(0, 30).map(function (l) {
          return "<div><span class=\"pixie-fine\">" +
            esc(new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) +
            "</span> <strong>" + esc(l.kind) + "</strong> " + esc(l.text) + "</div>";
        }).join("")
      : '<p class="pixie-fine">Training log is empty.</p>';
  }
  function refresh() { renderStats(); renderRules(); renderLog(); }

  function ask(q) {
    bubble("user", q);
    var res = D.ask(db, q);
    bubble("pixie", res.text,
      res.kind === "unknown" ? "not trained yet" :
      res.kind + " · " + res.confidence + "% confidence");
    if (res.teachQuestion) {
      $("[data-teach-trigger]").value = res.teachQuestion;
      $("[data-teach-answer]").focus();
    }
    refresh();
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q) return;
    input.value = "";
    ask(q);
  });
  document.querySelectorAll("[data-dev-suggest]").forEach(function (b) {
    b.addEventListener("click", function () { ask(b.getAttribute("data-dev-suggest")); });
  });
  $("[data-dev-clear]").addEventListener("click", function () {
    logEl.innerHTML = "";
    bubble("pixie", "Chat cleared. My training stays — that lives in localStorage.");
  });

  /* training form */
  $("[data-teach-form]").addEventListener("submit", function (e) {
    e.preventDefault();
    var type = $("[data-teach-type]").value;
    var trigger = $("[data-teach-trigger]").value.trim();
    var answer = $("[data-teach-answer]").value.trim();
    if (!trigger || !answer) return;
    D.teach(db, type, trigger, answer, "manual");
    $("[data-teach-trigger]").value = "";
    $("[data-teach-answer]").value = "";
    bubble("pixie", "Learned! Ask me “" + trigger.replace(/\*/g, "…") + "” and watch.");
    refresh();
  });
  $("[data-dev-autotrain]").addEventListener("click", function () {
    var n = D.autoTrain(db);
    bubble("pixie", n ? "Auto-trained " + n + " starter lessons. Try me!"
                      : "Starter pack already learned. Teach me something new!");
    refresh();
  });

  /* import / export / wipe */
  $("[data-dev-export]").addEventListener("click", function () {
    var blob = new Blob([D.exportData(db)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pixie-dev-training.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $("[data-dev-import]").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      try {
        var n = D.importData(db, text);
        bubble("pixie", "Imported " + n + " lessons. Brain upgraded.");
      } catch (err) {
        bubble("pixie", "That file didn't parse: " + err.message);
      }
      refresh();
    });
    e.target.value = "";
  });
  $("[data-dev-wipe]").addEventListener("click", function () {
    if (!window.confirm("Wipe ALL of Pixie Dev's training?")) return;
    db.rules = []; db.log = [];
    db.stats = { taught: 0, asked: 0, answered: 0, unknown: 0, corrections: 0, autoTrained: 0 };
    D.save(db);
    bubble("pixie", "Brain wiped. Baby fairy again. Train me!");
    refresh();
  });

  bubble("pixie", "Hi, I'm Pixie Dev — the trainable one. I already do maths, " +
    "conversions, dates, XTT questions and jokes. Everything else, you teach me. " +
    "Try “knock knock”, then train me below.");
  refresh();
})();
