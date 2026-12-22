"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const U = require("../assets/eligibility.js");

const L25 = U.PRESETS["2025"];
const L20 = U.PRESETS["2020"];
const cr = (s) => U.parseCrore(s);
const rs = (s) => U.parseRupees(s);
const cls = (inv, turn, exp, L) => U.classify({ investment: cr(inv), turnover: cr(turn), exports: cr(exp || "0") }, L || L25);

test("parsers: rupees, crore and percent into exact integers", () => {
  assert.equal(rs("1,50,000.50"), 15000050n);
  assert.equal(rs(""), 0n);
  assert.equal(rs("0.005"), 1n); // half-up on the third decimal
  assert.equal(rs("-5"), null);
  assert.equal(rs("abc"), null);
  assert.equal(rs("."), null);
  assert.equal(cr("2.5"), 2500000000n);
  assert.equal(U.parsePct("15"), 1500n);
  assert.equal(U.parsePct("12.5"), 1250n);
});

test("formatting uses Indian grouping and lakh/crore words", () => {
  assert.equal(U.formatRupees(rs("12345678")), "₹1,23,45,678");
  assert.equal(U.formatRupees(rs("999.5")), "₹999.50");
  assert.equal(U.formatScale(cr("2.5")), "₹2.5 crore");
  assert.equal(U.formatScale(rs("4000000")), "₹40 lakh");
  assert.equal(U.formatScale(cr("1250")), "₹1,250 crore");
  assert.equal(U.formatScale(rs("50000")), "₹50,000");
  assert.equal(U.formatPct(1250n), "12.5%");
});

test("2025 limits: boundaries are inclusive ('does not exceed')", () => {
  assert.equal(cls("2.5", "10").category, "micro");
  assert.equal(cls("2.5", "10.01").category, "small");
  assert.equal(cls("25", "100").category, "small");
  assert.equal(cls("125", "500").category, "medium");
  assert.equal(cls("125.01", "1").category, null);
  assert.equal(cls("0", "0").category, "micro");
});

test("composite test: the higher tier on either criterion wins", () => {
  const a = cls("1", "60"); // micro by investment, small by turnover
  assert.equal(a.byInvestment, "micro");
  assert.equal(a.byTurnover, "small");
  assert.equal(a.category, "small");
  assert.equal(a.binding, "turnover");
  const b = cls("30", "5"); // medium by investment
  assert.equal(b.category, "medium");
  assert.equal(b.binding, "investment");
  assert.equal(cls("1", "1").binding, "both");
});

test("export turnover is excluded before the turnover test", () => {
  const r = cls("2", "14", "5"); // counted turnover 9 crore -> micro
  assert.equal(r.countedTurnover, cr("9"));
  assert.equal(r.category, "micro");
  assert.equal(r.headroom.turnover, cr("1"));
  assert.equal(r.headroom.investment, cr("0.5"));
  assert.match(cls("1", "1", "2").errors[0], /Export turnover cannot be more/);
});

test("same firm under the 2020 limits is one tier higher", () => {
  assert.equal(cls("2", "8", "0", L20).category, "small");
  assert.equal(cls("2", "8", "0", L25).category, "micro");
  assert.equal(cls("60", "100", "0", L20).category, null);
});

test("bad inputs and bad limit tables are reported, not classified", () => {
  const r = U.classify({ investment: null, turnover: cr("1"), exports: 0n }, L25);
  assert.equal(r.category, undefined);
  assert.match(r.errors[0], /Investment/);
  const bad = { micro: { inv: cr("30"), turn: cr("10") }, small: L25.small, medium: L25.medium };
  assert.match(U.classify({ investment: 0n, turnover: 0n, exports: 0n }, bad).errors[0], /Investment limits must rise/);
  const zero = { micro: { inv: 0n, turn: cr("10") }, small: L25.small, medium: L25.medium };
  assert.match(U.checkLimits(zero)[0], /micro limit/);
});

const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

