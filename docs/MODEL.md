# Model logic

This document describes the calculation of the Agentic AI Business Case Modeler v0.3.
The engine (`src/engine/model.ts`) mirrors the Excel workbook v0.2 sheet by sheet; cell references are given in brackets.
Refinements R1 to R7 are described at the end. In the preset *Excel v0.2 parity* all refinements are neutral and the engine reproduces the workbook.

Notation: `G` FTE in the process, `H` transactions p.a., `I` process variants, `J` systems / connectors, `K` standardisation factor, `L` local IT day rate, `M` full cost per FTE at the current labour location, `C9` full cost per FTE in the GBS hub. Full cost = salary × (1 + overhead).

## 1 Use case

- **Automation rate** `a = Σ(time share × potential of in-scope steps) / Σ time share` (Inp_UseCase!C27). Reference case: 63 %.
- **Human in the loop**: reviewed share `r` of automated cases, `t` minutes per review.
  HITL FTE = `H × a × r × t / 60 / productive hours`.
- **Centralisability score**: weighted mean of six criteria with score > 0 (C64). The gate passes if score ≥ threshold (Decision_Rules!F9). If it fails, every local unit stays local in every scenario.

## 2 Token calculator (Calc_Token)

Per agent run with `S` steps, fixed context `I_fix`, task context `I_0`, history growth `Δ`, output `O`, retry rate `ρ`:

```
input tokens  = S × (I_fix + I_0) + Δ × S(S−1)/2        (context accumulation)
cached tokens = S × I_fix + cache share × Δ × S(S−1)/2  (only if caching is on)
output tokens = S × O
cost per run  = (1+ρ) × tokenizer / (FX × 10^6) × ((input − cached) × p_in + cached × p_cached + output × p_out)
```

Reference: 24,000 input + 2,400 output tokens, 29,040 incl. retries, 0.0689 EUR per run with Claude Sonnet 5.5.
Token-weighted runs per unit = runs × (1 + residency surcharge) × (1 − optimisation) × (1 − volume discount), each lever only if switched on.

## 3 Timing (Calc_Timing)

Monthly flags for 84 months (7 years), separately for decentral (D) and central (C):

- build: `goLive − build ≤ m < goLive`; active: `m ≥ goLive − build`; live: `m ≥ goLive`
- ramp-up: `min(1, (m − goLive + 1) / ramp)` while live

Annual values: build share = build months in year / all build months; active and live share = months / 12; ramp average = Σ ramp / 12; ramp increment = ramp(y) − ramp(y−1).
Reference: decentral go-live month 7 (build 6, ramp 6), central month 10 (build 9, ramp 6).

## 4 Per unit and option (Calc_Units)

### Local option (only units executed locally today)

| Item | Formula |
|---|---|
| FTE needed | `S = G(1 − a_D) + HITL` |
| Releasable FTE (headcount steps) | `rounddown(max(0, G − max(S × (1+buffer), min team local)) / step) × step` |
| Releasable FTE (proportional) | `max(0, G − S × (1+buffer)) × realisation rate` |
| FTE savings p.a. | releasable × `M` |
| Platform setup | `60 PT × L × 50 %` (0 if a local platform exists) |
| Agent build | `80 PT × (1 + (I−1) × 50 %) × (1 − pilot discount) × L` |
| Integration | `J × 10 PT × K × L` |
| Evaluation / change | `20 PT × I × L` / `5 PT × L` |
| Restructuring | releasable × `M` × months / 12 |
| Recurring | platform run × 50 %, integration maintenance 15 %, re-evaluation 2 × 5 PT × I × L, run team 0.25 FTE, governance 0.05 FTE |

### GBS option (units in the GBS and centralisable local units)

| Item | Formula |
|---|---|
| FTE in GBS | `G` for GBS units; `(G − h_L) × GBS factor` for local units |
| FTE needed | `G × factor × (1 − a_C) + HITL × (1 − s)` |
| Freed FTE (unit view) | `max(0, FTE in GBS − needed × (1+buffer))` |
| Wage arbitrage p.a. (relocation) | `relocated × M − FTE in GBS × C9` |
| Localisation / config / evaluation / change | `80 PT × 20 %`, `J × 20 % × 10 PT × K`, `3 PT`, `5 PT × 1.1`, all × central day rate |
| Standardisation | `I × 15 PT × central day rate` (local units only) |
| Transition | relocated FTE × 15,000 EUR |
| Recurring | integration maintenance, re-evaluation 2 × 1 PT, run team 0.05 FTE per served unit |

`s` = HITL share that stays local (R2), `h_L = s × HITL` stays in the country, relocated FTE = `G − h_L`. In Excel v0.2 `s = 0`.

