import type { CustomBasis, CustomScenario, CustomType, Inputs } from '../../engine/types';
import { fullCostOf } from '../../engine/model';
import { eur } from '../format';
import { Card, Note } from '../components/common';
import { Check, NumField, NumInput, Select, SelectField, Tag, TextInput, Toggle, type Kind, type TagKey } from '../components/fields';
import type { TabProps, Update } from '../types';

type Getter = (x: Inputs) => number;
type Setter = (x: Inputs, v: number) => void;

function F({ inputs, update, label, get, set, kind, unit, tag, help }: { inputs: Inputs; update: Update; label: string; get: Getter; set: Setter; kind?: Kind; unit?: string; tag?: TagKey; help?: string }) {
  return <NumField label={label} value={get(inputs)} onChange={(v) => update((d) => set(d, v))} kind={kind} unit={unit} tag={tag} help={help} />;
}

export function Assumptions({ inputs, result, update }: TabProps) {
  const p = { inputs, update };
  const t = inputs.control.timing;
  const loc = inputs.locations.map((l) => l.name);
  return (
    <div className="stack">
      <div className="grid grid-3">
        <Card title="Finance">
          <div className="form-col">
            <F {...p} label="Start year" get={(x) => x.general.startYear} set={(x, v) => (x.general.startYear = v)} kind="int" unit="" />
            <F {...p} label="Horizon" get={(x) => x.general.horizon} set={(x, v) => (x.general.horizon = Math.max(1, Math.min(15, Math.round(v))))} kind="int" unit="years" help="No residual value after the horizon (agreed with EY)" />
            <F {...p} label="WACC" get={(x) => x.general.wacc} set={(x, v) => (x.general.wacc = v)} kind="pct" tag="A" />
            <F {...p} label="FX rate" get={(x) => x.general.fx} set={(x, v) => (x.general.fx = v)} unit="USD per EUR" />
            <F {...p} label="Wage growth" get={(x) => x.general.wageGrowth} set={(x, v) => (x.general.wageGrowth = v)} kind="pct" unit="% p.a." />
            <F {...p} label="IT and licence cost growth" get={(x) => x.general.itGrowth} set={(x, v) => (x.general.itGrowth = v)} kind="pct" unit="% p.a." />
            <F {...p} label="Transaction volume growth" get={(x) => x.general.volumeGrowth} set={(x, v) => (x.general.volumeGrowth = v)} kind="pct" unit="% p.a." />
            <F {...p} label="Token price decline" get={(x) => x.general.tokenPriceDecline} set={(x, v) => (x.general.tokenPriceDecline = v)} kind="pct" unit="% p.a." tag="A" />
            <F {...p} label="Capitalised share of one-time costs" get={(x) => x.general.capitalisedShare} set={(x, v) => (x.general.capitalisedShare = v)} kind="pct" />
            <F {...p} label="Depreciation period" get={(x) => x.general.depreciationYears} set={(x, v) => (x.general.depreciationYears = v)} kind="int" unit="years" />
          </div>
        </Card>

        <Card title="Labour and FTE realisation" sub="Automation only saves money if FTE are actually released.">
          <div className="form-col">
            <SelectField label="Savings recognition" value={inputs.labour.method} options={['Headcount steps', 'Proportional'] as const} onChange={(v) => update((d) => { d.labour.method = v; })} help="Headcount steps: whole FTE after buffer and minimum team; proportional: share of freed capacity" />
            <F {...p} label="FTE step size" get={(x) => x.labour.step} set={(x, v) => (x.labour.step = v)} unit="FTE" />
            <F {...p} label="Substitution buffer" get={(x) => x.labour.buffer} set={(x, v) => (x.labour.buffer = v)} kind="pct" tag="A" />
            <F {...p} label="Minimum residual team per local unit" get={(x) => x.labour.minTeamLocal} set={(x, v) => (x.labour.minTeamLocal = v)} unit="FTE" />
            <F {...p} label="Minimum residual team in GBS pool" get={(x) => x.labour.minTeamGbs} set={(x, v) => (x.labour.minTeamGbs = v)} unit="FTE" />
            <F {...p} label="Realisation rate (proportional only)" get={(x) => x.labour.realisationRate} set={(x, v) => (x.labour.realisationRate = v)} kind="pct" />
            <F {...p} label="Productive hours per FTE" get={(x) => x.labour.productiveHours} set={(x, v) => (x.labour.productiveHours = v)} unit="h p.a." />
            <F {...p} label="Restructuring cost per released FTE" get={(x) => x.labour.restructuringMonths} set={(x, v) => (x.labour.restructuringMonths = v)} unit="months of full cost" tag="A" />
            <F {...p} label="FTE needed in GBS per local FTE" get={(x) => x.labour.gbsFactor} set={(x, v) => (x.labour.gbsFactor = v)} unit="factor" tag="A" />
            <F {...p} label="Transition cost per relocated FTE" get={(x) => x.labour.transitionCostPerFte} set={(x, v) => (x.labour.transitionCostPerFte = v)} kind="eur" tag="A" help="Recruiting, onboarding and knowledge transfer in the GBS" />
          </div>
        </Card>

        <Card title="Operating model and timing">
          <div className="form-col">
            <SelectField label="GBS hub location" value={inputs.control.gbsHub} options={loc} onChange={(v) => update((d) => { d.control.gbsHub = v; })} help={`Full cost per FTE in the GBS: ${eur(result.gbsCost)} EUR`} />
            <Toggle label="Include relocation effects (wage arbitrage, transition)" checked={inputs.control.relocation} onChange={(v) => update((d) => { d.control.relocation = v; })} tag="EY" help="EY (25.11) and interim presentation: always included. Off only to reproduce Excel v0.2." />
            <div className="sub-head">Decentral</div>
            <F {...p} label="Go-live month" get={(x) => x.control.timing.dGoLive} set={(x, v) => (x.control.timing.dGoLive = v)} kind="int" unit="month" tag="A" />
            <F {...p} label="Build duration" get={(x) => x.control.timing.dBuild} set={(x, v) => (x.control.timing.dBuild = v)} kind="int" unit="months" tag="A" />
            <F {...p} label="Ramp-up to target automation" get={(x) => x.control.timing.dRamp} set={(x, v) => (x.control.timing.dRamp = v)} kind="int" unit="months" tag="A" />
            <div className="sub-head">Central (GBS)</div>
            <F {...p} label="Go-live month" get={(x) => x.control.timing.cGoLive} set={(x, v) => (x.control.timing.cGoLive = v)} kind="int" unit="month" tag="A" help="Later, because the process is standardised first" />
            <F {...p} label="Build duration" get={(x) => x.control.timing.cBuild} set={(x, v) => (x.control.timing.cBuild = v)} kind="int" unit="months" tag="A" />
            <F {...p} label="Ramp-up to target automation" get={(x) => x.control.timing.cRamp} set={(x, v) => (x.control.timing.cRamp = v)} kind="int" unit="months" tag="A" />
            <div className="sub-head">Automation uplift by operating model</div>
            <F {...p} label="Uplift decentral" get={(x) => x.control.upliftDecentral} set={(x, v) => (x.control.upliftDecentral = v)} kind="pct" unit="%-points" tag="A" />
            <F {...p} label="Uplift central" get={(x) => x.control.upliftCentral} set={(x, v) => (x.control.upliftCentral = v)} kind="pct" unit="%-points" tag="A" help="e.g. +5 %-points through more data and reuse; to validate with EY" />
            {t.cGoLive - t.cBuild < 1 && <Note tone="warn">Central build would start before month 1; only months from 1 are counted.</Note>}
          </div>
        </Card>
      </div>

      <div className="grid grid-3">
        <Card title="IT rates and platform" sub="Platform = LLM gateway, agent runtime, observability, guardrails, IAM.">
          <div className="form-col">
            <F {...p} label="Day rate central team (GBS / CoE)" get={(x) => x.itRates.dayRateCentral} set={(x, v) => (x.itRates.dayRateCentral = v)} kind="eur" unit="EUR per PT" tag="A" />
            <F {...p} label="IT full cost per FTE" get={(x) => x.itRates.itFteCost} set={(x, v) => (x.itRates.itFteCost = v)} kind="eur" unit="EUR p.a." tag="A" />
            <F {...p} label="Platform setup central" get={(x) => x.platform.setupCentralPt} set={(x, v) => (x.platform.setupCentralPt = v)} unit="PT" tag="A" />
            <F {...p} label="Platform run central" get={(x) => x.platform.runCentral} set={(x, v) => (x.platform.runCentral = v)} kind="eur" unit="EUR p.a." tag="A" />
            <SelectField
              label={<>Allocation key for central platform, CoE, governance <Tag t="new" /></>}
              value={inputs.method.allocation.method}
              options={[{ value: 'fixed', label: 'Fixed share' }, { value: 'useCases', label: '1 / number of use cases' }, { value: 'volume', label: 'Share of platform transactions' }] as const}
              onChange={(v) => update((d) => { d.method.allocation.method = v; })}
              help="EY (25.11): flat share is fine; driver-based keys as alternative"
            />
            {inputs.method.allocation.method === 'fixed' && <F {...p} label="Allocated share to this use case" get={(x) => x.platform.allocShareCentral} set={(x, v) => (x.platform.allocShareCentral = v)} kind="pct" tag="A" help="Sensitivity 10 / 20 / 50 % in the Sensitivity tab" />}
            {inputs.method.allocation.method === 'useCases' && <F {...p} label="Use cases on the platform" get={(x) => x.method.allocation.useCases} set={(x, v) => (x.method.allocation.useCases = Math.max(1, v))} kind="int" unit="#" tag="A" />}
            {inputs.method.allocation.method === 'volume' && <F {...p} label="Transactions on the platform (all use cases)" get={(x) => x.method.allocation.platformTransactions} set={(x, v) => (x.method.allocation.platformTransactions = v)} unit="p.a." tag="A" />}
            <p className="small muted">Effective share: {(result.central.allocShare * 100).toFixed(1)} %</p>
            <F {...p} label="Platform setup per local unit" get={(x) => x.platform.setupLocalPt} set={(x, v) => (x.platform.setupLocalPt = v)} unit="PT" tag="A" />
            <F {...p} label="Platform run per local unit" get={(x) => x.platform.runLocal} set={(x, v) => (x.platform.runLocal = v)} kind="eur" unit="EUR p.a." tag="A" />
            <F {...p} label="Share of local platform allocated" get={(x) => x.platform.allocShareLocal} set={(x, v) => (x.platform.allocShareLocal = v)} kind="pct" tag="A" />
          </div>
        </Card>

        <Card title="Integration and reuse">
          <div className="form-col">
            <F {...p} label="Effort per connector (standard API)" get={(x) => x.integration.connectorPt} set={(x, v) => (x.integration.connectorPt = v)} unit="PT" tag="A" />
            <F {...p} label="Standardisation factor: high" get={(x) => x.integration.stdFactorHigh} set={(x, v) => (x.integration.stdFactorHigh = v)} unit="factor" />
            <F {...p} label="Standardisation factor: medium" get={(x) => x.integration.stdFactorMedium} set={(x, v) => (x.integration.stdFactorMedium = v)} unit="factor" tag="A" />
            <F {...p} label="Standardisation factor: low" get={(x) => x.integration.stdFactorLow} set={(x, v) => (x.integration.stdFactorLow = v)} unit="factor" tag="A" />
            <F {...p} label="Standardisation factor GBS landscape" get={(x) => x.integration.stdFactorGbs} set={(x, v) => (x.integration.stdFactorGbs = v)} unit="factor" />
            <F {...p} label="Build for reuse uplift" get={(x) => x.integration.reuseUplift} set={(x, v) => (x.integration.reuseUplift = v)} unit="factor" tag="A" />
            <F {...p} label="Configuration per further instance" get={(x) => x.integration.configShare} set={(x, v) => (x.integration.configShare = v)} kind="pct" unit="% of build" tag="A" />
            <F {...p} label="Localisation per unit (central agent)" get={(x) => x.integration.localisationShare} set={(x, v) => (x.integration.localisationShare = v)} kind="pct" unit="% of build" tag="A" />
            <F {...p} label="Coordination uplift central" get={(x) => x.integration.coordinationUplift} set={(x, v) => (x.integration.coordinationUplift = v)} kind="pct" tag="A" />
            <F {...p} label="Pilot discount (existing local pilot)" get={(x) => x.integration.pilotDiscount} set={(x, v) => (x.integration.pilotDiscount = v)} kind="pct" tag="A" />
            <F {...p} label="Integration maintenance" get={(x) => x.integration.maintenanceShare} set={(x, v) => (x.integration.maintenanceShare = v)} kind="pct" unit="% of build p.a." tag="A" />
          </div>
        </Card>

        <Card title="Run team, governance and model lifecycle">
          <div className="form-col">
            <F {...p} label="Run team per local unit" get={(x) => x.runTeam.runTeamLocal} set={(x, v) => (x.runTeam.runTeamLocal = v)} unit="FTE" tag="A" />
            <F {...p} label="Run team central, CoE base" get={(x) => x.runTeam.coeBase} set={(x, v) => (x.runTeam.coeBase = v)} unit="FTE" tag="A" />
            <F {...p} label="Run team central, dedicated" get={(x) => x.runTeam.dedicated} set={(x, v) => (x.runTeam.dedicated = v)} unit="FTE" tag="A" />
            <F {...p} label="Run team central, per served unit" get={(x) => x.runTeam.perServedUnit} set={(x, v) => (x.runTeam.perServedUnit = v)} unit="FTE" tag="A" />
            <F {...p} label="Governance per local unit" get={(x) => x.runTeam.governanceLocal} set={(x, v) => (x.runTeam.governanceLocal = v)} unit="FTE" tag="A" />
            <F {...p} label="Group governance in decentral model" get={(x) => x.runTeam.groupGovernanceDecentral} set={(x, v) => (x.runTeam.groupGovernanceDecentral = v)} unit="FTE" tag="A" />
            <F {...p} label="Governance and FinOps central" get={(x) => x.runTeam.governanceCentral} set={(x, v) => (x.runTeam.governanceCentral = v)} unit="FTE" tag="A" />
            <F {...p} label="Model releases requiring re-evaluation" get={(x) => x.runTeam.releasesPerYear} set={(x, v) => (x.runTeam.releasesPerYear = v)} unit="per year" tag="A" />
            <F {...p} label="Re-evaluation per local agent and variant" get={(x) => x.runTeam.reevalLocalPt} set={(x, v) => (x.runTeam.reevalLocalPt = v)} unit="PT" tag="A" />
            <F {...p} label="Re-evaluation central agent" get={(x) => x.runTeam.reevalCentralPt} set={(x, v) => (x.runTeam.reevalCentralPt = v)} unit="PT" tag="A" />
            <F {...p} label="Re-evaluation localisation per served unit" get={(x) => x.runTeam.reevalPerServedUnitPt} set={(x, v) => (x.runTeam.reevalPerServedUnitPt = v)} unit="PT" tag="A" />
            <div className="sub-head">Model switch</div>
            <F {...p} label="Switch effort per local agent and variant" get={(x) => x.modelSwitch.effortLocalPt} set={(x, v) => (x.modelSwitch.effortLocalPt = v)} unit="PT" tag="A" />
            <F {...p} label="Switch effort central agent" get={(x) => x.modelSwitch.effortCentralPt} set={(x, v) => (x.modelSwitch.effortCentralPt = v)} unit="PT" tag="A" />
            <F {...p} label="Switch effort per served unit" get={(x) => x.modelSwitch.effortPerServedUnitPt} set={(x, v) => (x.modelSwitch.effortPerServedUnitPt = v)} unit="PT" tag="A" />
            <F {...p} label="Parallel run of old and new model" get={(x) => x.modelSwitch.parallelRunMonths} set={(x, v) => (x.modelSwitch.parallelRunMonths = v)} unit="months" tag="A" />
          </div>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card title={<>Hypercare and roll-out <Tag t="new" /></>} sub="Midterm feedback: at the start the agent makes more mistakes. More cases are reviewed right after go-live; the excess decays linearly to the target review rate. To check with EY.">
          <div className="form-col">
            <Toggle label="Include hypercare costs" checked={inputs.method.hypercare.enabled} onChange={(v) => update((d) => { d.method.hypercare.enabled = v; })} />
            <F {...p} label="Review rate at go-live" get={(x) => x.method.hypercare.initialReviewRate} set={(x, v) => (x.method.hypercare.initialReviewRate = v)} kind="pct" tag="A" help={`Target review rate after hypercare: ${(inputs.useCase.reviewRate * 100).toFixed(0)} %`} />
            <F {...p} label="Hypercare duration" get={(x) => x.method.hypercare.months} set={(x, v) => (x.method.hypercare.months = Math.max(1, Math.round(v)))} kind="int" unit="months" tag="A" />
            <F {...p} label="Support per local agent" get={(x) => x.method.hypercare.supportPtLocal} set={(x, v) => (x.method.hypercare.supportPtLocal = v)} unit="PT" tag="A" />
            <F {...p} label="Support central agent" get={(x) => x.method.hypercare.supportPtCentral} set={(x, v) => (x.method.hypercare.supportPtCentral = v)} unit="PT" tag="A" />
            <F {...p} label="Support per served unit (central)" get={(x) => x.method.hypercare.supportPtPerServedUnit} set={(x, v) => (x.method.hypercare.supportPtPerServedUnit = v)} unit="PT" tag="A" />
          </div>
        </Card>

        <Card title="Sensitivity multipliers" sub="1.00 = base case. Applied to the respective cost or benefit lines in every scenario.">
          <div className="form-col">
            <F {...p} label="Benefits (FTE savings and arbitrage)" get={(x) => x.control.mult.benefits} set={(x, v) => (x.control.mult.benefits = v)} unit="x" />
            <F {...p} label="One-time costs" get={(x) => x.control.mult.oneTime} set={(x, v) => (x.control.mult.oneTime = v)} unit="x" />
            <F {...p} label="Recurring costs (excl. tokens)" get={(x) => x.control.mult.recurring} set={(x, v) => (x.control.mult.recurring = v)} unit="x" />
            <F {...p} label="Token costs" get={(x) => x.control.mult.tokens} set={(x, v) => (x.control.mult.tokens = v)} unit="x" tag="L" help="Token use can vary strongly between runs (Bai et al. 2026)" />
          </div>
        </Card>
      </div>

      <Card title="Locations" sub="Full cost per FTE = salary x (1 + overhead). Used for current execution and for the GBS hub." actions={<button className="btn" onClick={() => update((d) => { d.locations.push({ name: 'New location', city: '', salary: 30000, overhead: 0.2 }); })}>Add location</button>}>
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead><tr><th>Location</th><th>City / hub</th><th className="num">Salary p.a. (EUR)</th><th className="num">Overhead</th><th className="num">Full cost per FTE</th><th /></tr></thead>
            <tbody>
              {inputs.locations.map((l, i) => (
                <tr key={i} className={l.name === inputs.control.gbsHub ? 'hl' : ''}>
                  <td><TextInput value={l.name} onChange={(v) => update((d) => {
                    const old = d.locations[i].name;
                    d.locations[i].name = v;
                    d.units.forEach((u) => { if (u.laborLocation === old) u.laborLocation = v; });
                    if (d.control.gbsHub === old) d.control.gbsHub = v;
                  })} width={140} /></td>
                  <td><TextInput value={l.city} onChange={(v) => update((d) => { d.locations[i].city = v; })} width={120} /></td>
                  <td><NumInput value={l.salary} onChange={(v) => update((d) => { d.locations[i].salary = v; })} width={96} /></td>
                  <td><NumInput kind="pct" value={l.overhead} onChange={(v) => update((d) => { d.locations[i].overhead = v; })} width={60} /> %</td>
                  <td className="num">{eur(fullCostOf(l.salary, l.overhead))}</td>
                  <td><button className="icon" title="Delete" onClick={() => update((d) => { d.locations.splice(i, 1); })}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Custom lines" sub="Additional benefits or costs that the standard logic does not cover, e.g. AI Act documentation or early payment discounts." actions={<button className="btn" onClick={() => update((d) => { d.custom.push({ description: 'New line', type: 'Recurring cost', scenario: 'All scenarios', basis: 'Fixed', amount: 0, startYear: 1, endYear: 0, escalate: false, comment: '' }); })}>Add line</button>}>
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead><tr><th>Description</th><th>Type</th><th>Scenario</th><th>Basis</th><th className="num">Amount (EUR)</th><th className="num">Start year</th><th className="num">End year (0 = open)</th><th>Escalate</th><th>Comment</th><th /></tr></thead>
            <tbody>
              {inputs.custom.map((c, i) => (
                <tr key={i}>
                  <td><TextInput value={c.description} onChange={(v) => update((d) => { d.custom[i].description = v; })} width={220} /></td>
                  <td><Select value={c.type} options={['Benefit', 'One-time cost', 'Recurring cost'] as CustomType[]} onChange={(v) => update((d) => { d.custom[i].type = v; })} /></td>
                  <td><Select value={c.scenario} options={['All scenarios', 'Decentral', 'Central', 'Hybrid'] as CustomScenario[]} onChange={(v) => update((d) => { d.custom[i].scenario = v; })} /></td>
                  <td><Select value={c.basis} options={['Fixed', 'Per local unit', 'Per central unit', 'Per transaction', 'Per FTE in scope'] as CustomBasis[]} onChange={(v) => update((d) => { d.custom[i].basis = v; })} /></td>
                  <td><NumInput value={c.amount} onChange={(v) => update((d) => { d.custom[i].amount = v; })} width={90} /></td>
                  <td><NumInput kind="int" value={c.startYear} onChange={(v) => update((d) => { d.custom[i].startYear = v; })} width={56} /></td>
                  <td><NumInput kind="int" value={c.endYear} onChange={(v) => update((d) => { d.custom[i].endYear = v; })} width={56} /></td>
                  <td className="c"><Check checked={c.escalate} onChange={(v) => update((d) => { d.custom[i].escalate = v; })} /></td>
                  <td><TextInput value={c.comment} onChange={(v) => update((d) => { d.custom[i].comment = v; })} width={200} /></td>
                  <td><button className="icon" title="Delete" onClick={() => update((d) => { d.custom.splice(i, 1); })}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">Per transaction grows with the volume growth; escalation uses the IT cost growth. One-time costs fall into the start year.</p>
      </Card>
    </div>
  );
}
