# Simple Marketing Results V2

A new analysis opens the marketing summary at `/companies/[companyId]/marketing/[assessmentId]/summary`. It shows a campaign recommendation, audience wording estimate and phrase evidence, up to three channels, sample content, a monthly budget and a daily boosting schedule. **View Complex Output** opens the original report route. Existing completed assessments open there until someone explicitly edits and reruns them.

## Demo

1. Open a company you own and choose **Marketing**, then **New Assessment**.
2. Enter a product such as Kandy Stock Book, describe stock and order tracking, and list the supplied features **stock lists, order records**. Select **Software / SaaS**. On Target Customer enter **Retail shop owners in Kandy who track stock with spreadsheets and take WhatsApp orders** and select **B2B**, **Business owner / Founder** and **Central Province**.
3. Enter **Keep stock and order records together** as the benefit. Pick **Saves time** and **Reduces human errors**, select **Facebook** as a channel already in use, and choose **Short videos** and **Product demonstrations**. Set LKR 30,000/month, **Fixed budget**, **3 months**, **Brand awareness**, **Social engagement** and a 10% reserve. Try **Save Draft** and return to the assessment. The draft has no report until you click **Run Marketing Analysis**.
4. Run the assessment. The audience estimate is MEDIUM. Open a channel’s storyboard, the paid schedule and its cost disclosure. Use **Print Simple Report**, **Export Summary** and **View Complex Output**.
5. To see uncertainty, change the audience description to **Nearby customers**, save the draft and open the previous summary. It shows a stale notice. Rerun to see the unknown tier. Use **Refresh Cost Estimates** on a current summary to check sources without changing the saved plan.

## How the saved strategy is calculated

- The lexicon matches Unicode-normalized audience phrases within token boundaries. Simple negation and mixed-signal checks support abstention. An unknown tier uses plain wording while the founder adds audience information.
- TOPSIS starts with 28% audience fit, 34% goals, 13% affordability, 11% location and 14% content fit. The ranges and assumptions are documented in `engine/topsis.ts`. Google Search Ads requires an illustrative pilot budget and can be deferred if sufficient paid funds are allocated to higher choices. SEO/email use organic or operational planning. User-reported channel history is a familiarity signal.
- The creative engine uses product facts and channel templates. It omits recognised guarantee, certification and quantified result patterns. Review draft claims and proof before publishing.
- The planner assigns 15% for creative production, deducts your selected reserve and funds up to the top three ranked channels. It uses an LKR 5,000 pilot assumption per active channel, score-weighted remaining allocation, and whole-LKR remainders. Unused funding stays in reserve. It uses a repeatable illustrative 30-day month without requiring actual dates.
- The results store the submitted input hash and versioned strategy inside the existing marketing report JSON. The app commits answers and results in one write. When completed answers are saved as a draft, the old plan remains available with a stale notice until rerun.
- The printable view and export use the saved strategy. Print expands the report’s sections and uses A4. JSON export downloads the canonical saved strategy. Cost refresh replaces only the cost snapshots, and a local scenario control previews different active-day counts without changing the saved plan.

See [the cost estimation guide](AD_COST_ESTIMATION_GUIDE_V2.md), [the academic amendment](KALANA_METHOD_AMENDMENT_V2.md) and [the acceptance guide](SUPERVISOR_UX_V2_ACCEPTANCE.md).
