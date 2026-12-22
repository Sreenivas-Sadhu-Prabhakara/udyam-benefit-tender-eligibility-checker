/* Page wiring for the Udyam checker. Logic lives in eligibility.js. No network. */
(function () {
  "use strict";
  var U = window.Udyam;
  var KEY = "omsme-udyam-checker";
  var PV = 2; // bump when a DEFAULT_PARAMS value is corrected, so saved copies are refreshed
  var $ = function (id) { return document.getElementById(id); };
  var NAMES = { micro: "Micro enterprise", small: "Small enterprise", medium: "Medium enterprise" };
  var GROUPS = { tender: "Public tenders", finance: "Loans & finance", scheme: "Schemes & subsidies", protection: "Payment protection" };
  var PNAMES = { cgtmseCeiling: "CGTMSE ceiling", rbiCollateralFree: "RBI collateral-free limit", bandBps: "tender price band", shareBps: "MSE share of tender" };
  var LABEL = { yes: "Yes", check: "Confirm", no: "No" };

  // Paise -> plain crore string for the editable fields ("2.5", "0.1").
  function crStr(p) {
    var w = (p / U.CRORE).toString(), f = (p % U.CRORE).toString().padStart(9, "0").replace(/0+$/, "");
    return w + (f ? "." + f : "");
  }
  function pctStr(bps) { return U.formatPct(bps).replace("%", ""); }

  function presetState(id) {
    var P = U.PRESETS[id], lim = {};
    U.TIERS.forEach(function (t) { lim[t + ".inv"] = crStr(P[t].inv); lim[t + ".turn"] = crStr(P[t].turn); });
    return lim;
  }
  function defaults() {
    var D = U.DEFAULT_PARAMS;
    return {
      pv: PV, activity: "manufacturing", preset: "2025", lim: presetState("2025"),
      v: { investment: "", turnover: "", exports: "", loanNeed: "", l1: "", myQuote: "", others: "0", emd: "", makes: "", works: "", split: "" },
      c: { scst: false, women: false, l1IsMse: false },
      p: { cgtmseCeiling: crStr(D.cgtmseCeiling), rbiCollateralFree: crStr(D.rbiCollateralFree), bandBps: pctStr(D.bandBps), shareBps: pctStr(D.shareBps) }
    };
  }
  function example() {
    var s = defaults();
    s.v = { investment: "1,80,00,000", turnover: "6,50,00,000", exports: "0", loanNeed: "25,00,000", l1: "10,00,000", myQuote: "10,80,000", others: "0", emd: "20,000", makes: "", works: "", split: "" }; // the two tender questions are for the user to answer
    return s;
  }
  var state;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { state = null; }
  if (!state || !state.v || !state.lim || !state.p || !state.c) state = example();
  // A saved copy from before a rule changed would keep showing the old ceiling. Refresh the
  // rule parameters only; the user's own figures stay. Re-enter a custom ceiling if you had one.
  if (state.pv !== PV) { state.p = defaults().p; state.pv = PV; }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage off: still works */ } }

  // Populate the form from state.
  var sel = $("preset");
  Object.keys(U.PRESETS).forEach(function (k) {
    var o = document.createElement("option"); o.value = k; o.textContent = U.PRESETS[k].label; sel.appendChild(o);
  });
  var custom = document.createElement("option"); custom.value = "custom"; custom.textContent = "Custom (edited)"; sel.appendChild(custom);

  function fill() {
    document.querySelectorAll("[data-k]").forEach(function (n) {
      var k = n.getAttribute("data-k");
      if (n.type === "checkbox") n.checked = !!state.c[k]; else n.value = state.v[k] == null ? "" : state.v[k];
    });
    document.querySelectorAll("[data-lim]").forEach(function (n) { n.value = state.lim[n.getAttribute("data-lim")] || ""; });
    document.querySelectorAll("[data-p]").forEach(function (n) { n.value = state.p[n.getAttribute("data-p")] || ""; });
    sel.value = state.preset;
    document.querySelectorAll("[data-act]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-act") === state.activity ? "true" : "false");
    });
  }

  function text(id, s) { $(id).textContent = s; }
  function tierName(t) { return t === null ? "Above medium" : t.charAt(0).toUpperCase() + t.slice(1); }

  function render() {
    var errs = [];
    var lim = {};
    U.TIERS.forEach(function (t) { lim[t] = { inv: U.parseCrore(state.lim[t + ".inv"]), turn: U.parseCrore(state.lim[t + ".turn"]) }; });
    var params = {
      cgtmseCeiling: U.parseCrore(state.p.cgtmseCeiling), rbiCollateralFree: U.parseCrore(state.p.rbiCollateralFree),
      bandBps: U.parsePct(state.p.bandBps), shareBps: U.parsePct(state.p.shareBps)
    };
    Object.keys(params).forEach(function (k) { if (params[k] === null) errs.push("Check the parameter: " + PNAMES[k] + "."); });

    ["investment", "turnover", "exports", "loanNeed"].forEach(function (k) {
      var p = U.parseRupees(state.v[k]);
      document.querySelector('[data-echo="' + k + '"]').textContent = p === null ? "Not a number" : (p > 0n ? "= " + U.formatScale(p) : "");
    });

    var hasMain = String(state.v.investment).trim() !== "" || String(state.v.turnover).trim() !== "";
    var r = U.classify({
      investment: U.parseRupees(state.v.investment), turnover: U.parseRupees(state.v.turnover), exports: U.parseRupees(state.v.exports)
    }, lim);
    errs = errs.concat(r.errors);
    var loan = U.parseRupees(state.v.loanNeed);
    if (loan === null) errs.push("Loan must be a number of rupees.");

    var box = $("errors");
    box.hidden = !errs.length;
    box.textContent = errs.join(" ");

    var ok = !errs.length && hasMain;
    var ents = $("ents");
    ents.textContent = "";
    if (!ok) {
      text("cat", "—"); text("cat-sub", hasMain ? "Fix the inputs above." : "Enter investment and turnover.");
      ["r-inv", "r-turn", "r-bind", "r-hi", "r-ht", "r-count"].forEach(function (id) { text(id, "—"); });
      text("r-turn-n", "");
      renderTender(null, params);
      return;
    }

    text("cat", r.category === null ? "Not an MSME" : NAMES[r.category]);
    text("cat-sub", (r.category === null ? "Above the medium-enterprise limits." :
      "Activity: " + state.activity + (state.preset === "custom" ? " · custom limits" : " · " + U.PRESETS[state.preset].label)) +
      (r.category === null ? MOVED_UP : r.category === "medium" ? "." + MOVED_UP : ""));
    text("r-inv", tierName(r.byInvestment));
    text("r-turn", tierName(r.byTurnover));
    text("r-turn-n", "(" + U.formatScale(r.countedTurnover) + " counted)");
    text("r-bind", r.binding === "both" ? "Both equal" : r.binding === "investment" ? "Investment" : "Turnover");
    text("r-hi", r.headroom ? U.formatScale(r.headroom.investment) : "—");
    text("r-ht", r.headroom ? U.formatScale(r.headroom.turnover) : "—");

    var ctx = { category: r.category, activity: state.activity, scst: state.c.scst, women: state.c.women, loanNeed: loan, makes: state.v.makes, works: state.v.works };
    var rows = U.entitlements(ctx, params);
    var yes = rows.filter(function (x) { return x.status === "yes"; }).length;
    var chk = rows.filter(function (x) { return x.status === "check"; }).length;
    text("r-count", yes + " / " + chk);

    Object.keys(GROUPS).forEach(function (g) {
      var h = document.createElement("h3"); h.textContent = GROUPS[g]; ents.appendChild(h);
      var ul = document.createElement("ul"); ul.className = "ents";
      rows.filter(function (x) { return x.group === g; }).forEach(function (x) {
        var li = document.createElement("li"); li.className = "ent " + x.status;
        var st = document.createElement("span"); st.className = "st " + x.status; st.textContent = LABEL[x.status];
        var body = document.createElement("div");
        var name = document.createElement("div"); name.className = "en"; name.textContent = x.name;
        var rule = document.createElement("div"); rule.className = "er"; rule.textContent = x.rule;
        var det = document.createElement("div"); det.className = "ed"; det.textContent = x.detail;
        body.appendChild(name); body.appendChild(rule); body.appendChild(det);
        li.appendChild(st); li.appendChild(body); ul.appendChild(li);
      });
      ents.appendChild(ul);
    });
    renderTender(ctx, params);
  }

  // S.O. 4926(E), 18 Oct 2022, as quoted in the Manual for Procurement of Goods 2024, para 1.11.2(2)(b)(i).
  var MOVED_UP = " Moved up in the last three years? You keep the non-tax benefits of your earlier category for three years from the change (S.O. 4926(E), 18 October 2022), so a No below may not apply to you yet.";
  var VERDICT = {
    "l1": "You are the lowest bidder (L1) — no preference needed.",
    "works": "No MSE price preference: works contracts are outside the policy, even with a Udyam number.",
    "not-maker": "No MSE price preference: distributors, sole agents and resellers are outside the policy, even with a Udyam number.",
    "ask": "Answer the two tender questions under Your enterprise first: the preference depends on them.",
    "not-mse": "No MSE price preference: it is for micro and small manufacturers and service providers only.",
    "l1-is-mse": "L1 is itself an MSE, so the price preference does not apply — L1 takes the order.",
    "outside-band": "Your quote is above the L1 + band limit, so you cannot claim the MSE share.",
    "match-l1": "You can claim the MSE share if you bring your price down to L1."
  };

  function renderTender(ctx, params) {
    var ids = ["t-gap", "t-ceil", "t-share", "t-value", "t-cut", "t-emd"];
    var reset = function (msg) { text("t-verdict", msg); text("t-note", ""); ids.forEach(function (id) { text(id, "—"); }); };
    if (!ctx) return reset("Work out your category first.");
    var others = /^\d+$/.test(String(state.v.others).trim()) ? parseInt(state.v.others, 10) : (String(state.v.others).trim() === "" ? 0 : -1);
    var t = U.tender(ctx, {
      l1: U.parseRupees(state.v.l1), myQuote: U.parseRupees(state.v.myQuote), l1IsMse: state.c.l1IsMse, split: state.v.split,
      others: others, emd: U.parseRupees(state.v.emd)
    }, params);
    if (t.errors.length) return reset(t.errors.join(" "));
    text("t-verdict", VERDICT[t.verdict]);
    text("t-gap", U.formatPct(t.gapBps));
    text("t-ceil-l", "Highest quote within L1 + " + U.formatPct(params.bandBps));
    text("t-ceil", U.formatRupees(t.bandCeiling));
    var won = t.verdict === "match-l1", whole = state.v.split === "no";
    text("t-share", won ? t.bound + U.formatPct(t.myShareBps) : "—");
    text("t-value", won ? t.bound + U.formatRupees(t.supplyValue) : "—");
    text("t-cut", won ? U.formatRupees(t.priceCut) : "—");
    text("t-emd", t.ppp === "check" ? "answer the tender questions" : t.ppp === "no" ? "none: pay it unless the tender exempts you" : U.formatRupees(t.emdSaved));
    text("t-note", (t.ppp === "yes" ? "Worked out for goods or services you provide yourself, and not for a works contract. For a new tender, check those two answers under Your enterprise. " : "") + (!won ? "" :
      (whole ? "The quantity cannot be split, so you may be awarded the whole order. "
        : state.v.split === "yes" ? ""
        : "If the quantity cannot be split, you may be awarded the whole order instead: " + U.formatRupees(t.wholeValue) + " at the L1 price, a price cut of " + U.formatRupees(t.wholeCut) + ". ") +
      (whole ? "" : "The Order says up to " + U.formatPct(params.shareBps) + ", so this is not a guaranteed minimum; a Ministry FAQ of 27 January 2022 said at least 25%. Read the tender's MSE clause. ") +
      (others > 0 ? (whole ? "" : "The share is divided equally here; the Order divides it by the quantity each MSE tendered. ") +
        "Some buyers ask the lowest MSE first: if another MSE quoted less than you, you may get nothing." : "")));
  }

  // Events.
  document.addEventListener("input", function (e) {
    var n = e.target, k;
    if ((k = n.getAttribute("data-k"))) { if (n.type === "checkbox") state.c[k] = n.checked; else state.v[k] = n.value; }
    else if ((k = n.getAttribute("data-lim"))) { state.lim[k] = n.value; state.preset = "custom"; sel.value = "custom"; }
    else if ((k = n.getAttribute("data-p"))) state.p[k] = n.value;
    else return;
    save(); render();
  });
  document.addEventListener("change", function (e) {
    if (e.target.type === "checkbox") { state.c[e.target.getAttribute("data-k")] = e.target.checked; save(); render(); }
  });
  sel.addEventListener("change", function () {
    if (sel.value === "custom") return;
    state.preset = sel.value; state.lim = presetState(sel.value); fill(); save(); render();
  });
  document.querySelectorAll("[data-act]").forEach(function (b) {
    b.addEventListener("click", function () { var a = b.getAttribute("data-act"); if (a !== state.activity) state.v.makes = ""; state.activity = a; fill(); save(); render(); });
  });
  $("print").addEventListener("click", function () { window.print(); });
  $("reset").addEventListener("click", function () { state = defaults(); fill(); save(); render(); });

  fill();
  render();
})();