### Central fixed costs (E29:E47)

Platform setup 250 PT × day rate × allocation share; agent built for reuse 80 PT × 1.5; connectors 6 × 10 PT × 1.5; evaluation 25 PT; CoE enablement 10 PT (one-time 236,000 EUR).
Platform run 300,000 × share; integration maintenance 15 %; re-evaluation 2 × 5 PT; run team (2.5 FTE × share + 0.25) × IT FTE cost; governance 2 FTE × share (recurring 205,300 EUR). Model switch 20 PT. Group governance in the decentral model 0.5 FTE × share.

### Indicative unit NPV and assignment

`NPV_local = −OT_local + (savings − recurring − tokens) × annuity`,
`NPV_GBS = −(OT_GBS + allocated fixed OT) + (savings + arbitrage − recurring − allocated fixed RC − tokens) × annuity`,
annuity = `(1 − (1+WACC)^−horizon) / WACC`. Central fixed costs are allocated evenly only if no unit is in the GBS today (setting *Auto*).

- **Decentral**: GBS units central, all others local.
- **Central**: every unit with a GBS option central.
- **Hybrid**: GBS units central; overrides first; units without a positive option get no agent (if switched on); otherwise GBS if `NPV_GBS − NPV_local` exceeds the minimum advantage.

## 5 Scenario cash flows (Calc_Scenarios)

GBS pool over all centrally served units: base = Σ FTE in GBS, need = Σ FTE needed, minimum staffing = max(need × (1+buffer), 2), released = rounddown((base − minimum staffing) / step) × step.

Per year `y` (flag = 1 within the horizon; indices wage, IT, volume = (1+g)^(y−1), token price = (1 − decline)^(y−1)):

| Line | Formula |
|---|---|
| FTE savings local | Σ savings(local units) × ramp_D × wage |
| FTE savings GBS pool | released × C9 × ramp_C × wage |
| Wage arbitrage | Σ arbitrage(central units) × live_C × wage |
| One-time costs | local items × build_D + (central fixed + per unit items) × build_C, × IT index |
| Restructuring | Σ local restructuring × ramp increment_D + central restructuring × ramp increment_C, × wage |
| Model switch | in the switch year: local + central + per served unit effort |
| Tokens | (Σ runs local × live_D + Σ runs central × live_C) × volume × token price × (cost per run + parallel run in switch year) |
| Platform run, run team, governance | × active share; maintenance and re-evaluation × live share |

Custom lines (Calc_Custom) by type, scenario and basis (fixed, per local unit, per central unit, per transaction with volume growth, per FTE in scope), optionally escalated with IT cost growth.

Net cash flow = benefits − one-time − recurring; PV = CF / (1 + WACC)^y. Sensitivity multipliers scale benefits, one-time, recurring and token lines.

## 6 KPIs and decision

- NPV = Σ PV; IRR on the annual cash flows; ROI = (Σ benefits − Σ costs) / Σ costs; payback month by linear interpolation in the year where the cumulative cash flow turns positive (999 = not within the horizon); run-rates = last horizon year; P&L view with capitalised share and straight-line depreciation; no residual value.
- Worthiness rules (default): NPV ≥ 0, payback ≤ 48 months, ROI ≥ 10 %, released FTE ≥ 1, token share of benefits ≤ 15 %, centralisability score ≥ 3 (central and hybrid only).
- Recommendation: eligible scenario with the highest NPV; central or hybrid only if their NPV exceeds the eligible decentral NPV by at least 100,000 EUR.
- Eligibility also requires an active unit scope, an approved and sufficiently capable base model, equivalent checks for a switch inside the horizon and any nonzero routing share, and no staffing deficit. Capability checks use the catalog's assumed scores, not measured performance. Excluded Hybrid is consistently ineligible.
- The engine models savings from the baseline workforce, not incremental hiring when review demand exceeds that workforce. Required staffing beyond baseline (including buffer and, in headcount-step mode, minimum teams) is disclosed and blocks the recommendation. Monetary scenario outputs remain visible for diagnosis.

## 7 Refinements in v0.3