test("micro manufacturer gets tender rights, CGTMSE, ZED and payment protection", () => {
  const e = byId(U.entitlements({ category: "micro", activity: "manufacturing", makes: "yes", works: "no", loanNeed: rs("800000") }));
  for (const id of ["ppp-docs", "ppp-emd", "ppp-price", "ppp-reserved", "cgtmse", "rbi-collateral", "psl", "treds", "zed", "delayed-pay", "tax-43bh", "gem"])
    assert.equal(e[id].status, "yes", id);
  assert.equal(e["clcss"].status, "check"); // scheme status must be confirmed
  assert.equal(e["ppp-scst"].status, "no");
  assert.match(e["zed"].detail, /80%/);
});

test("medium enterprise: no MSE tender rights or CGTMSE, but ZED, TReDS and PSL", () => {
  const e = byId(U.entitlements({ category: "medium", activity: "manufacturing", loanNeed: 0n }));
  for (const id of ["ppp-docs", "ppp-emd", "ppp-price", "cgtmse", "rbi-collateral", "clcss", "delayed-pay", "tax-43bh"])
    assert.equal(e[id].status, "no", id);
  for (const id of ["zed", "treds", "psl", "gem"]) assert.equal(e[id].status, "yes", id);
  assert.match(e["zed"].detail, /50%/);
  assert.match(e["ppp-emd"].detail, /micro and small/);
});

test("trader on Udyam: priority-sector lending only", () => {
  const e = byId(U.entitlements({ category: "micro", activity: "trading", loanNeed: 0n }));
  assert.equal(e["psl"].status, "yes");
  for (const id of ["ppp-docs", "ppp-emd", "ppp-price", "zed", "clcss", "delayed-pay", "tax-43bh"]) assert.equal(e[id].status, "no", id);
  assert.match(e["ppp-emd"].detail, /priority-sector/);
});

test("above medium limits: nothing except GeM registration", () => {
  const e = U.entitlements({ category: null, activity: "manufacturing", loanNeed: 0n });
  const yes = e.filter((r) => r.status === "yes").map((r) => r.id);
  assert.deepEqual(yes, ["gem"]);
});

test("defaults are the current CGTMSE and RBI figures, with their lender caveats", () => {
  // CGTMSE Circular 250/2024-25 (18 Mar 2025): ₹5 crore -> ₹10 crore from 1 Apr 2025.
  assert.equal(U.DEFAULT_PARAMS.cgtmseCeiling, cr("10"));
  // RBI MSME (Amendment) Directions of 9 Feb 2026: ₹10 lakh -> ₹20 lakh from 1 Apr 2026.
  assert.equal(U.DEFAULT_PARAMS.rbiCollateralFree, rs("2000000"));
  const e = byId(U.entitlements({ category: "micro", activity: "manufacturing", loanNeed: rs("1500000") }));
  assert.equal(e["rbi-collateral"].status, "yes"); // ₹15 lakh: inside ₹20 lakh, was outside ₹10 lakh
  assert.match(e["rbi-collateral"].name, /₹20 lakh/);
  assert.match(e["rbi-collateral"].rule, /9 Feb 2026/);
  // The ₹10 crore ceiling is Scheme I for banks only; the row must say so, both ways.
  assert.match(e["cgtmse"].rule, /250\/2024-25/);
  for (const loan of [cr("6"), cr("12")])
    assert.match(byId(U.entitlements({ category: "micro", activity: "manufacturing", loanNeed: loan }))["cgtmse"].detail,
      /Scheme I figure for public, private and foreign banks/);
});

test("loan size drives the collateral rows; ceilings are parameters", () => {
  const big = byId(U.entitlements({ category: "small", activity: "services", makes: "yes", works: "no", loanNeed: cr("6") }));
  assert.equal(big["cgtmse"].status, "yes"); // ₹6 crore is inside the ₹10 crore ceiling
  assert.match(big["cgtmse"].detail, /within the ₹10 crore guarantee ceiling/);
  assert.equal(big["rbi-collateral"].status, "no");
  // A guarantee approved before 1 Apr 2025, or a lender capped lower: set the ceiling and the
  // same loan falls outside it.
  const old = Object.assign({}, U.DEFAULT_PARAMS, { cgtmseCeiling: cr("5") });
  assert.equal(byId(U.entitlements({ category: "small", activity: "services", loanNeed: cr("6") }, old))["cgtmse"].status, "check");
  assert.equal(big["ppp-reserved"].status, "check"); // services and the goods list
  assert.equal(big["zed"].status, "check");
});

