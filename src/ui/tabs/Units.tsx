import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Assignment, Unit } from '../../engine/types';
import { SCENARIOS } from '../../engine/types';
import { COLORS, eur, eurC, num } from '../format';
import { Card, Note, ScenarioName } from '../components/common';
import { Check, NumInput, Select, Tag, TextInput } from '../components/fields';
import type { TabProps } from '../types';

type Archetype = { id: string; label: string; hint: string; make: (hub: string) => Partial<Unit> };

/** Archetypes are copy templates: pick one, then adjust the values bottom-up. */
export const ARCHETYPES: Archetype[] = [
  { id: 'gbs', label: 'Already executed in the GBS', hint: 'Moved to the GBS earlier; served centrally in every scenario', make: (hub) => ({ execution: 'GBS', laborLocation: hub, fte: 4, transactions: 60000, variants: 1, systems: 2, erp: 'SAP S/4HANA', standardisation: 'High', dayRateLocal: 800, reasonLocal: '' }) },
  { id: 'std', label: 'Local, standard ERP', hint: 'Could move to the GBS without major harmonisation', make: () => ({ execution: 'Local', laborLocation: 'Germany', fte: 6, transactions: 90000, variants: 1, systems: 3, erp: 'SAP S/4HANA', standardisation: 'High', dayRateLocal: 900, reasonLocal: 'Not yet migrated' }) },
  { id: 'erp', label: 'Local, different ERP', hint: 'Low standardisation drives integration effort', make: () => ({ execution: 'Local', laborLocation: 'France', fte: 6, transactions: 85000, variants: 1, systems: 5, erp: 'Oracle EBS', standardisation: 'Low', dayRateLocal: 1000, reasonLocal: 'Different ERP' }) },
  { id: 'small', label: 'Local, small unit', hint: 'Few FTE: fixed costs of a local agent hardly pay off', make: () => ({ execution: 'Local', laborLocation: 'Switzerland', fte: 2, transactions: 25000, variants: 1, systems: 2, erp: 'SAP S/4HANA', standardisation: 'High', dayRateLocal: 1100, reasonLocal: 'Too small' }) },
  { id: 'pilot', label: 'Local with pilot and platform', hint: 'Existing pilot lowers the local build effort', make: () => ({ execution: 'Local', laborLocation: 'Germany', fte: 10, transactions: 160000, variants: 2, systems: 6, erp: 'SAP S/4HANA', standardisation: 'High', dayRateLocal: 900, pilot: true, platformExists: true, reasonLocal: 'Too individual' }) },
];

const ASSIGN_LABEL: Record<Assignment, string> = { Local: 'Local', Central: 'GBS', None: '–' };

