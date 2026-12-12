# Agentic AI Business Case Modeler

Interactive business case modeler for one agentic AI use case in a group with a Global Business Services (GBS) centre:
**decentral** (one agent per local unit) vs. **central** (one agent in the GBS for every centralisable unit) vs. **hybrid** (unit-by-unit decision).

Seminar project *Challenges in Information Management* (University of Bayreuth / FIM), case provided by EY, winter term 2026/27.
Team: Marc Grün, Lars Kurschilgen, Tom Preuß. Student prototype, not an official EY product.

**GitHub Pages target:** `https://tompreus.github.io/agentic-ai-business-case-modeler/` (requires deployment; local changes are not published automatically).

## What it does

- **Bottom-up input**: process steps (automation rate), units with FTE, transactions, variants, systems, ERP standardisation, labour cost location. Units can be added from archetypes (copy templates) and then adjusted.
- **Full business case per scenario**: FTE release in headcount steps, GBS pooling, relocation effects (wage arbitrage, transition, severance), build and run costs, token costs with context accumulation, model switch, custom lines, monthly timing aggregated to years.
- **KPIs and decision**: NPV, IRR, ROI, payback, run-rates, P&L view; centralisability gate, worthiness rules and preference rule lead to a recommendation.
- **Savings bridge**: agent effect vs. relocation effect (EY: relocation is always part of the case, but shown separately).
- **LLM comparison built in**: every model priced on the same token profile, NPV per model, capability fit against the use case requirements, model routing of simple steps to small models.
- **Sensitivity**: tornado, allocation key 10 / 20 / 50 %, tipping points (use cases on the platform, GBS wage, volume, automation, token cost), units served from the GBS, economies of scale, Monte Carlo.
- **Qualitative assessment**: EY criteria and the devil's quadrangle (time, cost, quality, flexibility) next to the KPIs, with process redesign heuristics as background.
- **Collaboration**: export / import a case as JSON, share a link that contains all inputs, autosave in the browser, CSV export of the annual view.
- **Midterm studio update**: guided model selection and simple-task routing, a dedicated roll-out workspace, capability requirements next to qualitative trade-offs, responsive navigation, explicit save feedback and undo for the last 30 changes.
- **Decision integrity**: approval and capability gaps, empty scope and uncosted staffing deficits prevent a recommendation even if financial rules pass. Invalid numeric inputs and malformed imports are rejected with an explanation.

Model names, prices and capability scores are inherited illustrative inputs, not verified market data or benchmarks. The selection assistant screens these inputs deterministically; it does not call an LLM or run live evaluations. Replace the catalog and assumptions with evidence before an investment decision.

## Excel parity

The **Excel v0.2 parity** preset reproduces the tested outputs of the team's workbook `reference/Agentic_AI_Business_Case_Modeler_v0.2.xlsx`. Tests use stored LibreOffice-recalculated reference values, not a live workbook recalculation.
`tests/excel-parity.test.ts` checks token calculator, central fixed costs, unit calculations, indicative unit NPVs, hybrid assignment, NPV, IRR, ROI, payback, cash flows and the recommendation of the base case and four variants (relocation on, proportional FTE realisation, allocation 10 % and 40 %).

The default preset **v0.3 refined** adds the refinements agreed after the EY call (25.11.2026) and the midterm presentation (08.12.2026). The *Method* tab shows a reconciliation from v0.2 to v0.3, refinement by refinement.

| | Decentral | Central | Hybrid | Recommendation |
|---|---:|---:|---:|---|
| Excel v0.2 (relocation off) | −268,730 | 26,570 | 268,384 | Hybrid |
| v0.3 refined (default) | −316,723 | 2,520,685 | 2,456,282 | Central |

NPV in EUR, reference case Invoice-to-Pay. The jump comes mainly from including relocation effects (R1); in the pure agentic AI view the central NPV is about zero. See [docs/MODEL.md](docs/MODEL.md).

## Run locally

Requires a Vite-compatible Node.js version (20.19+ or 22.12+).

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # parity, refinements, validation and state tests
npm run build      # production build in dist/
npm run build:single   # one self-contained HTML file in dist-single/index.html
```

Open `dist-single/index.html` directly for an offline demo. Use JSON export/import to exchange cases from that file; share URLs require a hosted app. The hosted app stores cases in the current browser and includes all case inputs in shared URL fragments. A localhost link works only on the computer running the dev server. Print exports the currently open workspace.

## Project structure

```
src/engine/        calculation engine (pure TypeScript, no UI)
  types.ts         inputs and outputs
  defaults.ts      reference case (Excel v0.2) and presets
  model.ts         token calculator, timing, units, scenarios, decision (mirrors the Excel sheets)
  analysis.ts      LLM comparison, tornado, tipping points, Monte Carlo, bridge, qualitative scores
  validation.ts    input constraints shared by edits and imported cases
src/ui/            React UI (tabs, components, formatting, state)
tests/             Vitest: Excel parity, refinements, decision integrity and case persistence
docs/MODEL.md      model logic, formulas, refinements, sources
docs/VALIDATION.md open points to validate with EY
reference/         Excel model v0.2 (source of the parity tests)
```

## Working on it together

- Change assumptions in the app, export the case (`Export`) and commit the JSON to `cases/` if it should be shared.
- Logic changes go into `src/engine/` with a test in `tests/`. Keep the parity preset untouched; new logic gets a switch in `inputs.method` that is neutral in `excelParityInputs()`.
- `npm test` must stay green; GitHub Actions runs tests and build on every push.

## Deployment (GitHub Pages)

The workflow `.github/workflows/pages.yml` builds and deploys on every push to `main`.
Once: *Settings → Pages → Build and deployment → Source: GitHub Actions*.

## Design

Charcoal and yellow studio interface with a persistent sidebar, a clear recommendation, scenario cards and evidence-led drill-downs. Responsive layouts, keyboard focus states and print styles support the seminar demo. No EY logo or proprietary font; the app is labelled as a student prototype.

## Tags in the app

`A` assumption of the team · `EY` input from EY · `L` literature · `v0.3` new after the midterm.
All values of the reference case are illustrative and must be replaced with client data.