| ID | Refinement | Source | Status |
|---|---|---|---|
| R1 | Relocation effects (arbitrage, transition) always included; shown separately as pure agentic AI view vs. relocation effect and in the savings bridge | EY call 25.11.2026, interim presentation | agreed |
| R2 | Share `s` of the HITL review stays in the country (default 50 %): not relocated, local cost, no arbitrage | EY call 25.11.2026 | share to validate |
| R3 | People costs on relocation: severance on relocated FTE at local full cost; GBS hires only what it needs; layoffs in the GBS only for existing GBS staff | team, consistency of v0.2 | check with EY |
| R4 | Hypercare: review rate at go-live (default 60 %) decays linearly to the target rate over 6 months; plus support PT per agent; one-time roll-out cost | midterm feedback | check with EY |
| R5 | Allocation key: fixed share, 1 / number of use cases, or share of platform transactions; sensitivity 10 / 20 / 50 % | EY call 25.11.2026 | agreed |
| R6 | LLM comparison (NPV per model), capability fit (placeholder scores by class), blended token share routed to a small model | midterm feedback | prices and capability scores to validate |
| R7 | Qualitative criteria (EY six + devil's quadrangle) scored 1 to 5 per scenario, combined view with NPV score | EY call, midterm, literature | check with EY |

### R3 in detail

Excel v0.2 restructuring in the central block: `released × C9 × months / 12`. With relocation this prices the release of positions in the GBS at Hungarian cost, although the people who leave are the local staff.
v0.3 with relocation on: `Σ relocated × M × months / 12 + max(0, existing GBS staff − GBS staff after) × C9 × months / 12`, timed with the central ramp-up.

### R4 in detail

Excess review rate `e = max(0, r_0 − r)`. For month `k` after go-live (`k < H`): weight `w = 1 − k/H`, multiplied by the ramp-up. Annual cost = `e × H × a × t / 60 / hours × M × Σ_month(w × ramp)/12` × wage × volume, plus support PT × day rate spread over the hypercare months.

The roll-out workspace exposes the review curve and the NPV difference when hypercare is disabled. Review intensity is a planning proxy, not a measured error rate. Steady-state review is already part of residual staffing; only excess review and support are added. Because this comparison re-runs Hybrid, its assignment may change.

### Model selection and routing

The primary suggestion is the lowest-cost approved catalog entry meeting all whole-agent requirements. The simple-task suggestion must also belong to the Small class and meet the simple-task requirements. Costs assume the same token profile, with no switch or routing in the model-comparison rows. These are deterministic suggestions, not live LLM agents or benchmark conclusions.

Routing uses a blended share of token demand. The suggested share is the fraction of automated process time in steps labelled Simple; it must be calibrated against execution traces. It is not a measured token share. Additional token optimisation must exclude savings already attributed to routing.

### Relocation decomposition

The automation/relocation comparison freezes the current assignment and recomputes it with relocation off and on. The difference therefore isolates relocation under that operating plan instead of also changing Hybrid's assignment. The automation-only column still assumes the same GBS delivery model; it is not a keep-all-work-local counterfactual. It reconciles to the current case according to the active relocation switch.

### Qualitative scores

Each criterion 1 to 5 per scenario, weight ≥ 0; the cost dimension of the devil's quadrangle is derived from the NPV (`3 + 2 × NPV / max |NPV|`, clamped to 1 to 5) and has weight 0 by default. Combined score = w × NPV score + (1 − w) × qualitative score (w = 60 % [A]). The combined score is information only; the recommendation follows the decision rules.

With all qualitative weights zero, a neutral score of 3 and a warning indicate that no qualitative assessment exists. Agent capability fit is a prerequisite, not another benefit added to this score. The process redesign matrix contains case-specific workshop hypotheses; its effect signs have not been verified against the cited literature and are not universal predictions. Internal GBS service provision is distinguished from external outsourcing.

## 8 Analyses

- **Tornado**: 14 drivers at low / high values, target NPV of one scenario or the gap central − decentral.
- **Tipping points**: sweeps over use cases on the platform, GBS cost, volume, automation and token cost; crossing of central and decentral NPV is interpolated.
- **Units served**: full-model NPV when the k most attractive local units move to the GBS.
- **Economies of scale**: n identical copies of a template unit, nobody in the GBS; tipping point = first n where central beats decentral.
- **Monte Carlo**: triangular distributions on 7 drivers, seed 42; P10 / P50 / P90, P(NPV > 0), share of runs per recommendation.

## Sources

- EY case briefing (kickoff 27.10.2026) and interviews with the EY Agentic GBS team, incl. 25.11.2026.
- Steininger et al. (2026); Bai et al. (2026): token consumption of agents (context accumulation, variance between runs), as cited in the Excel model.
- Reijers, H. A.; Limam Mansar, S. (2005): Best practices in business process redesign: an overview and qualitative evaluation of successful redesign heuristics. Omega 33(4), 283-306. Devil's quadrangle after Brand and van der Kolk (1995).
- Model catalog inherited from the project. Names, availability, prices and contract terms have not been independently verified; capability scores are illustrative class-based placeholders.