test("SC/ST and women flags switch on the procurement sub-targets", () => {
  const e = byId(U.entitlements({ category: "small", activity: "services", makes: "yes", works: "no", scst: true, women: true, loanNeed: 0n }));
  assert.equal(e["ppp-scst"].status, "yes");
  assert.equal(e["ppp-women"].status, "yes");
});

const micro = { category: "micro", activity: "manufacturing", makes: "yes", works: "no" };
const T = (l1, mine, o) => Object.assign({ l1: rs(l1), myQuote: rs(mine), l1IsMse: false, others: 0, emd: rs("50000") }, o || {});

test("tender: within L1+15%, non-MSE L1 -> match L1 for up to 25% of the value", () => {
  const r = U.tender(micro, T("1000000", "1100000"));
  assert.equal(r.verdict, "match-l1");
  assert.equal(r.withinBand, true);
  assert.equal(r.gapBps, 1000n);
  assert.equal(r.bandCeiling, rs("1150000"));
  assert.equal(r.myShareBps, 2500n);
  assert.equal(r.supplyValue, rs("250000"));
  assert.equal(r.priceCut, rs("25000"));
  assert.equal(r.emdSaved, rs("50000"));
});

test("tender: band edge is inclusive, one paisa over is out", () => {
  assert.equal(U.tender(micro, T("1000000", "1150000")).verdict, "match-l1");
  assert.equal(U.tender(micro, T("1000000", "1150000.01")).verdict, "outside-band");
});

test("tender: the 25% share is split among matching MSEs", () => {
  const r = U.tender(micro, T("999999", "1050000", { others: 2 }));
  assert.equal(r.myShareBps, 833n);
  assert.equal(r.supplyValue, U.divRound(rs("999999") * 2500n, 30000n));
});

test("tender: other verdicts", () => {
  assert.equal(U.tender(micro, T("1000000", "990000")).verdict, "l1");
  assert.equal(U.tender(micro, T("1000000", "1100000", { l1IsMse: true })).verdict, "l1-is-mse");
  const med = U.tender({ category: "medium", activity: "manufacturing" }, T("1000000", "1100000"));
  assert.equal(med.verdict, "not-mse");
  assert.equal(med.emdSaved, 0n);
  assert.equal(U.tender({ category: "micro", activity: "trading" }, T("1000000", "1100000")).verdict, "not-mse");
});

test("tender: custom band and share; invalid inputs return errors", () => {
  const p = Object.assign({}, U.DEFAULT_PARAMS, { bandBps: 1000n, shareBps: 2000n });
  assert.equal(U.tender(micro, T("1000000", "1120000"), p).verdict, "outside-band");
  assert.equal(U.tender(micro, T("1000000", "1080000"), p).supplyValue, rs("200000"));
  assert.ok(U.tender(micro, T("0", "100")).errors.length);
  assert.ok(U.tender(micro, Object.assign(T("1", "2"), { others: -1 })).errors.length);
  assert.ok(U.tender(micro, Object.assign(T("1", "2"), { l1: null })).errors.length);
});

test("tender: quantity that cannot be split -> the whole order, shared with nobody", () => {
  for (const others of [0, 2]) {
    const r = U.tender(micro, T("1000000", "1100000", { split: "no", others }));
    assert.equal(r.verdict, "match-l1");
    assert.equal(r.myShareBps, 10000n);
    assert.equal(r.supplyValue, rs("1000000"));
    assert.equal(r.priceCut, rs("100000"));
  }
  // not known: the 25% share, with the whole-order figure alongside
  const u = U.tender(micro, T("1000000", "1100000", { split: "" }));
  assert.equal(u.supplyValue, rs("250000"));
  assert.equal(u.wholeValue, rs("1000000"));
  assert.equal(u.wholeCut, rs("100000"));
});

