import { useMemo } from 'react';
import { SCENARIOS } from '../../engine/types';
import { reconciliation } from '../../engine/analysis';
import { PRESETS, type PresetKey } from '../../engine/defaults';
import { eur } from '../format';
import { Card, ConfirmButton, Note, Pill, ScenarioName } from '../components/common';
import { NumField, SelectField, Tag, Toggle } from '../components/fields';
import type { TabProps } from '../types';

export function Method({ inputs, update, onPreset }: TabProps & { onPreset: (p: PresetKey) => void }) {
  const rec = useMemo(() => reconciliation(inputs), [inputs]);
  const m = inputs.method;
  return (
    <div className="stack">
      <Card title="Presets" sub="Start from the refined v0.3 logic (default) or reproduce the Excel model v0.2 exactly. Loading a preset replaces the current inputs.">
        <div className="row">
          {(Object.keys(PRESETS) as PresetKey[]).map((k) => (
            <ConfirmButton key={k} className="btn ghost" label={PRESETS[k].label} confirmLabel="Click again to replace the current inputs" onConfirm={() => onPreset(k)} />
          ))}
        </div>
        <p className="small muted">Automated tests compare the parity preset with stored, LibreOffice-recalculated values from the v0.2 workbook: monetary outputs match to the cent; rates, payback and recommendations are checked separately. This covers the reference case and four variants, not every possible input.</p>
      </Card>

      <Card title={<>Refinements after the EY call and the midterm <Tag t="new" /></>} sub="Each refinement can be switched off. Open points are marked for validation with EY.">
        <div className="refine-list">
          <div className="refine">
            <div className="refine-head"><span className="rid">R1</span><strong>Relocation effects are always part of the case</strong><Pill tone="pass">agreed with EY</Pill></div>
            <p>Wage arbitrage and transition costs are included whenever work moves to the GBS. The dashboard separates automation and relocation with a fixed unit assignment. The switch is retained for Excel comparison and sensitivity analysis.</p>
            <Toggle label="Include relocation effects" checked={inputs.control.relocation} onChange={(v) => update((d) => { d.control.relocation = v; })} />
          </div>
          <div className="refine">
            <div className="refine-head"><span className="rid">R2</span><strong>Part of the human-in-the-loop review stays local</strong><Pill tone="pass">EY 25.11</Pill></div>
            <p>When a unit moves to the GBS, a share of the review work stays with people in the country. These FTE are not relocated, are paid at local cost and earn no arbitrage.</p>
            <NumField label="HITL share that stays local" kind="pct" value={m.hitlLocalShare} onChange={(v) => update((d) => { d.method.hitlLocalShare = Math.min(1, Math.max(0, v)); })} tag="A" />
          </div>
          <div className="refine">
            <div className="refine-head"><span className="rid">R3</span><strong>Consistent people costs on relocation</strong><Pill tone="warn">check with EY</Pill></div>
            <p>Excel v0.2 prices restructuring only on the FTE released in the GBS pool at GBS cost. Refined: relocated positions cause severance at local full cost (restructuring months), the GBS only hires what it needs, and only existing GBS staff can be laid off there.</p>
            <SelectField label="People cost logic" value={m.relocationPeopleCost} options={[{ value: 'refined', label: 'Refined (local severance)' }, { value: 'v0.2', label: 'Excel v0.2' }] as const} onChange={(v) => update((d) => { d.method.relocationPeopleCost = v; })} />
          </div>
          <div className="refine">
            <div className="refine-head"><span className="rid">R4</span><strong>Hypercare: the agent makes more mistakes at the start</strong><Pill tone="warn">midterm, check with EY</Pill></div>
            <p>Higher review rate at go-live, decaying linearly to the target rate, plus support effort from the build team. Booked as one-time roll-out costs in the first months after go-live.</p>
            <Toggle label="Include hypercare costs" checked={m.hypercare.enabled} onChange={(v) => update((d) => { d.method.hypercare.enabled = v; })} />
          </div>
          <div className="refine">
            <div className="refine-head"><span className="rid">R5</span><strong>Allocation key for the central platform</strong><Pill tone="pass">EY 25.11</Pill></div>
            <p>Flat share (default 20 %), 1 / number of use cases, or share of platform transactions. Sensitivity 10 / 20 / 50 % in the Sensitivity tab.</p>
          </div>
          <div className="refine">
            <div className="refine-head"><span className="rid">R6</span><strong>LLM comparison, capability fit and model routing</strong><Pill tone="info">midterm</Pill></div>
            <p>Every model is priced on the same token profile and re-runs the whole case. Capability scores (placeholders by class) are compared with the use case requirements; simple steps can be routed to a small model.</p>
          </div>
          <div className="refine">
            <div className="refine-head"><span className="rid">R7</span><strong>Qualitative criteria next to the KPIs</strong><Pill tone="warn">literature, check with EY</Pill></div>
            <p>EY criteria and the devil's quadrangle (time, cost, quality, flexibility), scored 1 to 5 per operating model, with process redesign heuristics as background.</p>
          </div>
        </div>
      </Card>

      <Card title="Reconciliation Excel v0.2 → v0.3" sub="NPV in EUR when the refinements are switched on one after another, with the current inputs.">
        <table className="tbl">
          <thead><tr><th>Step</th>{SCENARIOS.map((k) => <th key={k} className="num"><ScenarioName k={k} /></th>)}<th>Recommendation</th></tr></thead>
          <tbody>
            {rec.map((r) => (
              <tr key={r.id}>
                <td><span className="rid">{r.id}</span> {r.label}</td>
                {SCENARIOS.map((k) => <td key={k} className="num">{eur(r.npv[k])}</td>)}
                <td>{r.recommended === 'none' ? <Pill tone="fail">none</Pill> : <ScenarioName k={r.recommended} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="How the model works">
        <ol className="steps">
          <li><strong>Use case:</strong> automation rate bottom-up from the process steps; human-in-the-loop reviews stay as residual work.</li>
          <li><strong>Per unit and option:</strong> FTE needed after automation, releasable FTE in whole headcount steps (buffer, minimum team), one-time and recurring costs, token costs. The local option builds one agent per unit; the GBS option configures the central agent per unit.</li>
          <li><strong>GBS pool:</strong> freed capacity of all centrally served units is pooled and released once. With relocation, positions move to the GBS at GBS cost (wage arbitrage) and transition costs apply.</li>
          <li><strong>Assignment:</strong> decentral = units stay where they are; central = every centralisable unit via the GBS; hybrid = per unit the option with the higher indicative NPV. Shared costs mean this heuristic is not a global optimisation.</li>
          <li><strong>Timing:</strong> monthly build, go-live and ramp-up profiles are aggregated to years; one-time costs follow the build months, benefits the ramp-up.</li>
          <li><strong>Cash flow and KPIs:</strong> NPV (WACC, no residual value), IRR, ROI, payback, run-rates, P&amp;L view.</li>
          <li><strong>Decision:</strong> centralisability gate; model, scope and staffing feasibility checks; worthiness rules; preference for the highest NPV with a minimum advantage over decentral.</li>
        </ol>
        <p className="small">Full documentation with all formulas: docs/MODEL.md in the repository.</p>
      </Card>

      <Card title="Sources and tags">
        <ul className="sources">
          <li><Tag t="EY" /> EY case briefing (kickoff 27.10.2026) and interviews with the EY Agentic GBS team, incl. the call on 25.11.2026.</li>
          <li><Tag t="L" /> Steininger et al. (2026) and Bai et al. (2026) on token consumption of agents (context accumulation, variance between runs), as cited in the Excel model.</li>
          <li><Tag t="L" /> Reijers, H. A. and Limam Mansar, S. (2005): Best practices in business process redesign. Omega 33(4), 283-306. Devil's quadrangle after Brand and van der Kolk (1995).</li>
          <li><Tag t="A" /> Model names and prices inherited from the project catalog. Availability, list prices and contract terms have not been independently verified in this prototype; capability scores are class-based placeholders.</li>
          <li><Tag t="A" /> All other values are team assumptions for the reference case and must be replaced with client data.</li>
        </ul>
        <Note>Student prototype for the seminar "Challenges in Information Management" (University of Bayreuth / FIM), built on a case provided by EY. Not an official EY product. Reference case with anonymised units (Unit A to G).</Note>
      </Card>
    </div>
  );
}
