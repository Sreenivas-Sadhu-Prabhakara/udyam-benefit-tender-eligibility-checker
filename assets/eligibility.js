/* Udyam benefit & tender-eligibility checker — pure logic, no DOM, no network.
   Money is BigInt paise (1/100 rupee). Percentages are BigInt basis points
   (1% = 100 bps). No binary floats touch money. Browser global or CommonJS. */
(function (root) {
  "use strict";

  var CRORE = 1000000000n; // paise in ₹1 crore
  var LAKH = 10000000n;    // paise in ₹1 lakh
  var BPS = 10000n;        // 100% in basis points
  var TIERS = ["micro", "small", "medium"];

  // Udyam limits (paise). Both are "does not exceed" limits; editable in the UI
  // because the Government revises them — check current rules.
  var PRESETS = {
    "2025": { // revised limits applicable from 1 April 2025
      label: "Revised limits (from 1 Apr 2025)",
      micro: { inv: 25n * CRORE / 10n, turn: 10n * CRORE },
      small: { inv: 25n * CRORE, turn: 100n * CRORE },
      medium: { inv: 125n * CRORE, turn: 500n * CRORE }
    },
    "2020": { // June 2020 notification, in force until 31 March 2025
      label: "June 2020 limits (to 31 Mar 2025)",
      micro: { inv: 1n * CRORE, turn: 5n * CRORE },
      small: { inv: 10n * CRORE, turn: 50n * CRORE },
      medium: { inv: 50n * CRORE, turn: 250n * CRORE }
    }
  };

  var DEFAULT_PARAMS = {
    // CGTMSE Scheme I ceiling per borrower, raised from ₹5 crore by CGTMSE Circular
    // No. 250/2024-25 (18 Mar 2025) for guarantees approved on or after 1 Apr 2025.
    // Only banks and select FIs get this much: see CG_LENDERS below. Check current rules.
    cgtmseCeiling: 10n * CRORE,
    // RBI MSME Master Direction (Amendment) Directions, 2026, FIDD.MSME & NFS.BC.No.12/
    // 06.02.31/2025-26 of 9 Feb 2026: ₹20 lakh, up from ₹10 lakh, for MSE loans sanctioned
    // or renewed on or after 1 Apr 2026. Check current rules.
    rbiCollateralFree: 20n * LAKH,
    bandBps: 1500n,  // PPP price band: L1 + 15%
    shareBps: 2500n  // PPP: MSEs may supply up to 25% of tendered value
  };

  // Parse a non-negative decimal string into a BigInt with `dp` implied decimals.
  // "" -> 0n; commas and spaces ignored; invalid or negative -> null; extra digits round half-up.
  function parseScaled(text, dp) {
    var t = String(text == null ? "" : text).replace(/[,\s]/g, "");
    if (t === "") return 0n;
    var m = /^(\d*)(?:\.(\d*))?$/.exec(t);
    if (!m || (m[1] === "" && !m[2])) return null;
    var frac = m[2] || "";
    var v = BigInt((m[1] || "0") + (frac + "0".repeat(dp)).slice(0, dp));
    if (frac.length > dp && frac.charCodeAt(dp) >= 53) v += 1n; // next digit '5'..'9'
    return v;
  }
  function parseRupees(t) { return parseScaled(t, 2); }   // "1,50,000.50" -> paise
  function parseCrore(t) { return parseScaled(t, 9); }    // "2.5" crore -> paise
  function parsePct(t) { return parseScaled(t, 2); }      // "15" -> 1500 bps

  // n / d rounded half up, for n >= 0, d > 0.
  function divRound(n, d) {
    if (d <= 0n) throw new RangeError("divRound: divisor must be positive");
    return (2n * n + d) / (2n * d);
  }

  // Indian digit grouping: 12345678 -> "1,23,45,678".
  function groupIN(s) {
    if (s.length <= 3) return s;
    var head = s.slice(0, -3), out = s.slice(-3);
    while (head.length > 2) { out = head.slice(-2) + "," + out; head = head.slice(0, -2); }
    return head + "," + out;
  }
  function formatRupees(p) {
    var neg = p < 0n; if (neg) p = -p;
    var r = groupIN((p / 100n).toString()), ps = (p % 100n).toString().padStart(2, "0");
    return (neg ? "−" : "") + "₹" + r + (ps === "00" ? "" : "." + ps);
  }
  // Human scale: "₹2.5 crore", "₹40 lakh", or plain rupees below a lakh.
  function formatScale(p) {
    if (p < 0n) return "−" + formatScale(-p);
    function scaled(unit, word) {
      var hundredths = divRound(p * 100n, unit);
      var w = (hundredths / 100n).toString(), f = (hundredths % 100n).toString().padStart(2, "0").replace(/0+$/, "");
      return "₹" + groupIN(w) + (f ? "." + f : "") + " " + word;
    }
    if (p >= CRORE) return scaled(CRORE, "crore");
    if (p >= LAKH) return scaled(LAKH, "lakh");
    return formatRupees(p);
  }
  function formatPct(bps) {
    var w = (bps / 100n).toString(), f = (bps % 100n).toString().padStart(2, "0").replace(/0+$/, "");
    return w + (f ? "." + f : "") + "%";
  }

  // Validate a limits table: every limit positive and strictly rising micro < small < medium.
  function checkLimits(L) {
    var errs = [];
    for (var i = 0; i < TIERS.length; i++) {
      var t = L[TIERS[i]];
      if (!t || t.inv == null || t.turn == null || t.inv <= 0n || t.turn <= 0n)
        errs.push("Every " + TIERS[i] + " limit must be a number above zero.");
    }
    if (errs.length) return errs;
    if (!(L.micro.inv < L.small.inv && L.small.inv < L.medium.inv)) errs.push("Investment limits must rise: micro < small < medium.");
    if (!(L.micro.turn < L.small.turn && L.small.turn < L.medium.turn)) errs.push("Turnover limits must rise: micro < small < medium.");
    return errs;
  }

  // Smallest tier whose limit is not exceeded; null if above the medium limit.
  function tierFor(value, L, key) {
    for (var i = 0; i < TIERS.length; i++) if (value <= L[TIERS[i]][key]) return TIERS[i];
    return null;
  }
  function rank(tier) { return tier === null ? 3 : TIERS.indexOf(tier); }

  // Composite Udyam test: an enterprise must be within BOTH limits of a tier; exceeding
  // either one moves it to the next tier. Export turnover is excluded from turnover.
  function classify(input, L) {
    var errs = checkLimits(L);
    var inv = input.investment, turn = input.turnover, exp = input.exports;
    if (inv == null) errs.push("Investment must be a number of rupees (0 or more).");
    if (turn == null) errs.push("Turnover must be a number of rupees (0 or more).");
    if (exp == null) errs.push("Export turnover must be a number of rupees (0 or more).");
    if (!errs.length && exp > turn) errs.push("Export turnover cannot be more than total turnover.");
    if (errs.length) return { errors: errs };
    var counted = turn - exp;
    var byInv = tierFor(inv, L, "inv"), byTurn = tierFor(counted, L, "turn");
    var category = rank(byInv) >= rank(byTurn) ? byInv : byTurn;
    var binding = rank(byInv) === rank(byTurn) ? "both" : (rank(byInv) > rank(byTurn) ? "investment" : "turnover");
    // Headroom: how far each figure can grow before the enterprise leaves its current tier.
    var headroom = category === null ? null : {
      investment: L[category].inv - inv,
      turnover: L[category].turn - counted
    };
    return { errors: [], category: category, byInvestment: byInv, byTurnover: byTurn,
      countedTurnover: counted, binding: binding, headroom: headroom };
  }

  // The ceiling parameter is the Scheme I figure for banks. Other lender types are capped far
  // lower, so the headline number must not be read as "any lender" (CGS-I scheme document
  // updated as on 1 Apr 2026; CGS-II for NBFCs updated as on 31 Mar 2025).
  var CG_LENDERS = " The ceiling is the Scheme I figure for public, private and foreign banks and select financial institutions. A small finance bank, regional rural bank, state financial institution or co-operative bank is capped at ₹2 crore, a microfinance institution at ₹50 lakh, and an NBFC (Scheme II) at ₹5 crore — set the ceiling above to match your lender.";

  // Entitlement map. status: "yes" | "no" | "check" (eligible in principle; confirm a
  // condition this tool cannot see). Rows are ordered tender rights, finance, schemes, protection.
  function entitlements(ctx, params) {
    var P = params || DEFAULT_PARAMS;
    var cat = ctx.category, act = ctx.activity; // "manufacturing" | "services" | "trading"
    var mse = cat === "micro" || cat === "small";
    var trader = act === "trading";
    var ppp = mse && !trader;
    var loan = ctx.loanNeed || 0n;
    var rows = [];
    function add(id, group, name, rule, status, detail) {
      rows.push({ id: id, group: group, name: name, rule: rule, status: status, detail: detail });
    }
    var notMse = cat === null ? "Above the medium-enterprise limits, so not an MSME under Udyam."
      : cat === "medium" ? "Medium enterprises are outside this benefit; it is for micro and small enterprises (MSEs) only."
      : "Traders on Udyam are MSMEs only for priority-sector lending, not for this benefit.";

    // Tender rights — Public Procurement Policy for MSEs Order, 2012.
    var PPP = "Public Procurement Policy for MSEs Order, 2012";
    add("ppp-docs", "tender", "Tender documents free of cost", PPP, ppp ? "yes" : "no",
      ppp ? "Ask for the tender set without the fee; attach your Udyam certificate." : notMse);
    add("ppp-emd", "tender", "Exemption from earnest money deposit (EMD / bid security)", PPP + "; General Financial Rules, 2017",
      ppp ? "yes" : "no",
      ppp ? "Applies to central government tenders for the goods/services in your Udyam registration. Read the tender's MSE clause — some buyers (e.g. some PSUs) word it differently." : notMse);
    add("ppp-price", "tender", "Price preference: match L1 within L1 + " + formatPct(P.bandBps) + " and supply up to " + formatPct(P.shareBps),
      PPP, ppp ? "yes" : "no",
      ppp ? "Only when the lowest bidder (L1) is not an MSE. Use the tender calculator below." : notMse);
    add("ppp-reserved", "tender", "Items reserved for exclusive purchase from MSEs", PPP,
      ppp && act === "manufacturing" ? "yes" : (ppp ? "check" : "no"),
      ppp && act === "manufacturing" ? "If your product is on the reserved-items list, central buyers must buy it from MSEs. Check the current list for your item."
        : ppp ? "The reserved list is of goods; a service enterprise is unlikely to be covered." : notMse);
    add("ppp-scst", "tender", "4% sub-target for SC/ST-owned MSEs", PPP,
      ppp && ctx.scst ? "yes" : "no",
      !ppp ? notMse : ctx.scst ? "Buyers earmark 4% of annual MSE procurement for SC/ST-owned MSEs." : "Only for MSEs owned by SC/ST entrepreneurs.");
    add("ppp-women", "tender", "3% sub-target for women-owned MSEs", PPP,
      ppp && ctx.women ? "yes" : "no",
      !ppp ? notMse : ctx.women ? "Buyers earmark 3% of annual MSE procurement for women-owned MSEs." : "Only for MSEs owned by women entrepreneurs.");
    add("gem", "tender", "Sell on GeM (Government e-Marketplace)", "GeM; Public Procurement Policy for MSEs",
      "yes",
      ppp ? "Register as a seller and declare MSE status so the MSE filter, EMD exemption and purchase preference apply on GeM bids."
        : "You can register as a seller, but MSE preferences on GeM apply only to micro and small manufacturers and service providers.");

    // Finance.
    var cgOk = mse && !trader;
    add("cgtmse", "finance", "Collateral-free loan with a CGTMSE guarantee",
      "Credit Guarantee Fund Trust for Micro and Small Enterprises; Scheme I ceiling raised by CGTMSE Circular No. 250/2024-25 of 18 Mar 2025, for guarantees approved on or after 1 Apr 2025",
      cgOk ? (loan <= P.cgtmseCeiling ? "yes" : "check") : (mse && trader ? "check" : "no"),
      cgOk ? (loan <= P.cgtmseCeiling
          ? "Loan of " + formatScale(loan) + " is within the " + formatScale(P.cgtmseCeiling) + " guarantee ceiling. A guarantee fee applies; ask your bank." + CG_LENDERS
          : "Loan of " + formatScale(loan) + " is above the " + formatScale(P.cgtmseCeiling) + " ceiling; only part can be guaranteed. Check the current ceiling." + CG_LENDERS)
        : mse && trader ? "Trade cover has varied over time; ask a lender whether your trade activity qualifies." : notMse);
    add("rbi-collateral", "finance", "No collateral on bank loans up to " + formatScale(P.rbiCollateralFree),
      "RBI Master Direction on lending to the MSME sector, as amended on 9 Feb 2026 for loans sanctioned or renewed on or after 1 Apr 2026",
      mse && !trader ? (loan <= P.rbiCollateralFree ? "yes" : "no") : (mse ? "check" : "no"),
      !mse ? notMse : trader ? "Confirm with the bank whether this applies to trade loans." :
        loan <= P.rbiCollateralFree ? "Scheduled commercial banks other than regional rural banks must not ask for collateral on MSE loans up to this amount, and may go up to ₹25 lakh at their own discretion if your track record is good."
          : "Your loan of " + formatScale(loan) + " is above this limit; see CGTMSE instead.");
    add("psl", "finance", "Bank loans count as priority-sector lending", "RBI priority-sector lending directions",
      cat === null ? "no" : "yes",
      cat === null ? "Above the medium-enterprise limits." : trader
        ? "Retail and wholesale traders on Udyam are MSMEs for this purpose (Ministry of MSME office memorandum, July 2021)."
        : "Banks have targets for MSME lending, so your loan helps their target.");
    add("treds", "finance", "Discount invoices on TReDS", "RBI-authorised Trade Receivables Discounting System",
      cat === null ? "no" : trader ? "check" : "yes",
      cat === null ? "TReDS sellers must be MSMEs." : trader
        ? "Ask the TReDS platform whether trader invoices are accepted."
        : "Sell receivables from large companies, PSUs and government buyers to financiers on a TReDS platform; the buyer must also be on the platform.");

    // Schemes.
    var zedSub = { micro: "80%", small: "60%", medium: "50%" };
    add("zed", "scheme", "ZED certification with subsidised cost", "MSME Sustainable (ZED) Certification Scheme",
      cat !== null && act === "manufacturing" ? "yes" : (cat !== null && act === "services" ? "check" : "no"),
      cat === null ? notMse : act === "manufacturing"
        ? "Bronze, Silver and Gold levels. Subsidy on certification cost as announced for " + cat + " enterprises: " + zedSub[cat] +
          (ctx.scst || ctx.women ? ", plus an extra share for " + (ctx.women ? "women" : "SC/ST") + "-owned units" : "") + " — check current rules."
        : act === "services" ? "The ZED scheme was launched for manufacturing MSMEs; check whether a services variant is open." : "Not for trading enterprises.");
    add("clcss", "scheme", "15% capital subsidy for technology upgradation (CLCSS)", "Credit Linked Capital Subsidy Scheme",
      mse && act === "manufacturing" ? "check" : "no",
      mse && act === "manufacturing"
        ? "As notified: 15% subsidy on bank finance of up to ₹1 crore (subsidy up to ₹15 lakh) for approved technologies. The scheme may be closed to new claims — confirm it is open before you plan around it."
        : mse ? "Only for micro and small manufacturing units." : notMse);

    // Payment protection.
    add("delayed-pay", "protection", "Payment within 45 days, or interest on late payment", "MSMED Act, 2006, sections 15–18 (MSE Facilitation Council)",
      ppp ? "yes" : "no",
      ppp ? "Buyers must pay within the agreed date (at most 45 days; 15 days with no agreement), else compound interest at three times the RBI bank rate. Disputes go to the MSE Facilitation Council via MSME Samadhaan."
        : notMse);
    add("tax-43bh", "protection", "Buyer loses tax deduction until it pays you on time", "Income-tax Act, 1961, section 43B(h) (carried into the Income-tax Act, 2025 — check the current section)",
      ppp ? "yes" : "no",
      ppp ? "A buyer cannot deduct the expense for your bill until it pays within the MSMED Act time limit — a useful nudge in collection calls." : notMse);
    return rows;
  }

  // PPP price-preference check for one tender.
  // t: { l1, myQuote (paise, whole-requirement prices), l1IsMse (bool), others (number of other
  //      MSEs within the band also matching L1), emd (paise) }.
  function tender(ctx, t, params) {
    var P = params || DEFAULT_PARAMS;
    var ppp = (ctx.category === "micro" || ctx.category === "small") && ctx.activity !== "trading";
    var out = { errors: [], ppp: ppp, emdSaved: ppp ? (t.emd || 0n) : 0n };
    if (t.l1 == null || t.myQuote == null || t.emd == null) out.errors.push("Prices and EMD must be numbers of rupees.");
    if (!Number.isInteger(t.others) || t.others < 0) out.errors.push("Other matching MSEs must be a whole number (0 or more).");
    if (P.bandBps == null || P.shareBps == null || P.shareBps > BPS) out.errors.push("Band and share must be percentages (share at most 100%).");
    if (!out.errors.length && (t.l1 <= 0n || t.myQuote <= 0n)) out.errors.push("Enter the L1 price and your quoted price.");
    if (out.errors.length) return out;

    out.gapBps = t.myQuote > t.l1 ? divRound((t.myQuote - t.l1) * BPS, t.l1) : 0n;
    out.bandCeiling = t.l1 * (BPS + P.bandBps) / BPS; // rounded down: a quote must not exceed it
    out.withinBand = t.myQuote * BPS <= t.l1 * (BPS + P.bandBps);

    if (t.myQuote <= t.l1) { out.verdict = "l1"; return out; }
    if (!ppp) { out.verdict = "not-mse"; return out; }
    if (t.l1IsMse) { out.verdict = "l1-is-mse"; return out; }
    if (!out.withinBand) { out.verdict = "outside-band"; return out; }
    // shortcut: the MSE share is split equally among matching MSEs; the Order says
    // "proportionately to tendered quantity" — use the tender's own split if quantities differ.
    var n = BigInt(t.others + 1);
    out.verdict = "match-l1";
    out.myShareBps = P.shareBps / n;
    out.supplyValue = divRound(t.l1 * P.shareBps, BPS * n); // paid at L1 price, not your quote
    out.priceCut = divRound((t.myQuote - t.l1) * P.shareBps, BPS * n); // what matching L1 costs you on your share
    return out;
  }

  var api = {
    CRORE: CRORE, LAKH: LAKH, TIERS: TIERS, PRESETS: PRESETS, DEFAULT_PARAMS: DEFAULT_PARAMS,
    parseRupees: parseRupees, parseCrore: parseCrore, parsePct: parsePct, divRound: divRound,
    formatRupees: formatRupees, formatScale: formatScale, formatPct: formatPct,
    checkLimits: checkLimits, classify: classify, entitlements: entitlements, tender: tender
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Udyam = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
