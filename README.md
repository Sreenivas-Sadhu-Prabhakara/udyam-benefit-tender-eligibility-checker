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
   itself an MSE, how many other MSEs are also matching L1, whether the quantity can be split, and
   the EMD. It tells you whether you are within L1 + 15%, your share of the requirement (up to
   25%, or up to the whole order when it cannot be split), the order value at L1 price, the price cut
   matching L1 costs you, and the EMD you need not deposit.

The tender benefits are shown as **Yes** only after you say that you make the goods or provide the
service yourself, and that the tender is not a works contract.

## Who it's for

MSME factory owners (and service providers) who have a Udyam certificate, or are about to get
one, and don't know which schemes, collateral-free loans and tender concessions they can ask for.

## The named rules it implements

| rule | what the tool does with it |
|---|---|
| Udyam classification under the MSMED Act, 2006 (limits revised from 1 April 2025; June 2020 limits as a preset) | composite investment + turnover test, exports excluded, limits editable |
| Public Procurement Policy for Micro and Small Enterprises (MSEs) Order, 2012 | free tender sets, EMD exemption, L1 + 15% price preference with a share of **up to** 25% (25% since 9 Nov 2018), up to the whole order when it cannot be split, reserved items, 4% SC/ST and 3% women sub-targets; MSEs that make the goods or provide the service themselves only: traders, distributors, sole agents and works contracts are excluded; central government and central public sector buyers only, not states. Sources: [the Order, para 6, and S.O. 5670(E) of 9 Nov 2018](https://dfosolan.dcmsme.gov.in/Resource/PPP2012.pdf); [Finance Ministry, Manual for Procurement of Goods 2024](https://doe.gov.in/files/circulars_document/Manual_Goods_2024.pdf), para 1.11.2 and Annexure 32 (Ministry of MSME FAQ of 25 Mar 2022). The [earlier FAQ of 27 Jan 2022](https://www.dcmsme.gov.in/NewFAQs01022022.pdf) said “at least 25%” and lowest MSE first |
| General Financial Rules, 2017 | named as the source of the bid-security exemption alongside the Order |
| Government e-Marketplace (GeM) | seller registration; MSE preferences only for MSEs |
| Credit Guarantee Fund Trust for Micro and Small Enterprises (CGTMSE); Circular No. 250/2024-25 of 18 Mar 2025 | collateral-free guarantee for MSEs; ceiling is a parameter, default ₹10 crore for guarantees approved on or after 1 Apr 2025 (Scheme I, banks), with the lower caps for other lender types shown in the result |
| RBI Master Direction on lending to the MSME sector, as amended 9 Feb 2026 | no collateral on MSE loans up to ₹20 lakh (parameter) for loans sanctioned or renewed on or after 1 Apr 2026 |
| RBI priority-sector lending; Ministry of MSME office memorandum of July 2021 on traders | all MSMEs count; traders on Udyam count only for this |
| Trade Receivables Discounting System (TReDS) | invoice discounting for MSME sellers |
| MSME Sustainable (ZED) Certification Scheme | for manufacturing MSMEs; subsidy share by category shown with "check current rules" |
| Credit Linked Capital Subsidy Scheme (CLCSS) | micro and small manufacturers; always **Confirm**, because the scheme may be closed to new claims |
| MSMED Act, 2006, sections 15–18 | payment within 45 days, interest at three times the RBI bank rate, MSE Facilitation Council. New cases are filed only on the [MSME ODR portal](https://odr.msme.gov.in) since 15 October 2025; Samadhaan keeps the older ones. Source: [Ministry of MSME letter, 3 Oct 2025](https://taxguru.in/?p=994192) |
| Income-tax Act, 2025, section 37(2)(g), for expenses from 1 April 2026; Income-tax Act, 1961, section 43B(h), for expenses from 1 April 2023 to 31 March 2026 | a buyer that pays a micro or small supplier late gets the deduction only in the year it pays. Source: [Income-tax Act, 2025](https://egazette.gov.in/WriteReadData/2025/265620.pdf) |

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
  15% band and the 25% share) because they are revised. Each default is shown in the tool beside
  the rule and date it comes from; **check current rules** before you rely on one. Last checked
  15 December 2026, and the tender, payment-portal and income-tax rows on 22 December 2026:
  - **CGTMSE ceiling ₹10 crore** per borrower, raised from ₹5 crore by CGTMSE Circular
    No. 250/2024-25 (Ref. CGTMSE/273) of 18 March 2025, for guarantees approved on or after
    1 April 2025. That is the Credit Guarantee Scheme I figure for public, private and foreign
    banks and select financial institutions. Lower it for your lender: ₹2 crore for a small
    finance bank, RRB, state financial institution or co-operative bank, ₹50 lakh for an MFI,
    ₹5 crore for an NBFC under Scheme II. The tool does **not** pick the cap for you.
  - **RBI collateral-free limit ₹20 lakh**, raised from ₹10 lakh by the Lending to Micro, Small
    & Medium Enterprises (Amendment) Directions, 2026 (FIDD.MSME & NFS.BC.No.12/06.02.31/2025-26,
    9 February 2026), for loans sanctioned or renewed on or after 1 April 2026.
  - The ₹20 crore export figure in the Union Budget 2025-26 speech is **not** modelled: CGTMSE's
    own export scheme (Circular No. 257/2025-26) still caps the aggregate at ₹10 crore per
    borrower.
- It does **not** apply the graduation rules. An enterprise that moves up keeps the non-tax benefits of
  its earlier category for three years (S.O. 4926(E), 18 October 2022, quoted in the 2024 Manual); the
  tool only reminds medium and larger enterprises of this. It classifies on the figures you enter.
- The MSE share of a tender is **split equally** between matching MSEs. The Order, the Ministry FAQ of
  25 March 2022 and the 2024 Manual say "proportionately" to tendered quantity; the FAQ of 27 January
  2022 said only the lowest MSE in the band is asked first. Follow the tender.
- ZED subsidy shares and the CLCSS terms are shown as announced. The tool does not compute
  subsidy amounts and does not confirm a scheme is open.
- It does not cover state-government procurement policies, state subsidies, PMEGP, or
  sector-specific schemes.
- Activity choice is simplified to manufacturing / services / trading. A unit doing more than
  one should check each benefit for its main registered activity.

MIT licensed. Part of Open MSME: <https://sreenivas-sadhu-prabhakara.github.io/openmsme/>.
