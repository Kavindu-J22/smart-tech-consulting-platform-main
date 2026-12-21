# Supervisor acceptance guide

| Requested behavior | Implementation | Evidence |
| --- | --- | --- |
| Four steps, explicit analysis, conditional Q7 and working drafts | `components/wizard/`, `config/questions.ts`, `actions.ts` | Historical submit and conditional-age tests plus V2 schema and explicit-handler tests |
| Audience estimate, phrase evidence, uncertainty and suitable copy | `engine/nlp-audience-classifier.ts`, `engine/creative-plans.ts` | Synthetic English, Sri Lankan English and selected Sinhala fixtures, mixed, negation and substring cases |
| TOPSIS, eligible recommendations and saved authority | `engine/topsis.ts`, `simple-report-schema.ts` | Hand calculation, stable ties, multiple goals, score bounds and cross-section consistency tests |
| Real creative drafts, channel-specific layouts and evidence | `components/summary/creative-card.tsx`, `engine/creative-plans.ts` | Eight native content paths and no-cost offline generation tests |
| Exact LKR monthly, weekly and daily boosting with low-budget options | `engine/daily-boost-planner.ts`, `components/summary/boosting-schedule.tsx` | 28–31-day, 1–6-month, zero-budget and pilot-eligibility grid |
| Dated costs, source status, FX, provider isolation and offline planning | `cost-estimation/`, `actions.ts`, `components/summary/cost-estimate-card.tsx` | Mocked sources, fallback, expiry, region, conversion and provider priority tests |
| Summary, stale draft, download and legacy report links | `[assessmentId]/summary/`, `[assessmentId]/report/`, `data.ts`, `assessment-list.tsx` | Versioned payload tests and route/build checks |
| A4 print matches saved strategy | `components/summary/disclosure.tsx`, `summary-report.tsx` | Print checklist below |
| Academic changes and evidence boundaries | [Method amendment](KALANA_METHOD_AMENDMENT_V2.md) | Supervisor approval and empirical evaluation remain separate requirements |

## Manual browser and print checklist

Use the [demo inputs](SIMPLE_RESULTS_V2.md) in a company you own. Check the wizard and both result pages at desktop, tablet and mobile widths. Tab through the steps and disclosures, verify visible focus, and press Enter in a text field on Budget & Goals. Verify that no analysis starts. Click Run once and verify the URL ends with `/summary`. Use Back, Forward and reload to confirm the expected last saved state. Repeat while signed in as another user to verify the company and assessment cannot be read or changed.

Leave every disclosure closed. Use **Print Simple Report** and the A4 preview with background graphics disabled. Check that the title, tier, three channels, full storyboards and captions, weekly and daily amounts, price source status, caveats and roadmap are readable, with no sidebar or action controls. Save the PDF and check its page edges. Compare the JSON download to the printed figures. Then use **View Complex Output**, verify the original print action opens the advanced report and check a historical report through the Assessment List.

For cost printing, repeat the checklist for offline, reviewed benchmark, historical account and stale statuses. Compare the estimate to the saved source dates and FX, or verify the market-price data is unavailable. Follow the [provider testing guide](AD_COST_ESTIMATION_GUIDE_V2.md) before making any live calls.

## Verification on 14 December 2026

- The combined Node marketing suite passed 66 tests with zero failures. It included 32 historical tests and 34 V2 tests. The provider tests used synthetic and mocked inputs.
- The authenticated Edge smoke test passed against an isolated local PostgreSQL database. It exercised the wizard, draft reload, B2B/Both age handling, Enter guard, multiple goals, new summary routing, saved JSON, refresh isolation, stale draft, legacy and advanced reports, and cross-tenant export denial. The summary fit desktop, tablet and phone widths without horizontal overflow.
- Six PDFs were printed and text-checked for A4 dimensions and expected content. The summary was checked for the literacy tier, ranked channels, storyboard voice-overs, Week 5, cost availability, roadmap and absence of sidebar and print controls. The three cost-state PDFs used clearly labeled synthetic fixtures for a reviewed benchmark, account history and an expired source. Local evidence is under `.playwright-mcp/marketing-v2/current/`.
- `npm run typecheck`, `npm run lint` and `npm run build` passed. The production build includes both report routes and the summary JSON export. The test database was isolated from the application’s configured database. No ad provider or billing account was connected for the live smoke test.

To run the automated marketing suite in PowerShell:

```powershell
$marketingTests = @(Get-ChildItem tests/marketing/*.test.ts | ForEach-Object FullName)
node --conditions=react-server --import tsx --test --experimental-test-isolation=none $marketingTests
```

The Windows sandbox run used a local identity shim because `os.userInfo()` returned `uv_os_get_passwd ENOMEM` under `tsx`. That workaround affects test startup only.

## Change inventory

The feature branch starts at `de2f5555620ffc9843d19a31bb4069badcddb8be` with a clean tree. No Prisma schema, migrations, shared styles, app navigation or other team modules changed.

