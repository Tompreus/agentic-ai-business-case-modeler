# Validation status and open points

## Technical validation

| Check | How | Status |
|---|---|---|
| Engine = Excel v0.2 | `tests/excel-parity.test.ts`: base case and 4 variants against LibreOffice-recalculated workbook values | passed |
| Refinements behave as intended | `tests/refinements.test.ts` | passed |
| Savings bridge adds up to NPV | test | passed |
| Monte Carlo reproducible | fixed seed, test | passed |

## Points to validate with EY

1. **R2 HITL share that stays local** (default 50 %): how much of the review work stays in the country when a unit moves to the GBS?
2. **R3 people costs on relocation**: severance at local full cost for relocated positions (3 months)? Share covered by natural attrition or redeployment? Does the 15,000 EUR transition cost per FTE cover recruiting and knowledge transfer?
3. **R4 hypercare**: review rate at go-live (60 %) and duration (6 months); support effort per agent. Are there EY benchmarks for error rates in the first months?
4. **Qualitative criteria**: are the six EY criteria complete, and is the devil's quadrangle (time, cost, quality, flexibility) a useful frame for the operating model decision? Weights?
5. **LLM capability scores**: placeholders by model class. Which evaluation (own test set, public benchmarks) should feed them?
6. **Automation uplift central** (default 0): more data and reuse in the GBS could justify +5 %-points.
7. **Recommendation logic**: is the minimum NPV advantage of 100,000 EUR for central / hybrid a sensible preference rule?

## Known limitations

- One process (use case) per case; several use cases are compared by separate case files. The platform share of other use cases enters only via the allocation key.
- One GBS hub; several hubs (e.g. DACH) are not modelled.
- Capability scores of the models are placeholders.
- All reference values are illustrative team assumptions, not client data.
