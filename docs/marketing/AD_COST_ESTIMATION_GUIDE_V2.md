# Advertising cost estimation V2

The founder’s monthly cap and weekly and daily schedule are **suggested spend** in whole LKR. A source range describes a dated metric with a geography, currency and placement. It can be a bid range, historical benchmark or forecast. An actual charge comes from the account’s billing or spend data. Actual spend is unavailable in this release.

## Source capability and precedence

| Order | Source | Scope, status and costs |
| --- | --- | --- |
| 1 | Google Ads v26 Keyword Planner | Uses Google Search, Sri Lanka geo target 2144, English, an authorised account, project access for keyword planning and an approved matching keyword list. Historical keyword average CPC and top-of-page bid percentiles are in account-currency micros. The adapter prefers a range of valid average CPC observations and falls back to bid percentiles. Two configured manual CPC forecasts can yield a CPC range. Paid campaign spend is separate from API access and quota. |
| 1 | Meta Ads Insights | Uses an approved app and an account token with `ads_read`. Use an approved ad set that delivered exclusively in the specified placement. Meta supports separate country and publisher-platform breakdowns. The adapter verifies matching daily impressions and single-platform delivery before using Sri Lankan rows. It reports daily percentiles, using CPC for a click-oriented campaign where available and CPM otherwise. |
| 2 | DataForSEO | Optional paid request to Google Ads Keywords Data for relevant configured Sri Lanka search keywords. Uses historical averages in USD and records the response’s request cost. |
| 3 | Reviewed public benchmark | Matching Sri Lanka records with valid provenance and applicable goals can be loaded by an operator. The bundled RAG evidence gives reach and marketing context. The repository ships no public numeric ad-market records because none was verified for this implementation. |
| 4 | OpenAI Responses with `web_search` | Optional, separately configured billable search and token usage. Permits a single bounded web search on reviewed source domains. Values are shown only when the returned source and evidence match a corroborated review record, including amount, currency, period and geography. |
| 5 | Offline | The paid plan and adjustable day-count scenarios work without credentials. Expect **Integration not configured** or **No market-price data** for channels without supported evidence. Email and SEO show an operational/organic plan. |

The Google Search adapter does not feed other platforms. There are no unofficial TikTok, LinkedIn, YouTube or organic pricing endpoints. Meta Ad Library is unsuitable for Sri Lankan commercial pricing. Google forecasts and historical ranges can differ from billing. See [Google access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels), [historical metrics](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-historical-metrics), [forecast metrics](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-forecast-metrics), [Meta Insights](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights), [Meta breakdowns](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/breakdowns), [DataForSEO endpoint](https://docs.dataforseo.com/v3/keywords_data/google_ads/search_volume/live/), [DataForSEO pricing](https://dataforseo.com/pricing), [OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search), and [OpenAI pricing](https://openai.com/api/pricing/).

Public-source review on 14 December 2026 excluded agency starting budgets from CPC and CPM estimates. The Sri Lankan guide reviewed offers suggested spending tiers and describes the auction, with no representative sample window. [Engage Lanka’s October 2026 planning guide](https://engagelanka.com/blog/facebook-ads-cost-sri-lanka).

## Server configuration

Use the deployment’s server secret manager. Provision access for a specific consenting company. The application authenticates company ownership before selecting the matching credentials and only calls read endpoints. Prefer a short-lived Google OAuth access token scoped to Google Ads with a read-only account role, and a Meta token scoped to `ads_read`. Rotate tokens operationally or remove the company entry to revoke access. There is no self-service account connection or OAuth token refresh in this version.

| Server setting | Content |
| --- | --- |
| `MARKETING_AD_COST_ACCOUNTS` | JSON object keyed by application company ID. Keys per company are `google`, `meta` and optional `dataforseo`. |
| `google` | `customerId`, `accessToken`, `currency`, `keywords`, optional `managerId` and two ordered positive `forecastBidMicros`. Use a currently authorised account and verify its currency. |
| `meta` | Numeric `accountId`, `accessToken`, supported Graph `version` such as `v27.0`, and `adSetByPlacement` containing an authorised numeric ad set ID for `facebook`, `instagram` or both. |
| `dataforseo` | `login`, `password`, `keywords`, `maxDailyRequests`, `maxDailyUsd` and `reservedUsdPerRequest`. Confirm current pricing and coverage first. |
| `MARKETING_AD_COST_BENCHMARKS` | Reviewed local records. See `ReviewedBenchmarkSchema` for the structured observation, methodology, licence, publication/review dates, quotation and applicable goals. |
| `MARKETING_AD_COST_FX` | Array of `currency`, `rateToLkr`, `asOfDate`, `sourceUrl` and `sourceName` from an approved dated source. |
| `OPENAI_API_KEY`, `MARKETING_AD_COST_WEB_MODEL`, `MARKETING_AD_COST_WEB_DAILY_LIMIT`, `MARKETING_AD_COST_WEB_REVIEWED_SOURCES` | Configure all four to opt into corroborated web research using a model and account with tool access. Configure source records with the same review schema. |

Provider requests use a timeout. Read requests may retry once with jitter. Chargeable requests are attempted once per cache miss and have process-local daily quotas. Use provider-side limits for a shared deployment with multiple workers or process restarts. The scoped cache includes company, provider and data version, channel, country, location, goals, keywords, language, budget and planning period. Its TTL is 3 days for Meta, 7 days for search and web research and 30 days for reviewed sources. Saved snapshots display dates and can be refreshed explicitly. The one-minute persisted refresh cooldown applies per assessment. Failed refreshes retain expired provenance marked stale where appropriate.

Use a native LKR metric where available. For a foreign-currency metric, multiply the range by a dated LKR-per-currency-unit rate no older than seven days. Without current FX the report shows the original currency. The [Central Bank of Sri Lanka’s indicative rates](https://www.cbsl.gov.lk/en/rates-and-indicators/exchange-rates) are a reference for reviewed inputs. The app does not treat its web page as an FX API. When an applicable benchmark has matching objectives and placements, CPC scenarios divide planned spend by the high/low bounds for low/high clicks. CPM uses 1,000 times the same calculation. Bid ranges are excluded from these calculations. Platform pacing can vary by day. [Meta pricing](https://www.facebook.com/business/ads/pricing), [Google spending limits](https://support.google.com/google-ads/answer/10486637).

## Authorised integration smoke test

1. Use a dedicated test company and an account with explicit reader permission. Configure one provider and dated FX where needed. Review quotas, fees and consent.
2. Ensure the product matches the approved search terms for Search or that a Meta placement has Sri Lankan history. Run the marketing assessment and verify a compatible channel is present.
3. Click **Refresh Cost Estimates**. Open **How much might this channel cost?** and compare both endpoints, dates, account currency, geographic scope and the source URL against the authorised console. If the provider yields insufficient data, verify the unavailable state.
4. Export JSON and print the summary. Verify price sources, FX date and daily LKR plans against the displayed report. Check with a second company to confirm the connected tenant’s benchmark is inaccessible.
5. Remove the test connection after the smoke test. Real provider connections were not live-tested in this implementation environment.
