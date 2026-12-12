import { Fragment, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { LineKey, ScenarioKey } from '../../engine/types';
import { SCENARIOS, SCENARIO_LABEL } from '../../engine/types';
import { LINE_LABEL } from '../../engine/model';
import { COLORS, eur, eurC, num } from '../format';
import { Card, Kpi, ScenarioName } from '../components/common';
import { downloadCsv } from '../state';
import type { TabProps } from '../types';

const GROUPS: { title: string; keys: LineKey[]; total: 'benefits' | 'oneTime' | 'recurring' }[] = [
  { title: 'Benefits', keys: ['benLocalFte', 'benPoolFte', 'benArbitrage', 'benCustom'], total: 'benefits' },
  { title: 'One-time costs', keys: ['otPlatform', 'otBuild', 'otIntegration', 'otEval', 'otChange', 'otStdTransition', 'otRestructuring', 'otHypercare', 'otModelSwitch', 'otCustom'], total: 'oneTime' },
  { title: 'Recurring costs', keys: ['rcTokens', 'rcPlatform', 'rcMaint', 'rcReeval', 'rcRunTeam', 'rcGovernance', 'rcCustom'], total: 'recurring' },
];

export function Scenarios({ inputs, result }: TabProps) {
  const [k, setK] = useState<ScenarioKey>(result.decision.recommended === 'none' ? 'central' : result.decision.recommended);
  const s = result.scenarios[k];
  const h = inputs.general.horizon;
  const yrs = s.years.slice(0, h);
  const sumH = (arr: number[]) => arr.slice(0, h).reduce((a, b) => a + b, 0);

  const exportCsv = () => {
    const rows: (string | number)[][] = [['Line', ...yrs.map(String), 'Total']];
    for (const g of GROUPS) {
      for (const key of g.keys) rows.push([LINE_LABEL[key], ...s.lines[key].slice(0, h).map((v) => Math.round(v)), Math.round(sumH(s.lines[key]))]);
      rows.push([`Total ${g.title.toLowerCase()}`, ...s[g.total].slice(0, h).map((v) => Math.round(v)), Math.round(sumH(s[g.total]))]);
    }
    rows.push(['Net cash flow', ...s.cashFlow.slice(0, h).map((v) => Math.round(v)), Math.round(sumH(s.cashFlow))]);
    rows.push(['Present value', ...s.pv.slice(0, h).map((v) => Math.round(v)), Math.round(sumH(s.pv))]);
    downloadCsv(`scenario-${k}.csv`, rows);
  };

  const chart = yrs.map((y, i) => ({
    year: String(y),
    decentral: result.scenarios.decentral.cashFlow[i],
    central: result.scenarios.central.cashFlow[i],
    hybrid: result.scenarios.hybrid.cashFlow[i],
  }));

  return (
    <div className="stack">
      <div className="seg" role="tablist" aria-label="Scenario">
        {SCENARIOS.map((x) => (
          <button key={x} role="tab" aria-selected={x === k} className={x === k ? 'on' : ''} onClick={() => setK(x)} style={x === k ? { borderColor: COLORS[x] } : undefined}>
            <ScenarioName k={x} />
          </button>
        ))}
      </div>

      <div className="grid grid-4">
        <Kpi label="Units local / GBS / none" value={`${s.unitsLocal} / ${s.unitsCentral} / ${result.units.filter((u) => u.active && u.assignment[k] === 'None').length}`} />
        <Kpi label="Transactions in scope p.a." value={num(s.transactions, 0)} />
        <Kpi label="Baseline FTE in scope" value={num(s.baselineFte, 1)} />
        <Kpi label="Released FTE (local + GBS pool)" value={`${num(s.localReleased, 1)} + ${num(s.poolReleased, 1)}`} />
      </div>

      {s.unitsCentral > 0 && (
        <Card title="GBS pool" sub="Freed capacity is pooled across all units served from the GBS and released once (whole FTE after buffer and minimum team).">
          <div className="grid grid-4">
            <Kpi label="FTE base in GBS" value={num(s.poolBase, 2)} hint="Existing GBS staff plus relocated positions" />
            <Kpi label="FTE needed after automation" value={num(s.poolNeed, 2)} />
            <Kpi label="Minimum staffing incl. buffer" value={num(s.poolMinStaff, 2)} />
            <Kpi label="Released FTE (pooled)" value={num(s.poolReleased, 1)} />
            <Kpi label="Existing GBS staff" value={num(s.poolExistingBase, 1)} />
            <Kpi label="GBS staff after" value={num(s.poolBase - s.poolReleased, 2)} />
            <Kpi label="Layoffs of existing GBS staff" value={num(s.gbsLayoffs, 2)} />
            <Kpi label="New hires in GBS" value={num(s.gbsHires, 2)} />
          </div>
        </Card>
      )}

      <Card title={<>Annual view: <ScenarioName k={k} /></>} sub="EUR, nominal. Totals over the horizon." actions={<button className="btn ghost" onClick={exportCsv}>Export CSV</button>}>
        <div className="tbl-wrap">
          <table className="tbl annual">
            <thead><tr><th>Line</th>{yrs.map((y) => <th key={y} className="num">{y}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>
              {GROUPS.map((g) => (
                <Fragment key={g.title}>
                  <tr className="group"><td colSpan={yrs.length + 2}>{g.title}</td></tr>
                  {g.keys.filter((key) => sumH(s.lines[key].map(Math.abs)) > 0.5).map((key) => (
                    <tr key={key}><td className="indent">{LINE_LABEL[key]}</td>{yrs.map((_, i) => <td key={i} className="num">{eur(s.lines[key][i])}</td>)}<td className="num">{eur(sumH(s.lines[key]))}</td></tr>
                  ))}
                  <tr className="subtotal"><td>Total {g.title.toLowerCase()}</td>{yrs.map((_, i) => <td key={i} className="num">{eur(s[g.total][i])}</td>)}<td className="num">{eur(sumH(s[g.total]))}</td></tr>
                </Fragment>
              ))}
              <tr className="group"><td colSpan={yrs.length + 2}>Cash flow</td></tr>
              <tr className="subtotal"><td>Net cash flow</td>{yrs.map((_, i) => <td key={i} className={`num ${s.cashFlow[i] < 0 ? 'neg' : ''}`}>{eur(s.cashFlow[i])}</td>)}<td className="num">{eur(sumH(s.cashFlow))}</td></tr>
              <tr><td className="indent">Discount factor</td>{yrs.map((_, i) => <td key={i} className="num">{num(s.discount[i], 4)}</td>)}<td /></tr>
              <tr><td className="indent">Present value</td>{yrs.map((_, i) => <td key={i} className="num">{eur(s.pv[i])}</td>)}<td className="num strong">{eur(sumH(s.pv))}</td></tr>
              <tr><td className="indent">Cumulative cash flow</td>{yrs.map((_, i) => <td key={i} className={`num ${s.cumulative[i] < 0 ? 'neg' : ''}`}>{eur(s.cumulative[i])}</td>)}<td /></tr>
              <tr className="group"><td colSpan={yrs.length + 2}>P&amp;L view</td></tr>
              <tr><td className="indent">One-time costs expensed</td>{yrs.map((_, i) => <td key={i} className="num">{eur(s.expensed[i])}</td>)}<td className="num">{eur(sumH(s.expensed))}</td></tr>
              <tr><td className="indent">Depreciation</td>{yrs.map((_, i) => <td key={i} className="num">{eur(s.depreciation[i])}</td>)}<td className="num">{eur(sumH(s.depreciation))}</td></tr>
              <tr className="subtotal"><td>EBIT effect</td>{yrs.map((_, i) => <td key={i} className={`num ${s.ebit[i] < 0 ? 'neg' : ''}`}>{eur(s.ebit[i])}</td>)}<td className="num">{eur(sumH(s.ebit))}</td></tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Net cash flow per year" sub="EUR, all scenarios.">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chart} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={COLORS.grid} vertical={false} />
            <XAxis dataKey="year" tick={{ fill: COLORS.muted, fontSize: 12 }} tickLine={false} />
            <YAxis tick={{ fill: COLORS.muted, fontSize: 12 }} tickFormatter={(v) => eurC(v)} width={64} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke={COLORS.muted} />
            <Tooltip formatter={(v, n) => [`${eur(v as number)} EUR`, SCENARIO_LABEL[n as ScenarioKey]]} />
            <Legend formatter={(v) => SCENARIO_LABEL[v as ScenarioKey]} />
            {SCENARIOS.map((x) => <Bar key={x} dataKey={x} fill={COLORS[x]} radius={[3, 3, 0, 0]} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}
