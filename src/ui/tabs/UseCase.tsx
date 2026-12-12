import type { Complexity } from '../../engine/types';
import { pct, num } from '../format';
import { Card, Note } from '../components/common';
import { Check, NumField, NumInput, Select, Tag, TextInput } from '../components/fields';
import type { TabProps } from '../types';

export function UseCase({ inputs, result, update }: TabProps) {
  const uc = inputs.useCase;
  const sumShares = uc.steps.reduce((s, x) => s + x.timeShare, 0);
  const sumWeights = uc.criteria.reduce((s, x) => s + x.weight, 0);

  return (
    <div className="stack">
      <Card title="Use case" sub="One process area per business case. For another process, save this case (Export) and start a new one.">
        <div className="form-grid">
          <label className="field"><span className="field-label">Use case</span><TextInput value={uc.name} onChange={(v) => update((d) => { d.useCase.name = v; })} /></label>
          <label className="field"><span className="field-label">Function</span><TextInput value={uc.fn} onChange={(v) => update((d) => { d.useCase.fn = v; })} /></label>
          <label className="field"><span className="field-label">Transaction (unit of work)</span><TextInput value={uc.transaction} onChange={(v) => update((d) => { d.useCase.transaction = v; })} /></label>
          <NumField label="Agent runs per transaction" value={uc.runsPerTransaction} onChange={(v) => update((d) => { d.useCase.runsPerTransaction = v; })} unit="runs" help="Tokens are paid for every run, also if the case is not automated in the end" />
        </div>
      </Card>

      <Card
        title="Sub-process steps"
        sub="The automation rate is derived bottom-up: time share x automation potential of every in-scope step. Complexity drives the model routing (simple steps can run on a small model)."
        actions={<button className="btn" onClick={() => update((d) => { d.useCase.steps.push({ name: 'New step', timeShare: 0, potential: 0, inScope: true, complexity: 'Standard', description: '' }); })}>Add step</button>}
      >
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead><tr><th>Step</th><th className="num">Time share</th><th className="num">Automation potential</th><th>In agent scope</th><th>Complexity <Tag t="new" /></th><th className="num">Contribution</th><th>Description</th><th /></tr></thead>
            <tbody>
              {uc.steps.map((s, i) => (
                <tr key={i}>
                  <td><TextInput value={s.name} onChange={(v) => update((d) => { d.useCase.steps[i].name = v; })} width={230} /></td>
                  <td><NumInput kind="pct" value={s.timeShare} onChange={(v) => update((d) => { d.useCase.steps[i].timeShare = v; })} min={0} max={1} width={70} /> %</td>
                  <td><NumInput kind="pct" value={s.potential} onChange={(v) => update((d) => { d.useCase.steps[i].potential = v; })} min={0} max={1} width={70} /> %</td>
                  <td className="c"><Check checked={s.inScope} onChange={(v) => update((d) => { d.useCase.steps[i].inScope = v; })} /></td>
                  <td><Select value={s.complexity} options={['Simple', 'Standard', 'Complex'] as Complexity[]} onChange={(v) => update((d) => { d.useCase.steps[i].complexity = v; })} /></td>
                  <td className="num">{pct(s.inScope ? s.timeShare * s.potential : 0)}</td>
                  <td><TextInput value={s.description} onChange={(v) => update((d) => { d.useCase.steps[i].description = v; })} width={260} /></td>
                  <td><button className="icon" title="Delete" onClick={() => update((d) => { d.useCase.steps.splice(i, 1); })}>×</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="strong"><td>Total</td><td className="num">{pct(sumShares)}</td><td /><td /><td /><td className="num">{pct(result.automationRate)}</td><td colSpan={2}>= automation rate of the use case</td></tr>
            </tfoot>
          </table>
        </div>
        {Math.abs(sumShares - 1) > 1e-6 && <Note tone="warn">Time shares add up to {pct(sumShares)}; they should add up to 100 %.</Note>}
      </Card>

      <div className="grid grid-2">
        <Card title="Human in the loop" sub="Reviews of automated cases. They stay as residual work after automation.">
          <div className="form-grid">
            <NumField label="Review rate of automated cases" kind="pct" value={uc.reviewRate} onChange={(v) => update((d) => { d.useCase.reviewRate = v; })} tag="A" help="e.g. approval above amount threshold or deviation" />
            <NumField label="Review time per reviewed case" value={uc.reviewMinutes} onChange={(v) => update((d) => { d.useCase.reviewMinutes = v; })} unit="min" tag="A" />
            <NumField label="HITL share that stays local when a unit moves to the GBS" kind="pct" value={inputs.method.hitlLocalShare} onChange={(v) => update((d) => { d.method.hitlLocalShare = v; })} tag="new" help="EY (25.11): even with a GBS agent, part of the review stays with people in the country" />
          </div>
        </Card>

        <Card title="Implementation effort" sub="Person days (PT). Day rates: local per unit, central in Assumptions.">
          <div className="form-grid">
            <NumField label="Agent build (first variant)" value={uc.buildPt} onChange={(v) => update((d) => { d.useCase.buildPt = v; })} unit="PT" tag="A" />
            <NumField label="Additional process variant" kind="pct" value={uc.extraVariantShare} onChange={(v) => update((d) => { d.useCase.extraVariantShare = v; })} unit="% of build" tag="EY" />
            <NumField label="Evaluation per local agent and variant" value={uc.evalLocalPt} onChange={(v) => update((d) => { d.useCase.evalLocalPt = v; })} unit="PT" tag="A" />
            <NumField label="Evaluation central agent" value={uc.evalCentralPt} onChange={(v) => update((d) => { d.useCase.evalCentralPt = v; })} unit="PT" tag="A" />
            <NumField label="Evaluation localisation per served unit" value={uc.evalLocalisationPt} onChange={(v) => update((d) => { d.useCase.evalLocalisationPt = v; })} unit="PT" tag="A" />
            <NumField label="Change and enablement per unit" value={uc.changePt} onChange={(v) => update((d) => { d.useCase.changePt = v; })} unit="PT" tag="A" />
            <NumField label="Process standardisation per variant moved to GBS" value={uc.standardisationPt} onChange={(v) => update((d) => { d.useCase.standardisationPt = v; })} unit="PT" tag="EY" />
            <NumField label="Connectors in GBS target landscape" value={uc.connectorsGbs} onChange={(v) => update((d) => { d.useCase.connectorsGbs = v; })} unit="#" tag="A" />
            <NumField label="CoE enablement for this use case" value={uc.coeEnablementPt} onChange={(v) => update((d) => { d.useCase.coeEnablementPt = v; })} unit="PT" tag="A" />
          </div>
        </Card>
      </div>

      <Card title="Centralisability gate" sub={`Weighted score ${num(result.centralisabilityScore, 2)} vs. gate ${inputs.decision.gateThreshold}: ${result.decision.gatePassed ? 'the process may be centralised' : 'all local units stay local in every scenario'}.`}>
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead><tr><th>Criterion</th><th className="num">Weight</th><th className="num">Score 1 to 5</th><th className="num">Weighted</th><th>Guiding question (5 = well suited for central execution)</th></tr></thead>
            <tbody>
              {uc.criteria.map((c, i) => (
                <tr key={i}>
                  <td className="strong">{c.name}</td>
                  <td><NumInput kind="pct" value={c.weight} onChange={(v) => update((d) => { d.useCase.criteria[i].weight = v; })} min={0} max={1} width={64} /> %</td>
                  <td><NumInput value={c.score} onChange={(v) => update((d) => { d.useCase.criteria[i].score = v; })} min={0} max={5} width={56} /></td>
                  <td className="num">{num(c.weight * c.score, 2)}</td>
                  <td className="small">{c.question}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="strong"><td>Score</td><td className="num">{pct(sumWeights, 0)}</td><td /><td className="num">{num(result.centralisabilityScore, 2)}</td><td /></tr></tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
