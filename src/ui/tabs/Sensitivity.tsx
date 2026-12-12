import { useMemo, useState } from 'react';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Inputs, ScenarioKey } from '../../engine/types';
import { SCENARIOS, SCENARIO_LABEL } from '../../engine/types';
import { allocationSensitivity, clone, MC_DEFAULTS, monteCarlo, scaleCurve, sweep, SWEEPS, tornado, unitsServedCurve, type McResult, type TornadoTarget } from '../../engine/analysis';
import { COLORS, eur, eurC, months, num, pct } from '../format';
import { Card, Legend3, Note, Pill, ScenarioName } from '../components/common';
import { NumInput, Select, Toggle } from '../components/fields';
import type { TabProps } from '../types';

const tick = { fill: COLORS.muted, fontSize: 12 };
const TARGETS: { value: TornadoTarget; label: string }[] = [
  { value: 'gap', label: 'NPV gap central minus decentral' },
  { value: 'decentral', label: 'NPV decentral' },
  { value: 'central', label: 'NPV central' },
  { value: 'hybrid', label: 'NPV hybrid' },
];

const pureAgent = (x: Inputs) => { const y = clone(x); y.control.relocation = false; return y; };

export function Sensitivity({ inputs }: TabProps) {
  const [target, setTarget] = useState<TornadoTarget>('gap');
  const [sweepId, setSweepId] = useState(SWEEPS[0].id);
  const [pure, setPure] = useState(false);
  const [template, setTemplate] = useState(inputs.units.find((u) => u.execution === 'Local')?.id ?? inputs.units[0]?.id ?? '');
  const [mcN, setMcN] = useState(400);
  const [mc, setMc] = useState<McResult | null>(null);
  const [mcBusy, setMcBusy] = useState(false);
  const [mcFor, setMcFor] = useState<Inputs | null>(null);

  const base = useMemo(() => (pure ? pureAgent(inputs) : inputs), [pure, inputs]);
  const tor = useMemo(() => tornado(inputs, target), [inputs, target]);
  const alloc = useMemo(() => allocationSensitivity(inputs), [inputs]);
  const sw = useMemo(() => sweep(base, SWEEPS.find((s) => s.id === sweepId)!), [base, sweepId]);
  const served = useMemo(() => unitsServedCurve(base), [base]);
  const scale = useMemo(() => scaleCurve(base, template, 12), [base, template]);

  const torData = tor.map((r) => ({ label: r.label, low: r.low - r.base, high: r.high - r.base, lowLabel: r.lowLabel, highLabel: r.highLabel, lowAbs: r.low, highAbs: r.high }));
  const baseVal = tor[0]?.base ?? 0;
  const def = SWEEPS.find((s) => s.id === sweepId)!;

  const runMc = () => {
    setMcBusy(true);
    setTimeout(() => {
      setMc(monteCarlo(inputs, mcN, 42));
      setMcFor(inputs);
      setMcBusy(false);
    }, 20);
  };

  return (
    <div className="stack">
      <Card
        title="Tornado: what drives the result?"
        sub={`Each driver is moved to its low and high value while everything else stays at the base case. Base value: ${eur(baseVal)} EUR.`}
        actions={<Select ariaLabel="Target" value={target} options={TARGETS} onChange={setTarget} />}
      >
        <ResponsiveContainer width="100%" height={Math.max(320, torData.length * 30)}>
          <BarChart data={torData} layout="vertical" stackOffset="sign" margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={COLORS.grid} horizontal={false} />
            <XAxis type="number" tick={tick} tickFormatter={(v) => eurC(v)} />
            <YAxis type="category" dataKey="label" width={260} tick={{ ...tick, fontSize: 12 }} tickLine={false} axisLine={false} />
            <ReferenceLine x={0} stroke={COLORS.ink} />
            <Tooltip
              formatter={(_v, n, item) => {
                const p = item.payload as (typeof torData)[number];
                return n === 'low' ? [`${eur(p.lowAbs)} EUR`, `Low (${p.lowLabel})`] : [`${eur(p.highAbs)} EUR`, `High (${p.highLabel})`];
              }}
            />
            <Legend formatter={(v) => (v === 'low' ? 'Driver at low value' : 'Driver at high value')} />
            <Bar dataKey="low" stackId="t" fill="#2E2E38" isAnimationActive={false} />
            <Bar dataKey="high" stackId="t" fill="#FFE600" stroke="#2E2E38" strokeWidth={0.5} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
        <p className="small muted">Bars show the change against the base value. Drivers: automation potential and wages ±20 %, allocation share 10 to 50 %, token cost x0.5 to x3, central go-live ±3 months, and more.</p>
      </Card>

      <Card title="Allocation key sensitivity (EY: 10 / 20 / 50 %)" sub="Share of central platform, CoE and governance costs allocated to this use case.">
        <table className="tbl">
          <thead><tr><th>Allocated share</th>{SCENARIOS.map((k) => <th key={k} className="num">NPV <ScenarioName k={k} /></th>)}{SCENARIOS.map((k) => <th key={`p${k}`} className="num">Payback <ScenarioName k={k} /></th>)}<th>Recommendation</th></tr></thead>
          <tbody>
            {alloc.map((a) => (
              <tr key={a.share}>
                <td className="strong">{pct(a.share, 0)}</td>
                {SCENARIOS.map((k) => <td key={k} className="num">{eur(a.npv[k])}</td>)}
                {SCENARIOS.map((k) => <td key={`p${k}`} className="num">{months(a.payback[k])}</td>)}
                <td>{a.recommended === 'none' ? <Pill tone="fail">none</Pill> : <ScenarioName k={a.recommended} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card
        title="Tipping points"
        sub="Where does the better operating model change? Tipping point = crossing of the central and decentral NPV."
        actions={<Toggle label="Pure agentic AI view (without relocation effects)" checked={pure} onChange={setPure} />}
      >
        <div className="row">
          <Select ariaLabel="Parameter" value={sweepId} options={SWEEPS.map((s) => ({ value: s.id, label: s.label }))} onChange={setSweepId} />
          {sw.crossings.length > 0
            ? <Pill tone="info">tipping point at {sw.crossings.map((c) => def.format(Math.round(c * 100) / 100)).join(', ')}</Pill>
            : <Pill tone="neutral">no crossing in this range</Pill>}
        </div>
        <Legend3 />
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={sw.points} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={COLORS.grid} vertical={false} />
            <XAxis dataKey="label" tick={tick} tickLine={false} />
            <YAxis tick={tick} tickFormatter={(v) => eurC(v)} width={64} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke={COLORS.muted} />
            <Tooltip formatter={(v, n) => [`${eur(v as number)} EUR`, SCENARIO_LABEL[n as ScenarioKey] ?? n]} />
            {SCENARIOS.map((k) => <Line key={k} dataKey={k} stroke={COLORS[k]} strokeWidth={2} dot={{ r: 4, fill: COLORS[k] }} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
        <p className="small muted">x-axis: {def.label}. Recommendation per point: {sw.points.map((p) => `${p.label}: ${p.recommended}`).join(' · ')}</p>
      </Card>

      <div className="grid grid-2">
        <Card title="Units served from the GBS" sub="Full-model NPV when the k most attractive local units are moved to the GBS (k = 0: today's GBS units only).">
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={served.map((p) => ({ ...p, label: p.k === 0 ? 'GBS today' : `+ ${p.moved.replace(/ \(.+\)$/, '')}` }))} margin={{ top: 10, right: 16, left: 8, bottom: 30 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ ...tick, fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} tickLine={false} />
              <YAxis tick={tick} tickFormatter={(v) => eurC(v)} width={64} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke={COLORS.muted} />
              <Tooltip formatter={(v, n) => [`${eur(v as number)} EUR`, n === 'npv' ? 'NPV' : 'One-time costs']} />
              <Bar dataKey="npv" fill={COLORS.central} isAnimationActive={false} />
              <Line dataKey="oneTime" stroke={COLORS.muted} strokeDasharray="4 3" dot={{ r: 3 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="small muted">Bars: NPV. Dashed line: one-time costs.</p>
        </Card>

        <Card
          title="Economies of scale"
          sub="n identical copies of one unit (x-axis), nobody in the GBS today. NPV in EUR. From how many units does one central agent beat one agent per unit?"
          actions={<Select ariaLabel="Template unit" value={template} options={inputs.units.filter((u) => u.execution === 'Local').map((u) => ({ value: u.id, label: u.name }))} onChange={setTemplate} />}
        >
          <div className="row">
            {scale.tipping ? <Pill tone="info">tipping point: {scale.tipping} units</Pill> : <Pill tone="neutral">central does not win up to 12 units</Pill>}
            <span className="small muted">{pure ? 'Pure agentic AI view' : 'Including relocation effects'} (toggle above)</span>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={scale.points} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="n" tick={tick} tickLine={false} />
              <YAxis tick={tick} tickFormatter={(v) => eurC(v)} width={64} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke={COLORS.muted} />
              <Tooltip formatter={(v, n) => [`${eur(v as number)} EUR`, SCENARIO_LABEL[n as ScenarioKey]]} labelFormatter={(l) => `${l} units`} />
              <Line dataKey="decentral" stroke={COLORS.decentral} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
              <Line dataKey="central" stroke={COLORS.central} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card
        title="Monte Carlo simulation"
        sub="Key drivers drawn from triangular distributions (min, mode, max). Shows how robust the recommendation is."
        actions={
          <div className="row">
            <span className="small">Runs</span>
            <NumInput value={mcN} onChange={(v) => setMcN(Math.max(50, Math.min(3000, Math.round(v))))} kind="int" width={72} />
            <button className="btn" onClick={runMc} disabled={mcBusy}>{mcBusy ? 'Running…' : mc ? 'Run again' : 'Run simulation'}</button>
          </div>
        }
      >
        <table className="tbl compact">
          <thead><tr><th>Driver</th><th className="num">Min</th><th className="num">Mode</th><th className="num">Max</th></tr></thead>
          <tbody>{MC_DEFAULTS.map((d) => <tr key={d.id}><td>{d.label}</td><td className="num">{d.min}</td><td className="num">{d.mode}</td><td className="num">{d.max}</td></tr>)}</tbody>
        </table>
        {mc && (
          <>
            <div className="divider" />
            {mcFor !== inputs && <Note tone="warn">Inputs changed since the last run. Run the simulation again to update.</Note>}
            <table className="tbl">
              <thead><tr><th>Scenario</th><th className="num">P10</th><th className="num">P50</th><th className="num">P90</th><th className="num">P(NPV &gt; 0)</th><th className="num">Best NPV in</th><th className="num">Recommended in</th></tr></thead>
              <tbody>
                {SCENARIOS.map((k) => (
                  <tr key={k}>
                    <td><ScenarioName k={k} /></td>
                    <td className="num">{eur(mc.stats[k].p10)}</td>
                    <td className="num strong">{eur(mc.stats[k].p50)}</td>
                    <td className="num">{eur(mc.stats[k].p90)}</td>
                    <td className="num">{pct(mc.stats[k].pPositive, 0)}</td>
                    <td className="num">{pct(mc.bestNpvShare[k], 0)}</td>
                    <td className="num">{pct(mc.recommendedShare[k], 0)}</td>
                  </tr>
                ))}
                <tr><td className="muted">No scenario eligible</td><td colSpan={5} /><td className="num">{pct(mc.recommendedShare.none, 0)}</td></tr>
              </tbody>
            </table>
            <Legend3 />
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={mc.histogram} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="bin" tick={{ ...tick, fontSize: 11 }} tickLine={false} interval={2} />
                <YAxis tick={tick} width={40} tickLine={false} axisLine={false} />
                <Tooltip formatter={(v, n) => [`${v} runs`, SCENARIO_LABEL[n as ScenarioKey]]} labelFormatter={(l) => `NPV from ${l} EUR`} />
                {SCENARIOS.map((k) => <Area key={k} type="step" dataKey={k} stroke={COLORS[k]} fill={COLORS[k]} fillOpacity={0.15} strokeWidth={2} isAnimationActive={false} />)}
              </ComposedChart>
            </ResponsiveContainer>
            <p className="small muted">{num(mc.n, 0)} runs, seed 42 (reproducible). Histogram of the NPV per scenario.</p>
          </>
        )}
        {!mc && <Note>Press "Run simulation" to compute the distribution ({mcN} runs take about a second).</Note>}
      </Card>
    </div>
  );
}
