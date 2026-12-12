import { useMemo } from 'react';
import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { ScenarioKey } from '../../engine/types';
import { CAPABILITY_KEYS, CAPABILITY_LABEL, SCENARIOS, SCENARIO_LABEL } from '../../engine/types';
import { capabilityFit, qualitativeScores, REDESIGN_HEURISTICS } from '../../engine/analysis';
import { COLORS, num, pct } from '../format';
import { Card, Note, Pill, ScenarioName } from '../components/common';
import { NumField, NumInput, Tag, TextInput } from '../components/fields';
import type { TabProps } from '../types';

export function Qualitative({ inputs, result, update, go }: TabProps) {
  const q = useMemo(() => qualitativeScores(inputs, result), [inputs, result]);
  const ey = q.crit.filter((c) => c.group === 'EY');
  const dq = q.crit.filter((c) => c.group === 'DQ');
  const primary=inputs.llms.find(m=>m.name===inputs.control.baseModel)!;
  const fit=capabilityFit(primary,inputs.useCase.requirements);
  const radar = (rows: typeof q.crit) => rows.map((c) => ({ name: c.name.replace(/ \(.+\)$/, ''), decentral: c.effective.decentral, central: c.effective.central, hybrid: c.effective.hybrid }));

  const row = (c: (typeof q.crit)[number]) => {
    const i = inputs.qualitative.criteria.findIndex((x) => x.id === c.id);
    const auto = c.id === 'dq2';
    return (
      <tr key={c.id}>
        <td className="strong">{c.name}{auto && <span className="small muted"> (auto from NPV)</span>}</td>
        <td><NumInput value={c.weight} onChange={(v) => update((d) => { d.qualitative.criteria[i].weight = Math.max(0, v); })} width={56} /></td>
        {SCENARIOS.map((k) => (
          <td key={k} className="num">
            {auto ? num(c.effective[k], 1) : <NumInput value={c.scores[k]} onChange={(v) => update((d) => { d.qualitative.criteria[i].scores[k] = v; })} min={1} max={5} width={52} />}
          </td>
        ))}
        <td><TextInput value={c.rationale} onChange={(v) => update((d) => { d.qualitative.criteria[i].rationale = v; })} width={420} /></td>
      </tr>
    );
  };

  return (
    <div className="stack">
      <Card title="Can the selected agent do the job?" sub="Model capability is a prerequisite across all operating models. It is not an extra NPV benefit or a substitute for organisational quality." actions={<button className="btn ghost" onClick={()=>go('llm')}>Review model selection ↗</button>}>
        <div className="row" style={{marginBottom:16}}><strong>{primary.name}</strong><Pill tone={fit.meets?'info':'warn'}>{fit.meets?'Meets assumed capability requirements':'Capability gap'}</Pill><Pill tone={primary.approved?'neutral':'fail'}>{primary.approved?'Approved in case':'Not approved in case'}</Pill></div>
        <div className="capability-grid">{CAPABILITY_KEYS.map(k=><div key={k}><span>{CAPABILITY_LABEL[k]}</span><div className="capability-track" aria-label={`${CAPABILITY_LABEL[k]}: assumed score ${primary.caps[k]}, required ${inputs.useCase.requirements[k]}`}><i style={{width:`${primary.caps[k]*20}%`,background:primary.caps[k]<inputs.useCase.requirements[k]?'#c98645':'#657a96'}}/><b style={{left:`calc(${inputs.useCase.requirements[k]*20}% - 2px)`}}/></div><small>{primary.caps[k]} / 5 assumed · {inputs.useCase.requirements[k]} required</small></div>)}</div>
        <p className="small muted">These are class-based placeholder scores. Use representative documents and tool-use tests to substantiate them. Routing and post-switch models need their own evaluation; see AI models & routing.</p>
      </Card>
      <Note>
        The qualitative view complements the NPV. It does not override the decision rules. Scores are 1 (weak) to 5 (strong) for each operating model. Defaults are team assumptions [A]; criteria come from the EY interview (25.11.2026) and the devil's quadrangle of process redesign (Brand and van der Kolk 1995; Reijers and Limam Mansar 2005). To check with EY.
      </Note>

      <div className="grid grid-3">
        {SCENARIOS.map((k) => (
          <section key={k} className="card scenario-card" style={{ borderTopColor: COLORS[k] }}>
            <header className="card-head"><h3><ScenarioName k={k} /></h3>{q.ranking[0] === k && <span className="pill pill-info">rank 1</span>}</header>
            <div className="kpi-grid">
              <div className="kpi"><span className="kpi-label">Qualitative score</span><span className="kpi-value">{num(q.qual[k], 2)}</span></div>
              <div className="kpi"><span className="kpi-label">NPV score</span><span className="kpi-value">{num(q.quant[k], 2)}</span></div>
              <div className="kpi"><span className="kpi-label">Combined</span><span className="kpi-value strong">{num(q.combined[k], 2)}</span></div>
            </div>
          </section>
        ))}
      </div>

      <Card title="Weighting">
        <div className="form-grid">
          <NumField label="Weight of the NPV score in the combined view" kind="pct" value={inputs.qualitative.weightQuant} onChange={(v) => update((d) => { d.qualitative.weightQuant = Math.min(1, Math.max(0, v)); })} tag="A" help="NPV score: 3 = NPV of 0; 5 = best absolute NPV; 1 = equally large loss" />
        </div>
      </Card>

      <div className="grid grid-2">
        <Card title={<>EY qualitative criteria <Tag t="EY" /></>}>
          <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={radar(ey)} outerRadius="72%">
              <PolarGrid stroke={COLORS.grid} />
              <PolarAngleAxis dataKey="name" tick={{ fill: COLORS.ink, fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={{ fill: COLORS.muted, fontSize: 10 }} angle={90} />
              {SCENARIOS.map((k) => <Radar key={k} dataKey={k} stroke={COLORS[k]} fill={COLORS[k]} fillOpacity={0.08} strokeWidth={2} isAnimationActive={false} />)}
              <Tooltip formatter={(v, n) => [num(v as number, 1), SCENARIO_LABEL[n as ScenarioKey]]} />
              <Legend formatter={(v) => SCENARIO_LABEL[v as ScenarioKey]} />
            </RadarChart>
          </ResponsiveContainer>
        </Card>
        <Card title={<>Devil's quadrangle <Tag t="L" /></>} sub="Explore trade-offs between time, cost, quality and flexibility; improvements may compete or reinforce one another.">
          <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={radar(dq)} outerRadius="72%">
              <PolarGrid stroke={COLORS.grid} />
              <PolarAngleAxis dataKey="name" tick={{ fill: COLORS.ink, fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={{ fill: COLORS.muted, fontSize: 10 }} angle={90} />
              {SCENARIOS.map((k) => <Radar key={k} dataKey={k} stroke={COLORS[k]} fill={COLORS[k]} fillOpacity={0.08} strokeWidth={2} isAnimationActive={false} />)}
              <Tooltip formatter={(v, n) => [num(v as number, 1), SCENARIO_LABEL[n as ScenarioKey]]} />
              <Legend formatter={(v) => SCENARIO_LABEL[v as ScenarioKey]} />
            </RadarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card title="Scores" sub="Weight 0 = shown but not counted. The cost dimension of the quadrangle is derived from the NPV and has weight 0 by default to avoid double counting.">
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead><tr><th>Criterion</th><th>Weight</th>{SCENARIOS.map((k) => <th key={k} className="num"><ScenarioName k={k} /></th>)}<th>Rationale</th></tr></thead>
            <tbody>
              <tr className="group"><td colSpan={6}>EY criteria (interview 25.11.2026)</td></tr>
              {ey.map(row)}
              <tr className="group"><td colSpan={6}>Devil's quadrangle</td></tr>
              {dq.map(row)}
            </tbody>
            <tfoot><tr className="strong"><td>Weighted qualitative score</td><td />{SCENARIOS.map((k) => <td key={k} className="num">{num(q.qual[k], 2)}</td>)}<td /></tr></tfoot>
          </table>
        </div>
      </Card>

      <Card title="Process redesign workshop hypotheses" sub="Illustrative directions to discuss with EY, not validated findings or universal effects. + expected improvement, − possible trade-off, · context dependent. The quadrangle provides the discussion framework.">
        <table className="tbl">
          <thead><tr><th>Heuristic</th><th>Link to this case</th><th className="c">Time</th><th className="c">Cost</th><th className="c">Quality</th><th className="c">Flexibility</th></tr></thead>
          <tbody>
            {REDESIGN_HEURISTICS.map((h) => (
              <tr key={h.name}>
                <td className="strong">{h.name}</td>
                <td>{h.link}</td>
                {(['time', 'cost', 'quality', 'flexibility'] as const).map((d) => <td key={d} className={`c eff eff-${h.effect[d] === '+' ? 'p' : h.effect[d] === '−' ? 'm' : 'n'}`}>{h.effect[d]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">Discuss each direction against your actual process. Automation can improve time and quality, but depends on accuracy and exception handling. Centralisation can improve reuse while reducing local flexibility. These hypotheses do not change the cash flows. NPV weight in the combined score: {pct(inputs.qualitative.weightQuant, 0)}.</p>
      </Card>
    </div>
  );
}
