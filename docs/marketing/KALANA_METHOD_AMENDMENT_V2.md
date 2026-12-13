# Kalana marketing method amendment V2

**SLIIT J26-ISE-313 · IT23221796 · Proposed amendment pending supervisor approval**

This amendment applies to new runs of the Marketing Strategy Assessment. The research proposal describes the original questionnaire and AHP method. Historical reports and their evaluation functions continue to represent that method.

| Proposal item | Original method | V2 amendment |
| --- | --- | --- |
| Objective O2 · FR3 | Technical-literacy estimate combining structured questionnaire responses and text | Versioned phrase-based NLP estimate using only the target audience description and optional notes. Mixed and insufficient evidence produce an unknown tier. |
| Objective O4 · FR5 | AHP using pairwise weights and a consistency ratio | TOPSIS uses a versioned decision matrix of benefit and cost criteria, column vector normalization, and Euclidean distances to the positive and negative ideals. |
| Appendix 1, Q10–Q12 | Technology comfort, terminology familiarity and message detail | Removed from the assessment instrument. Historical IDs, responses and baseline evaluation remain readable. No manual tier override in V2. |
| Appendix 1, Q1–Q9 and Q13–Q21 | Product, target customer, channels and budget questionnaire | Q1–Q9 retain their mapping. Q13–Q21 map to V2 Q10–Q18. Optional audience notes supplement Q5. Q7 remains conditional on B2C. |
| FR4 and FR6 | Tier-based messaging and AHP budget allocation | The exact text-estimated tier selects wording. TOPSIS order drives the saved LKR plan, with price evidence collected separately. |

TOPSIS fits the new ranker because founders provide a fixed set of inputs and the system compares the same channel alternatives across explicit trade-offs. It handles benefit and cost directions with auditable assumptions. It can be sensitive to weights, the choice of alternatives and score mappings. The old AHP engine remains available as an advanced comparison, with the NLP tier substituted when known. A V2 AHP comparison uses the first goal under the original engine’s interface. It has no Q10/Q11 questionnaire baseline. Sentiment analysis would require representative, attributable observations about the channels and their audiences. The current evidence collection does not supply that dataset.

The V2 construct is **audience familiarity indicated by a founder’s written description**. It is an indirect estimate and may reflect incomplete descriptions, mixed groups, self-report bias or vocabulary unfamiliar to the lexicon. A few Sinhala phrases are supported. A full Sinhala or transliteration classifier remains research work. There are no calibrated probabilities. The synthetic regression tests demonstrate expected software behavior. The existing Q10/Q11 cases in `tests/synthetic_marketing_functional_cases.jsonl` and the questionnaire classifier and override tests apply to the legacy method. `tests/marketing/strategy-v2.test.ts` covers V2 text-only behavior. The RAG catalogue contains marketing context with source provenance and is unsuitable as independent literacy ground truth.

## Evaluation still required

1. Obtain supervisor approval for updates to O2, O4, FR3, FR5, the questionnaire and the evaluation plan.
2. Create an independent, consented audience-text dataset with language and segment metadata, a written labelling protocol, multiple assessors and documented agreement. Split by independent audience groups to prevent leakage.
3. Report held-out accuracy, per-tier precision and recall, macro-F1, coverage and performance when the classifier abstains. Review each language slice. Validate calibration only if a separate calibration methodology and dataset are available.
4. Elicit expert channel judgments, compare TOPSIS with expert rankings and the historical AHP comparison, and run sensitivity analysis over weights and alternatives. Evaluate budget plans with appropriately authorised campaign evidence.
5. Conduct usability tasks with new founders and report actual task completion and SUS measurements with participant and instrument provenance.