- Marketing routes under `src/app/(app)/companies/[companyId]/marketing/` include `page.tsx`, `new/page.tsx`, `[assessmentId]/page.tsx`, `[assessmentId]/report/page.tsx`, `[assessmentId]/summary/page.tsx` and `[assessmentId]/summary/export/route.ts`.
- The feature root `src/features/marketing/` includes `actions.ts`, `data.ts`, `schema.ts`, `simple-report-schema.ts` and `config/questions.ts`.
- Changed feature components include `components/assessment-list.tsx`, `components/marketing-start.tsx`, `components/report/marketing-report.tsx`, `components/wizard/marketing-wizard.tsx`, and its `step-product.tsx`, `step-audience.tsx`, `step-channels.tsx` and `step-budget.tsx`.
- Added summary components under `components/summary/` include `summary-report.tsx`, `summary-actions.tsx`, `creative-card.tsx`, `cost-estimate-card.tsx`, `boosting-schedule.tsx`, `boost-scenario.tsx` and `disclosure.tsx`.
- Changed feature engines under `engine/` include `build-simple-report.ts`, `creative-plans.ts`, `daily-boost-planner.ts`, `input-snapshot.ts`, `nlp-audience-classifier.ts`, `topsis.ts` and `retrieve-marketing-knowledge.ts`.
- Added `cost-estimation/types.ts`, `cost-estimation/estimate.ts`, `cost-estimation/configured-providers.ts` and providers `google-ads.ts`, `meta-insights.ts`, `dataforseo.ts`, `verified-benchmarks.ts`, `openai-web-research.ts` and `http.ts`.
- Added `tests/marketing/strategy-v2.test.ts` and `tests/marketing/cost-v2.test.ts`. Updated import paths in `scripts/verify-marketing-assessment-live.ts` to pass the existing alias lint rule.
- The four deliverable documents are [Simple Results](SIMPLE_RESULTS_V2.md), [method amendment](KALANA_METHOD_AMENDMENT_V2.md), [ad cost estimation](AD_COST_ESTIMATION_GUIDE_V2.md) and this acceptance guide.

## V3 supervisor demo and evidence checklist

1. **Audience wording.** Use a fresh draft with “Local shop staff tally sales by hand and ring suppliers each morning.” Save the draft, reload, and move through the steps to Budget & Goals. Confirm the first request happens at Run Marketing Analysis. Review the estimated familiarity, method, evidence quote and subjective certainty. Repeat with managers who update stock using Excel and WhatsApp, and engineers who deploy services and diagnose outages. These are illustrative hypotheses. Try “everyone” to show the request for task and tool details.
2. **Founder selections.** Choose “Saves time on daily tasks”, a real feature such as Low-stock alerts, Product demonstrations and Brand awareness. Open the Facebook Reel or another video plan. Follow the problem, solution, product/benefit and CTA chips to the actual script. Change the pain to data security, the benefit wording, content preference to short video and goal to leads. Compare the production directions, caption, CTA and chips. Open a Search or email plan to check a native format. Print A4 with the disclosure closed and backgrounds disabled. Check the selected values, scene timing, captions, voice-over and price evidence in print, then compare the saved JSON.
3. **Budget and source proof.** Use LKR 60,000 and 10% reserve. Check LKR 6,000 reserved, LKR 9,000 creative allowance and LKR 45,000 allocable to paid pilots before choosing active channels. Open each channel’s breakdown and compare the pilot amount, proportional share, rounding and the daily and weekly totals. Refresh cost evidence for a disconnected company first, then for an approved Meta account with qualifying history if available. Compare platform, dates, metric, eligible samples and currency with authorized Ads Manager. Verify that budget, creative and audience snapshots are identical before and after the cost check. Confirm the original complex report and its separate print control are reachable.

V3 code changes are scoped to `src/features/marketing`. The run pipeline uses `actions.ts`, `engine/build-simple-report.ts` and `engine/gpt-audience-classifier.ts`. Creative evidence uses `engine/creative-plans.ts`, `simple-report-schema.ts` and `components/summary/creative-card.tsx`. Budget math uses `engine/topsis.ts`, `engine/daily-boost-planner.ts` and `components/summary/boosting-schedule.tsx`. Cost evidence uses `cost-estimation/types.ts`, `estimate.ts`, `configured-providers.ts`, the Meta and Google adapters, and `components/summary/cost-estimate-card.tsx`. The audience result and Run disclosure are rendered by `components/summary/summary-report.tsx` and `components/wizard/marketing-wizard.tsx`. Setup adds the optional classifier model setting to `.env.example`.

Run the same Node marketing suite documented above. V3 adds `tests/marketing/strategy-v3.test.ts`, `cost-v3.test.ts` and `audience-v3-fixtures.json`. The fixtures test the mocked response contract and application decisions. Use the independent evaluation plan in the method amendment for assessment of classifier performance.

### V3 verification results

- Verified local and upstream V2 at `ac5b99739a582c60bdb0a444afd3405ae29fc843` before delivery on the local `feat/kalana-supervisor-v3` branch.
- `npm run typecheck`, `npm run lint`, `npm run build` and all 99 marketing tests passed.
- Authenticated Chrome checks against disposable localhost PostgreSQL passed for low, medium and high synthetic cases using a mocked classifier endpoint. The checks covered draft save, reload, the submit guard, one classifier call per explicit Run, summary routing, cross-company export denial, cost refresh isolation, 375 px mobile width, A4 print with closed disclosures and backgrounds disabled, and the separate complex report route. The medium case retained its Sinhala feature text. A separate clearly labelled synthetic Meta snapshot verified printed metric units, reporting details, sample counts, impressions and masked authorization.
- Direct OpenAI smoke requests returned the illustrative medium and high tiers. The low example used the rule fallback on the first run and returned low from GPT when rerun. These are synthetic functional checks. Meta and Google were exercised with mocked responses, and no live ad account was configured.
