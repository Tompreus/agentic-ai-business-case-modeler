import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ScenarioKey } from '../../engine/types';
import { SCENARIOS, SCENARIO_LABEL } from '../../engine/types';
import { KPI_LABEL } from '../../engine/model';
import { qualitativeScores, relocationSplit, savingsBridge } from '../../engine/analysis';
import { COLORS, eur, eurC, months, num, pct } from '../format';
import { Card, Dot, Kpi, Legend3, Note, Pill, ScenarioName } from '../components/common';
import { Select } from '../components/fields';
import type { TabProps } from '../types';

const axisTick = { fill: COLORS.muted, fontSize: 12 };

export function Dashboard({ inputs, result, go }: TabProps) {
  const d = result.decision;
  const rec = d.recommended;
  const [bridgeKey, setBridgeKey] = useState<ScenarioKey>(rec === 'none' ? 'central' : rec);
  const h = inputs.general.horizon;
  const S = result.scenarios;

  const cum = S.decentral.years.slice(0, h).map((y, i) => ({
    year: String(y),
    decentral: S.decentral.cumulative[i],
    central: S.central.cumulative[i],
    hybrid: S.hybrid.cumulative[i],
  }));

  const bridge = savingsBridge(result, bridgeKey);
  let run = 0;
  const bridgeData = bridge.map((s) => {
    if (s.kind === 'total') return { label: s.label, range: [Math.min(0, s.value), Math.max(0, s.value)] as [number, number], value: s.value, kind: s.kind };
    const from = run;
    run += s.value;
    return { label: s.label, range: [Math.min(from, run), Math.max(from, run)] as [number, number], value: s.value, kind: s.kind };
  });

  const split = useMemo(() => relocationSplit(inputs), [inputs]);
  const qual = useMemo(() => qualitativeScores(inputs, result), [inputs, result]);
  const activeUnits=result.units.filter(u=>u.active);
  const focus=rec==='none'?'central':rec;
  const focusSplit=split.find(s=>s.key===focus)!;

  return (
    <div className="stack">
      <div className="overview-meta"><span><b>{inputs.useCase.name}</b> · Finance process</span><span>{activeUnits.length} operating units</span><span>{num(activeUnits.reduce((a,u)=>a+u.unit.transactions,0),0)} transactions / year</span><span>{num(activeUnits.reduce((a,u)=>a+u.unit.fte,0),0)} baseline FTE</span></div>
      <section className={`banner ${rec === 'none' ? 'banner-none' : ''}`}>
        <div className="banner-main">
          <span className="eyebrow">Under the current assumptions</span>
          <h2>
            {rec === 'none' ? 'Revisit the assumptions' : <><Dot k={rec} onDark />{SCENARIO_LABEL[rec]}</>}
          </h2>
          <p>{d.text}</p>
          <div className="banner-actions"><button className="btn" onClick={()=>go('scenarios')}>Explore the business case <span aria-hidden>↗</span></button><button className="btn on-dark" onClick={()=>go('sensitivity')}>Stress-test the decision</button></div>
          {d.preferenceApplied && (
            <p className="small">Preference rule applied: the best scenario beats decentral by less than {eur(inputs.decision.minAdvantage)} EUR, so decentral is recommended (less organisational change).</p>
          )}
        </div>
        <div className="banner-side">
          <div className="elig">
            {SCENARIOS.map((k) => (
              <div key={k} className="elig-row">
                <ScenarioName k={k} onDark />
                <Pill tone={d.eligible[k] ? 'pass' : 'neutral'}>{k==='hybrid'&&!inputs.decision.considerHybrid?'excluded':d.eligible[k] ? 'eligible' : 'does not pass'}</Pill>
              </div>
            ))}
          </div>
          <div className="small muted">Centralisability {num(result.centralisabilityScore, 2)} / 5 · {d.gatePassed ? 'new units may move to GBS' : 'no new local units may move to GBS; existing GBS units remain'}</div>
        </div>
      </section>

      {result.warnings.length > 0 && (
        <Note tone="warn">
          <strong>Check inputs:</strong>
          <ul>{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </Note>
      )}

      <div className="grid grid-3">
        {SCENARIOS.map((k) => {
          const s = S[k];
          const kp = s.kpis;
          return (
            <section key={k} className={`card scenario-card ${rec === k ? 'is-rec' : ''}`} style={{ borderTopColor: COLORS[k] }}>
              <header className="card-head">
                <h3><ScenarioName k={k} /></h3>
                {rec === k && <Pill tone="info">recommended</Pill>}
              </header>
              <span className="eyebrow">Net present value</span>
              <div className={`big-number ${(kp.npv??0)<0?'neg':''}`}>€{eurC(kp.npv)}</div>
              <div className="kpi-grid">
                <Kpi label="IRR" value={kp.irr === null ? 'n/a' : pct(kp.irr)} />
                <Kpi label="Payback" value={months(kp.payback)} />
                <Kpi label="ROI (horizon)" value={pct(kp.roi)} />
                <Kpi label="One-time costs" value={`${eurC(kp.oneTime)}`} />
                <Kpi label="Net run-rate p.a." value={eurC(kp.netRunRate)} hint={`Benefits ${eur(kp.benefitsRunRate)} minus recurring ${eur(kp.recurringRunRate)} in year ${h}`} />
                <Kpi label="Released FTE" value={num(kp.releasedFte, 1)} />
                <Kpi label="Units local / GBS" value={`${s.unitsLocal} / ${s.unitsCentral}`} />
                <Kpi label="Token share of benefits" value={pct(kp.tokenShareBenefits)} />
              </div>
              <div className="scenario-verdict">{d.eligible[k]?'Meets decision rules and assumed capability requirements':[...d.blockers[k],...d.rules.filter(r=>r.status[k]==='Fail').map(r=>KPI_LABEL[r.rule.kpi].replace(/ \(.+\)/,''))].join(' · ')}</div>
            </section>
          );
        })}
      </div>

      <div className="grid grid-2">
        <Card title="What is really driving the value?" sub={`${SCENARIO_LABEL[focus]} scenario · same unit assignment in both views`}>
          <div className="value-split"><div><span className="eyebrow">Automation view</span><strong>€{eurC(focusSplit.pureAgent)}</strong><span>NPV excluding relocation effects</span></div><div><span className="eyebrow">Relocation contribution</span><strong>€{eurC(focusSplit.relocationEffect)}</strong><span>Incremental NPV from relocation</span></div></div>
          <p className="small muted">The automation view still uses the GBS execution plan. It is not a separate “keep all work local” counterfactual. Transition and severance treatment change with relocation.</p>
        </Card>
        <Card title="Before this becomes an investment decision" sub="The reference case is illustrative; these checks need project evidence.">
          <div className="action-list"><button onClick={()=>go('llm')}><span>01</span><div><strong>Validate the selected AI models</strong><small>Capabilities, contract prices and task-level evaluation</small></div><b>↗</b></button><button onClick={()=>go('rollout')}><span>02</span><div><strong>Calibrate the learning curve with EY</strong><small>Review rates, support effort and local oversight</small></div><b>↗</b></button><button onClick={()=>go('assumptions')}><span>03</span><div><strong>Confirm the cost assumptions</strong><small>Severance, transition and platform allocation</small></div><b>↗</b></button></div>
        </Card>
      </div>

      <Card title="The operating model behind the recommendation" sub={`${SCENARIO_LABEL[focus]} assignment${rec==='none'?' shown for inspection; no scenario is recommended':''}. Hybrid uses an indicative unit-level comparison, not a global optimisation.`} actions={<button className="btn ghost" onClick={()=>go('units')}>Edit operating units ↗</button>}>
        <div className="unit-strip">{activeUnits.map(u=><div className="unit-tile" key={u.unit.id}><span className="eyebrow">{u.unit.execution==='GBS'?'Already in GBS':'Currently local'}</span><strong>{u.unit.name}</strong><span className={`assignment-badge assignment-${u.assignment[focus]}`}>{u.assignment[focus]==='None'?'No agent':u.assignment[focus]==='Central'?'GBS agent':'Local agent'}</span><span className="small muted">{num(u.unit.fte,1)} FTE · {num(u.unit.transactions,0)} tx</span></div>)}</div>
      </Card>

      <div className="grid grid-2">
        <Card title="Cumulative cash flow" sub={`Undiscounted, EUR, ${inputs.general.startYear} to ${inputs.general.startYear + h - 1}. The break-even is where a line crosses zero.`}>
          <Legend3 />
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={cum} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="year" tick={axisTick} tickLine={false} axisLine={{ stroke: COLORS.grid }} />
              <YAxis tick={axisTick} tickFormatter={(v) => eurC(v)} width={64} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke={COLORS.muted} />
              <Tooltip formatter={(v, n) => [`${eur(v as number)} EUR`, SCENARIO_LABEL[n as ScenarioKey]]} />
              {SCENARIOS.map((k) => (
                <Line key={k} type="monotone" dataKey={k} stroke={COLORS[k]} strokeWidth={2} dot={{ r: 4, fill: COLORS[k] }} activeDot={{ r: 6 }} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card
          title="Savings bridge"
          sub="Present values that add up to the NPV: agent effect vs. relocation effect."
          actions={<Select ariaLabel="Scenario for the bridge" value={bridgeKey} options={SCENARIOS.map((k) => ({ value: k, label: SCENARIO_LABEL[k] }))} onChange={setBridgeKey} />}
        >
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={bridgeData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} horizontal={false} />
              <YAxis type="category" dataKey="label" tick={{ ...axisTick, fontSize: 12 }} width={230} tickLine={false} axisLine={false} interval={0} />
              <XAxis type="number" tick={axisTick} tickFormatter={(v) => eurC(v)} tickLine={false} axisLine={{ stroke: COLORS.grid }} />
              <ReferenceLine x={0} stroke={COLORS.muted} />
              <Tooltip formatter={(_v, _n, item) => [`${eur((item.payload as { value: number }).value)} EUR`, 'PV']} />
              <Bar dataKey="range" isAnimationActive={false}>
                {bridgeData.map((b) => (
                  <Cell key={b.label} fill={b.kind === 'total' ? COLORS[bridgeKey] : b.value >= 0 ? COLORS.pos : COLORS.neg} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card title="Decision rules" sub="Eligibility requires every active rule and the model, scope and staffing checks to pass." actions={<button className="btn ghost" onClick={() => go('decision')}>Edit rules</button>}>
          <table className="tbl">
            <thead>
              <tr><th>KPI</th><th>Rule</th>{SCENARIOS.map((k) => <th key={k} className="num"><ScenarioName k={k} /></th>)}</tr>
            </thead>
            <tbody>
              {d.rules.filter((r) => r.rule.active).map((r, i) => (
                <tr key={i}>
                  <td>{KPI_LABEL[r.rule.kpi]}</td>
                  <td className="muted">{r.rule.operator} {r.rule.kpi === 'npv' || r.rule.kpi === 'oneTime' ? eur(r.rule.threshold) : ['roi', 'irr', 'tokenShareBenefits', 'tokenShareRecurring'].includes(r.rule.kpi) ? pct(r.rule.threshold, 0) : r.rule.threshold}</td>
                  {SCENARIOS.map((k) => (
                    <td key={k} className="num">
                      <span className="cell-val">{fmtKpi(r.rule.kpi, r.values[k])}</span>
                      {r.status[k] === '–' ? <Pill tone="neutral">–</Pill> : <Pill tone={r.status[k] === 'Pass' ? 'pass' : 'fail'}>{r.status[k]}</Pill>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Automation vs. relocation" sub="Same current unit assignment in both calculations. The difference includes arbitrage, transition and changes in severance; it does not reassign hybrid units.">
          <table className="tbl">
            <thead><tr><th>Scenario</th><th className="num">Automation view</th><th className="num">Relocation</th><th className="num">Full case</th></tr></thead>
            <tbody>
              {split.map((s) => (
                <tr key={s.key}>
                  <td><ScenarioName k={s.key} /></td>
                  <td className="num">{eur(s.pureAgent)}</td>
                  <td className="num">{eur(s.relocationEffect)}</td>
                  <td className="num strong">{eur(s.withRelocation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!inputs.control.relocation && <Note tone="warn">Relocation effects are switched off in this case (Excel v0.2 setting). The full business case column shows what changes if they are included.</Note>}
          <div className="divider" />
          <h4>Qualitative view</h4>
          <table className="tbl compact">
            <thead><tr><th>Score (1 to 5)</th>{SCENARIOS.map((k) => <th key={k} className="num"><ScenarioName k={k} /></th>)}</tr></thead>
            <tbody>
              <tr><td>Qualitative criteria</td>{SCENARIOS.map((k) => <td key={k} className="num">{num(qual.qual[k], 2)}</td>)}</tr>
              <tr><td>NPV score</td>{SCENARIOS.map((k) => <td key={k} className="num">{num(qual.quant[k], 2)}</td>)}</tr>
              <tr className="strong"><td>Combined ({pct(inputs.qualitative.weightQuant, 0)} NPV)</td>{SCENARIOS.map((k) => <td key={k} className="num">{num(qual.combined[k], 2)}</td>)}</tr>
            </tbody>
          </table>
          <button className="btn ghost" onClick={() => go('qualitative')}>Open qualitative assessment</button>
        </Card>
      </div>
    </div>
  );
}

export function fmtKpi(k: string, v: number | null) {
  if (v === null) return 'n/a';
  if (['roi', 'irr', 'tokenShareBenefits', 'tokenShareRecurring'].includes(k)) return pct(v);
  if (k === 'payback') return v >= 999 ? '> horizon' : `${v} m`;
  if (k === 'centralisability') return num(v, 2);
  if (['releasedFte', 'unitsGbs', 'unitsLocal'].includes(k)) return num(v, 1);
  if (k === 'runCostPerTx') return num(v, 2);
  return eurC(v);
}