export function Units({ inputs, result, update }: TabProps) {
  const [arch, setArch] = useState(ARCHETYPES[1].id);
  const locations = inputs.locations.map((l) => l.name);

  const set = (i: number, patch: Partial<Unit>) => update((d) => { Object.assign(d.units[i], patch); });
  const add = () => update((d) => {
    const a = ARCHETYPES.find((x) => x.id === arch)!;
    const letter = String.fromCharCode(65 + d.units.length);
    const base: Unit = {
      id: `u${Date.now().toString(36)}`, name: `Unit ${letter}`, inScope: true, execution: 'Local', reasonLocal: '', blocker: false, hybridOverride: 'Auto',
      laborLocation: d.control.gbsHub, fte: 1, transactions: 10000, variants: 1, systems: 1, erp: '', standardisation: 'High', dayRateLocal: 900, pilot: false, platformExists: false,
      comment: `From archetype: ${a.label}`,
    };
    d.units.push({ ...base, ...a.make(d.control.gbsHub) });
  });

  const chart = result.units.filter((u) => u.active).map((u) => ({
    name: u.unit.name.replace(/ \(.+\)$/, ''),
    local: u.npvLocal ?? 0,
    gbs: u.npvGbs ?? 0,
  }));

  return (
    <div className="stack">
      <Card
        title="Organisational units"
        sub="Bottom-up input per unit. Pick an archetype as a copy template, then adjust the values. Units already in the GBS are always served centrally."
        actions={
          <div className="row">
            <Select ariaLabel="Archetype" value={arch} options={ARCHETYPES.map((a) => ({ value: a.id, label: a.label }))} onChange={setArch} />
            <button className="btn" onClick={add}>Add unit</button>
          </div>
        }
      >
        <p className="small muted">{ARCHETYPES.find((a) => a.id === arch)?.hint}</p>
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead>
              <tr>
                <th>Unit</th><th>In scope</th><th>Today</th><th>Reason still local</th><th title="Hard blocker: unit may not move to the GBS">Blocker</th><th>Hybrid override</th>
                <th>Labour cost location</th><th className="num">FTE</th><th className="num">Transactions p.a.</th><th className="num">Variants</th><th className="num">Systems</th>
                <th>ERP</th><th>Standardisation</th><th className="num">IT day rate local</th><th>Pilot</th><th>Platform</th><th />
              </tr>
            </thead>
            <tbody>
              {inputs.units.map((u, i) => (
                <tr key={u.id} className={u.inScope ? '' : 'off'}>
                  <td><TextInput ariaLabel="Unit name" value={u.name} onChange={(v) => set(i, { name: v })} width={150} /></td>
                  <td className="c"><Check ariaLabel="In scope" checked={u.inScope} onChange={(v) => set(i, { inScope: v })} /></td>
                  <td><Select ariaLabel="Current execution" value={u.execution} options={['Local', 'GBS'] as const} onChange={(v) => set(i, { execution: v, laborLocation: v === 'GBS' ? inputs.control.gbsHub : u.laborLocation })} /></td>
                  <td><TextInput ariaLabel="Reason still local" value={u.reasonLocal} onChange={(v) => set(i, { reasonLocal: v })} width={120} /></td>
                  <td className="c"><Check ariaLabel="Blocker" checked={u.blocker} onChange={(v) => set(i, { blocker: v })} /></td>
                  <td><Select ariaLabel="Hybrid override" value={u.hybridOverride} options={['Auto', 'Central', 'Decentral'] as const} onChange={(v) => set(i, { hybridOverride: v })} /></td>
                  <td><Select ariaLabel="Labour cost location" value={u.laborLocation} options={locations.includes(u.laborLocation) ? locations : [u.laborLocation, ...locations]} onChange={(v) => set(i, { laborLocation: v })} /></td>
                  <td><NumInput ariaLabel="FTE" value={u.fte} onChange={(v) => set(i, { fte: v })} min={0} width={64} /></td>
                  <td><NumInput ariaLabel="Transactions" value={u.transactions} onChange={(v) => set(i, { transactions: v })} min={0} width={96} /></td>
                  <td><NumInput ariaLabel="Variants" kind="int" value={u.variants} onChange={(v) => set(i, { variants: v })} min={1} width={56} /></td>
                  <td><NumInput ariaLabel="Systems" kind="int" value={u.systems} onChange={(v) => set(i, { systems: v })} min={0} width={56} /></td>
                  <td><TextInput ariaLabel="ERP" value={u.erp} onChange={(v) => set(i, { erp: v })} width={120} /></td>
                  <td><Select ariaLabel="Standardisation" value={u.standardisation} options={['High', 'Medium', 'Low'] as const} onChange={(v) => set(i, { standardisation: v })} /></td>
                  <td><NumInput ariaLabel="IT day rate local" value={u.dayRateLocal} onChange={(v) => set(i, { dayRateLocal: v })} min={0} width={72} /></td>
                  <td className="c"><Check ariaLabel="Local pilot" checked={u.pilot} onChange={(v) => set(i, { pilot: v })} /></td>
                  <td className="c"><Check ariaLabel="Local platform" checked={u.platformExists} onChange={(v) => set(i, { platformExists: v })} /></td>
                  <td className="nowrap">
                    <button className="icon" title="Duplicate" onClick={() => update((d) => { const c = { ...d.units[i], id: `u${Date.now().toString(36)}`, name: `${d.units[i].name} copy` }; d.units.splice(i + 1, 0, c); })}>⧉</button>
                    <button className="icon" title="Delete" onClick={() => update((d) => { d.units.splice(i, 1); })}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">Full cost per FTE comes from the location table (Assumptions). IT day rate is used for local build and run efforts. Standardisation drives the integration factor (high 1.0, medium 1.6, low 2.5).</p>
      </Card>

      <Card title="Result per unit" sub="Indicative NPV per option (annuity over the horizon, no ramp-up) drives the hybrid assignment: GBS if its NPV beats the local NPV.">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Unit</th>
                {SCENARIOS.map((k) => <th key={k}><ScenarioName k={k} /></th>)}
                <th className="num">Released FTE local</th><th className="num">Freed FTE in GBS</th><th className="num">Relocated FTE <Tag t="new" /></th>
                <th className="num">Savings local p.a.</th><th className="num">Savings GBS + arbitrage p.a.</th>
                <th className="num">One-time local</th><th className="num">One-time GBS</th>
                <th className="num">NPV local</th><th className="num">NPV GBS</th><th className="num">GBS advantage</th>
              </tr>
            </thead>
            <tbody>
              {result.units.map((u) => (
                <tr key={u.unit.id} className={u.active ? '' : 'off'}>
                  <td className="strong nowrap">{u.unit.name}{!u.centralisable && u.active && u.unit.execution === 'Local' && <span className="small muted"> (not centralisable)</span>}</td>
                  {SCENARIOS.map((k) => <td key={k} className={`assign a-${u.assignment[k]}`}>{ASSIGN_LABEL[u.assignment[k]]}</td>)}
                  <td className="num">{u.localPossible ? num(u.releasableD, 1) : '–'}</td>
                  <td className="num">{u.gbsPossible ? num(u.freedC, 2) : '–'}</td>
                  <td className="num">{u.relocatedFte ? num(u.relocatedFte, 2) : '–'}</td>
                  <td className="num">{u.localPossible ? eur(u.savingsD) : '–'}</td>
                  <td className="num">{u.gbsPossible ? eur(u.savingsC + u.arbitrageC) : '–'}</td>
                  <td className="num">{u.localPossible ? eur(u.totalOtD) : '–'}</td>
                  <td className="num">{u.gbsPossible ? eur(u.totalOtC + u.allocOt) : '–'}</td>
                  <td className="num">{u.npvLocal === null ? '–' : eur(u.npvLocal)}</td>
                  <td className="num">{u.npvGbs === null ? '–' : eur(u.npvGbs)}</td>
                  <td className="num strong">{u.npvGbs !== null && u.npvLocal !== null ? eur(u.npvGbs - u.npvLocal) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.central.unitsInGbsToday > 0
          ? <Note>Central fixed costs are not allocated to units in this view: {result.central.unitsInGbsToday} unit(s) are already in the GBS, so the central agent is built anyway and only marginal costs count (setting "Auto").</Note>
          : <Note>No unit is in the GBS today: central fixed costs are allocated evenly to the {result.central.unitsCentralInCentral} units that could be served centrally.</Note>}
      </Card>

      <Card title="Indicative NPV per unit and option" sub="EUR. Bars below zero: the option does not pay off on its own.">
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chart} margin={{ top: 10, right: 16, left: 8, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke={COLORS.grid} vertical={false} />
            <XAxis dataKey="name" tick={{ fill: COLORS.muted, fontSize: 12 }} tickLine={false} axisLine={{ stroke: COLORS.grid }} />
            <YAxis tick={{ fill: COLORS.muted, fontSize: 12 }} tickFormatter={(v) => eurC(v)} width={64} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke={COLORS.muted} />
            <Tooltip formatter={(v, n) => [`${eur(v as number)} EUR`, n === 'local' ? 'Local agent' : 'Served from GBS']} />
            <Legend formatter={(v) => (v === 'local' ? 'Local agent' : 'Served from GBS')} />
            <Bar dataKey="local" fill={COLORS.decentral} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="gbs" fill={COLORS.central} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}
