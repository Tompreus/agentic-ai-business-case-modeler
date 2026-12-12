import type { KpiKey } from '../../engine/types';
import { SCENARIOS } from '../../engine/types';
import { KPI_LABEL } from '../../engine/model';
import { eur, num } from '../format';
import { Card, Note, Pill, ScenarioName } from '../components/common';
import { Check, NumField, NumInput, Select, SelectField, Toggle } from '../components/fields';
import type { TabProps } from '../types';
import { fmtKpi } from './Dashboard';

const KPIS = Object.keys(KPI_LABEL) as KpiKey[];
const PCT_KPIS: KpiKey[] = ['roi', 'irr', 'tokenShareBenefits', 'tokenShareRecurring'];

export function Decision({ inputs, result, update }: TabProps) {
  const d = result.decision;
  return (
    <div className="stack">
      <div className="grid grid-3">
        <Card title="1  Centralisability gate" sub="May the process go into the GBS at all?">
          <div className="form-col">
            <NumField label="Gate threshold (score must be at least)" value={inputs.decision.gateThreshold} onChange={(v) => update((x) => { x.decision.gateThreshold = v; })} unit="1 to 5" />
            <p>Score of the use case: <strong>{num(result.centralisabilityScore, 2)}</strong> → {d.gatePassed ? <Pill tone="pass">may be centralised</Pill> : <Pill tone="fail">stays local</Pill>}</p>
            <p className="small muted">If the gate fails, all local units stay local in every scenario. Units with a blocker never move.</p>
          </div>
        </Card>
        <Card title="3  Preference rules" sub="Which eligible operating model is recommended?">
          <div className="form-col">
            <NumField label="Minimum NPV advantage over decentral to recommend central or hybrid" kind="eur" value={inputs.decision.minAdvantage} onChange={(v) => update((x) => { x.decision.minAdvantage = v; })} tag="A" help="Below this advantage decentral is preferred (less organisational change)" />
            <Toggle label="Consider hybrid scenario in the recommendation" checked={inputs.decision.considerHybrid} onChange={(v) => update((x) => { x.decision.considerHybrid = v; })} />
          </div>
        </Card>
        <Card title="Hybrid: unit-by-unit decision">
          <div className="form-col">
            <Toggle label="Exclude units with negative indicative NPV" checked={inputs.control.hybridExcludeNegative} onChange={(v) => update((x) => { x.control.hybridExcludeNegative = v; })} help="Unit gets no agent if no option pays off. Units in the GBS are always served centrally." />
            <NumField label="Minimum NPV advantage to choose GBS for a unit" kind="eur" value={inputs.control.hybridMinAdvantage} onChange={(v) => update((x) => { x.control.hybridMinAdvantage = v; })} />
            <SelectField label="Allocate central fixed costs in the unit view" value={inputs.control.allocateCentralFixed} options={['Auto', 'Yes', 'No'] as const} onChange={(v) => update((x) => { x.control.allocateCentralFixed = v; })} help="Auto: allocate only if no unit is in the GBS today" />
          </div>
        </Card>
      </div>

      <Card title="2  Worthiness rules" sub="Eligibility requires all active rules and the feasibility checks below to pass. Percentages as %. Payback 999 = no payback within the horizon." actions={<button className="btn" onClick={() => update((x) => { x.decision.rules.push({ active: true, kpi: 'irr', operator: '>=', threshold: 0.08, appliesTo: 'All scenarios' }); })}>Add rule</button>}>
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead><tr><th>Active</th><th>KPI</th><th>Operator</th><th className="num">Threshold</th><th>Applies to</th>{SCENARIOS.map((k) => <th key={k} className="num"><ScenarioName k={k} /></th>)}<th /></tr></thead>
            <tbody>
              {d.rules.map((r, i) => (
                <tr key={i} className={r.rule.active ? '' : 'off'}>
                  <td className="c"><Check checked={r.rule.active} onChange={(v) => update((x) => { x.decision.rules[i].active = v; })} /></td>
                  <td><Select value={r.rule.kpi} options={KPIS.map((k) => ({ value: k, label: KPI_LABEL[k] }))} onChange={(v) => update((x) => { x.decision.rules[i].kpi = v; })} /></td>
                  <td><Select value={r.rule.operator} options={['>=', '<='] as const} onChange={(v) => update((x) => { x.decision.rules[i].operator = v; })} /></td>
                  <td><NumInput kind={PCT_KPIS.includes(r.rule.kpi) ? 'pct' : 'num'} value={r.rule.threshold} onChange={(v) => update((x) => { x.decision.rules[i].threshold = v; })} width={96} />{PCT_KPIS.includes(r.rule.kpi) ? ' %' : ''}</td>
                  <td><Select value={r.rule.appliesTo} options={['All scenarios', 'Central and hybrid only'] as const} onChange={(v) => update((x) => { x.decision.rules[i].appliesTo = v; })} /></td>
                  {SCENARIOS.map((k) => (
                    <td key={k} className="num"><span className="cell-val">{fmtKpi(r.rule.kpi, r.values[k])}</span>{r.status[k] === '–' ? <Pill tone="neutral">–</Pill> : <Pill tone={r.status[k] === 'Pass' ? 'pass' : 'fail'}>{r.status[k]}</Pill>}</td>
                  ))}
                  <td><button className="icon" title="Delete" onClick={() => update((x) => { x.decision.rules.splice(i, 1); })}>×</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="strong"><td colSpan={5}>Eligible</td>{SCENARIOS.map((k) => <td key={k} className="num">{d.eligible[k] ? <Pill tone="pass">Yes</Pill> : <Pill tone="fail">No</Pill>}</td>)}<td /></tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <Card title="4  Feasibility and result" sub="Model approval, assumed capability fit, scope and staffing are checked even when financial rules are switched off. Passing these checks is not an empirical validation of the agent.">
        <table className="tbl">
          <thead><tr><th>Scenario</th><th className="num">NPV (EUR)</th><th>Eligible</th><th>What still needs to pass</th></tr></thead>
          <tbody>
            {SCENARIOS.map((k) => (
              <tr key={k} className={d.recommended === k ? 'hl' : ''}><td><ScenarioName k={k} /></td><td className="num">{eur(result.scenarios[k].kpis.npv)}</td><td>{d.eligible[k] ? 'Yes' : 'No'}</td><td className="decision-reasons">{[...d.blockers[k], ...d.rules.filter(r => r.status[k] === 'Fail').map(r => `${KPI_LABEL[r.rule.kpi]} rule`)].join(' · ') || 'All configured checks pass'}</td></tr>
            ))}
          </tbody>
        </table>
        <p><strong>Best eligible scenario by NPV:</strong> {d.best === 'none' ? 'none' : <ScenarioName k={d.best} />} · <strong>Recommended:</strong> {d.recommended === 'none' ? 'none' : <ScenarioName k={d.recommended} />}</p>
        <Note>{d.text}</Note>
      </Card>
    </div>
  );
}