test("the MSE share is 'up to 25%' as in the Order, never a promised minimum", () => {
  const e = byId(U.entitlements(micro));
  assert.match(e["ppp-price"].name, /up to 25%/);
  assert.doesNotMatch(e["ppp-price"].name + e["ppp-price"].detail, /at least/);
  assert.match(e["ppp-price"].rule, /central government and central public sector tenders only/);
  const bound = (o) => U.tender(micro, T("1000000", "1100000", o)).bound;
  assert.equal(bound({ split: "yes" }), "up to ");
  assert.equal(bound({ split: "" }), "up to ");
  assert.equal(bound({ split: "no", others: 2 }), "up to ");
  assert.equal(bound({ split: "yes", others: 2 }), "about "); // equal split is an estimate
  assert.match(e["ppp-price"].detail, /whole order/);
  assert.match(e["ppp-emd"].detail, /performance guarantee is still due/);
});

const PPP_ROWS = ["ppp-docs", "ppp-emd", "ppp-price", "ppp-reserved", "ppp-scst", "ppp-women"];

test("works contract or reseller: no tender benefit, no EMD saving, pay the bid security", () => {
  for (const [over, code, why] of [[{ works: "yes" }, "works", /Works contracts/], [{ makes: "no" }, "not-maker", /Distributors/]]) {
    for (const activity of ["manufacturing", "services"]) {
      const ctx = Object.assign({}, micro, { activity, scst: true, women: true }, over);
      const e = byId(U.entitlements(ctx));
      for (const id of PPP_ROWS) {
        assert.equal(e[id].status, "no", id);
        assert.match(e[id].detail, why);
        assert.match(e[id].detail, /Pay the bid security/);
      }
      // payment protection and loans do not depend on the kind of tender
      for (const id of ["delayed-pay", "tax-43bh", "cgtmse"]) assert.equal(e[id].status, "yes", id);
      const r = U.tender(ctx, T("1000000", "1100000"));
      assert.equal(r.verdict, code);
      assert.equal(r.emdSaved, 0n);
    }
  }
});

test("unanswered tender questions (every record saved before 22 Dec 2026): confirm, never yes", () => {
  for (const over of [{ makes: undefined, works: undefined }, { makes: "", works: "no" }, { makes: "yes", works: "" }]) {
    const ctx = Object.assign({}, micro, { scst: true, women: true }, over);
    const e = byId(U.entitlements(ctx));
    for (const id of PPP_ROWS) assert.equal(e[id].status, "check", id);
    const r = U.tender(ctx, T("1000000", "1100000"));
    assert.equal(r.verdict, "ask");
    assert.equal(r.ppp, "check");
    assert.equal(r.emdSaved, 0n);
    assert.equal(r.supplyValue, undefined);
  }
});

test("late payment: ODR portal for new cases, tax section by the date of the expense", () => {
  const e = byId(U.entitlements(micro));
  assert.match(e["delayed-pay"].detail, /only on the MSME ODR portal, https:\/\/odr\.msme\.gov\.in, since 15 October 2025/);
  assert.match(e["delayed-pay"].detail, /Samadhaan carries only the cases filed before/);
  assert.match(e["tax-43bh"].rule, /2025, section 37\(2\)\(g\), for expenses from 1 April 2026/);
  assert.match(e["tax-43bh"].rule, /1961, section 43B\(h\), for expenses from 1 April 2023 to 31 March 2026/);
});

test("a loan one rupee above a limit is not rounded back to the limit", () => {
  const e = byId(U.entitlements(Object.assign({}, micro, { loanNeed: rs("2000001") })));
  assert.equal(e["rbi-collateral"].status, "no");
  assert.match(e["rbi-collateral"].detail, /Your loan of ₹20,00,001 is above/);
  assert.equal(byId(U.entitlements(Object.assign({}, micro, { loanNeed: rs("2000000") })))["rbi-collateral"].status, "yes");
});

test("first-visit example leaves the two tender questions for the user to answer", () => {
  // A civil contractor who typed over the example was told "Yes" on bid security.
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/app.js"), "utf8");
  const example = /function example\(\) \{[\s\S]*?\n  \}/.exec(src)[0];
  assert.match(example, /makes: "", works: ""/);
});
