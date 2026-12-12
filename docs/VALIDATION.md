# Validation status and open points

## Technical validation

| Check | How | Status |
|---|---|---|
| Engine = Excel v0.2 | `tests/excel-parity.test.ts`: base case and 4 variants against LibreOffice-recalculated workbook values | passed |
| Refinements behave as intended | `tests/refinements.test.ts` | passed |
| Savings bridge adds up to NPV | test | passed |
| Monte Carlo reproducible | fixed seed, test | passed |
| Input and import integrity | `tests/robustness.test.ts`: types, enum values, numeric limits, duplicate IDs, missing selected models and legacy catalog rows | passed |
| Recommendation feasibility | unapproved / insufficient models, empty scope, uncosted staffing and excluded Hybrid | passed |
| Relocation comparison | fixed assignments reconcile to the current case with relocation on and off | passed |
| Roll-out costs | excess review only, no costs before go-live, no duplicate steady-state review | passed |
| Browser workflow | all eleven sections; routing, undo, hypercare edits, invalid FX, share and export; desktop and 390px mobile viewport | passed |
| Build | TypeScript and Vite production build | passed |
| Single-file demo | assets inlined, built bundle opened over localhost without console errors | passed |

Validation performed on 12 December 2026. The test suite contains 74 tests in four files. The Excel tests compare stored reference outputs; they do not prove correctness for all possible cases. Browser checks are a manual smoke test, not a complete accessibility audit. Direct `file://` opening is blocked by the test browser, so the single-file artifact was checked over HTTP; direct-file operation remains unverified.

## Points to validate with EY

1. **R2 HITL share that stays local** (default 50 %): how much of the review work stays in the country when a unit moves to the GBS?
2. **R3 people costs on relocation**: severance at local full cost for relocated positions (3 months)? Share covered by natural attrition or redeployment? Does the 15,000 EUR transition cost per FTE cover recruiting and knowledge transfer?
3. **R4 hypercare**: review rate at go-live (60 %) and duration (6 months); support effort per agent. Are there EY benchmarks for error rates in the first months?
4. **Qualitative criteria**: are the six EY criteria complete, and is the devil's quadrangle (time, cost, quality, flexibility) a useful frame for the operating model decision? Weights?
5. **LLM catalog and capability scores**: verify names, availability, token prices, context limits and contractual approval. Replace class-based placeholders with a representative invoice test set: tool-call success, accuracy, languages, latency and cost per successful case. Confirm the assumed small-model token share with execution traces.
6. **Automation uplift central** (default 0): more data and reuse in the GBS could justify +5 %-points.
7. **Recommendation logic**: is the minimum NPV advantage of 100,000 EUR for central / hybrid a sensible preference rule?

## Known limitations

- One process (use case) per case; several use cases are compared by separate case files. The platform share of other use cases enters only via the allocation key.
- One GBS hub; several hubs (e.g. DACH) are not modelled.
- Capability scores of the models are placeholders.
- All reference values are illustrative team assumptions, not client data.
- The routing assistant screens a catalog deterministically; it is not a live orchestration service or an autonomous model-selection agent.
- Hypercare uses a linear review-intensity curve and assumed support effort. These inputs are not measured error rates.
- Hybrid uses indicative per-unit NPVs and may miss the globally best assignment because shared costs and pooling interact.
- The automation/relocation decomposition keeps the GBS delivery plan fixed. It is not a counterfactual in which all work remains local.
- Incremental hiring beyond the baseline workforce is not priced; such staffing deficits block the recommendation.
- Payback is interpolated from annual cash flows. Model capability changes affect eligibility, not calibrated automation or error rates.
- The qualitative matrix contains workshop hypotheses, not a verified reproduction of a literature table. Literature attribution and directional effects still require source checking before academic submission.
- Saved cases are local to the current browser. Share URLs contain the complete case and require a hosted app; offline demos exchange JSON files. Print covers the currently open section.
