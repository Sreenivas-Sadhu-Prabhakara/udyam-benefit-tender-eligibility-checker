# Udyam benefit & tender-eligibility checker

A free, single-page tool for Indian MSME owners. Enter your **investment in plant &
machinery** and your **turnover**, and it tells you your **Udyam category** (micro, small or
medium), the **schemes, loans and protections** that category unlocks (ZED, CLCSS, CGTMSE,
TReDS, GeM, and more), and, for a specific tender, whether you can claim the **MSE price
preference** and **EMD exemption**. Part of **Open MSME**, open-source tools for micro and small
businesses in **India and the Philippines**.

Live: <https://sreenivas-sadhu-prabhakara.github.io/udyam-benefit-tender-eligibility-checker/>

## What it does

1. **Udyam category.** It applies the composite test: you are in a category only if *both*
   investment and turnover are within its limits. Exceed either and you move up a tier. Export
   turnover is taken out of turnover first. It shows the tier each figure gives on its own, which
   figure decided the result, and how much room is left before you cross into the next tier.
2. **What the category unlocks.** It lists 15 benefits, grouped as public tenders, loans and
   finance, schemes and subsidies, and payment protection. Each is marked **Yes**, **Confirm**
   (eligible in principle, but the tool cannot see a condition, such as whether a scheme is still
   open) or **No**, with the reason. Eligibility depends on category, activity
   (manufacturing / services / trading), SC/ST or women ownership, and the loan size you enter.
3. **Tender price-preference check.** Enter the lowest bid (L1), your quote, whether L1 is
   itself an MSE, how many other MSEs are also matching L1, and the EMD. It tells you whether you
   are within L1 + 15%, your share of the requirement, the order value at L1 price, the price cut
   matching L1 costs you, and the EMD you need not deposit.

## Who it's for

MSME factory owners (and service providers) who have a Udyam certificate, or are about to get
one, and don't know which schemes, collateral-free loans and tender concessions they can ask for.

## The named rules it implements

| rule | what the tool does with it |
|---|---|
| Udyam classification under the MSMED Act, 2006 (limits revised from 1 April 2025; June 2020 limits as a preset) | composite investment + turnover test, exports excluded, limits editable |
| Public Procurement Policy for Micro and Small Enterprises (MSEs) Order, 2012 | free tender sets, EMD exemption, L1 + 15% price preference with up to 25% share, reserved items, 4% SC/ST and 3% women sub-targets; MSEs only, traders excluded |
| General Financial Rules, 2017 | named as the source of the bid-security exemption alongside the Order |
| Government e-Marketplace (GeM) | seller registration; MSE preferences only for MSEs |
| Credit Guarantee Fund Trust for Micro and Small Enterprises (CGTMSE) | collateral-free guarantee for MSEs; ceiling is a parameter (default ₹5 crore) |
| RBI Master Direction on lending to the MSME sector | no collateral on MSE loans up to ₹10 lakh (parameter) |
| RBI priority-sector lending; Ministry of MSME office memorandum of July 2021 on traders | all MSMEs count; traders on Udyam count only for this |
| Trade Receivables Discounting System (TReDS) | invoice discounting for MSME sellers |
| MSME Sustainable (ZED) Certification Scheme | for manufacturing MSMEs; subsidy share by category shown with "check current rules" |
| Credit Linked Capital Subsidy Scheme (CLCSS) | micro and small manufacturers; always **Confirm**, because the scheme may be closed to new claims |
| MSMED Act, 2006, sections 15–18 | payment within 45 days, interest at three times the RBI bank rate, MSE Facilitation Council |
| Income-tax Act, 1961, section 43B(h) | buyer's deduction held back until a micro or small supplier is paid on time (check the section number under the Income-tax Act, 2025) |

## Install and run

It is a static page: no build step, no dependencies, no network calls. Serve the folder and open it:

```sh
python3 -m http.server 8137
# then open http://localhost:8137/
```

Opening `index.html` directly also works. Inputs are saved in your browser's localStorage and
nowhere else.

Tests (Node 20+, nothing to install):

```sh
node --test
```

The rules are in `assets/eligibility.js` (pure functions, no DOM). `assets/app.js` wires up the
page. Money is held as integer paise (BigInt) and percentages as integer basis points. No binary
floats are used for money.

## Scope and accuracy

- This is a **guide to what to ask for, not legal advice**. Your Udyam certificate decides your
  category; scheme portals, your bank and the tender document decide your benefits.
- **Every threshold is editable** (Udyam limits, CGTMSE ceiling, RBI collateral-free limit, the
  15% band and the 25% share) because they are revised. The defaults reflect our understanding as
  of 2026; **check current rules**. The Union Budget 2025-26 announced a CGTMSE ceiling of
  ₹10 crore. The default stays at ₹5 crore until you confirm the higher figure applies to you.
- It does **not** apply the graduation rules: the grace period after moving up a category, and
  when a change takes effect. It classifies on the figures you enter.
- The MSE share of a tender is **split equally** between matching MSEs. The Order says
  "proportionately"; follow the tender if it splits by quantity.
- ZED subsidy shares and the CLCSS terms are shown as announced. The tool does not compute
  subsidy amounts and does not confirm a scheme is open.
- It does not cover state-government procurement policies, state subsidies, PMEGP, or
  sector-specific schemes.
- Activity choice is simplified to manufacturing / services / trading. A unit doing more than
  one should check each benefit for its main registered activity.

MIT licensed. Part of Open MSME: <https://sreenivas-sadhu-prabhakara.github.io/openmsme/>.
