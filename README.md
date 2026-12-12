# Agentic AI Business Case Modeler

Interactive business case modeler for one agentic AI use case in a group with a Global Business Services (GBS) centre:
**decentral** (one agent per local unit) vs. **central** (one agent in the GBS for every centralisable unit) vs. **hybrid** (unit-by-unit decision).

Seminar project *Challenges in Information Management* (University of Bayreuth / FIM), case provided by EY, winter term 2026/27.
Team: Marc Grün, Lars Kurschilgen, Tom Preuß. Student prototype, not an official EY product.

**Live app:** `https://tompreus.github.io/agentic-ai-business-case-modeler/` (after GitHub Pages is enabled, see below)

![Dashboard](docs/img/dashboard.png)

## What it does

- **Bottom-up input**: process steps (automation rate), units with FTE, transactions, variants, systems, ERP standardisation, labour cost location. Units can be added from archetypes (copy templates) and then adjusted.
- **Full business case per scenario**: FTE release in headcount steps, GBS pooling, relocation effects (wage arbitrage, transition, severance), build and run costs, token costs with context accumulation, model switch, custom lines, monthly timing aggregated to years.
- **KPIs and decision**: NPV, IRR, ROI, payback, run-rates, P&L view; centralisability gate, worthiness rules and preference rule lead to a recommendation.
- **Savings bridge**: agent effect vs. relocation effect (EY: relocation is always part of the case, but shown separately).
- **LLM comparison built in**: every model priced on the same token profile, NPV per model, capability fit against the use case requirements, model routing of simple steps to small models.
- **Sensitivity**: tornado, allocation key 10 / 20 / 50 %, tipping points (use cases on the platform, GBS wage, volume, automation, token cost), units served from the GBS, economies of scale, Monte Carlo.
- **Qualitative assessment**: EY criteria and the devil's quadrangle (time, cost, quality, flexibility) next to the KPIs, with process redesign heuristics as background.
- **Collaboration**: export / import a case as JSON, share a link that contains all inputs, autosave in the browser, CSV export of the annual view.

## Excel parity

The engine reproduces the team's Excel model `reference/Agentic_AI_Business_Case_Modeler_v0.2.xlsx` exactly in the preset **Excel v0.2 parity**.
`tests/excel-parity.test.ts` checks token calculator, central fixed costs, unit calculations, indicative unit NPVs, hybrid assignment, NPV, IRR, ROI, payback, cash flows and the recommendation of the base case and four variants (relocation on, proportional FTE realisation, allocation 10 % and 40 %).

The default preset **v0.3 refined** adds the refinements agreed after the EY call (25.11.2026) and the midterm presentation (08.12.2026). The *Method* tab shows a reconciliation from v0.2 to v0.3, refinement by refinement.

| | Decentral | Central | Hybrid | Recommendation |
|---|---:|---:|---:|---|
| Excel v0.2 (relocation off) | −268,730 | 26,570 | 268,384 | Hybrid |
| v0.3 refined (default) | −316,723 | 2,520,685 | 2,456,282 | Central |

NPV in EUR, reference case Invoice-to-Pay. The jump comes mainly from including relocation effects (R1); in the pure agentic AI view the central NPV is about zero. See [docs/MODEL.md](docs/MODEL.md).

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests (parity + refinements)
npm run build      # production build in dist/
npm run build:single   # one self-contained HTML file in dist-single/index.html
```

## Project structure

```
src/engine/        calculation engine (pure TypeScript, no UI)
  types.ts         inputs and outputs
  defaults.ts      reference case (Excel v0.2) and presets
  model.ts         token calculator, timing, units, scenarios, decision (mirrors the Excel sheets)
  analysis.ts      LLM comparison, tornado, tipping points, Monte Carlo, bridge, qualitative scores
src/ui/            React UI (tabs, components, formatting, state)
tests/             Vitest: Excel parity and refinements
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

EY-inspired look for the case presentation: charcoal and yellow, square shapes, Arial. Colours only; no EY logo or proprietary font, and the app is labelled as a student prototype.

## Tags in the app

`A` assumption of the team · `EY` input from EY · `L` literature · `v0.3` new after the midterm.
All values of the reference case are illustrative and must be replaced with client data.
