import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Capabilities, ModelClass } from '../../engine/types';
import { CAPABILITY_KEYS, CAPABILITY_LABEL, SCENARIOS } from '../../engine/types';
import { llmComparison, suggestedRoutingShare, tokenBreakdown } from '../../engine/analysis';
import { COLORS, eur, eurC, num, pct } from '../format';
import { Card, Note, Pill, ScenarioName } from '../components/common';
import { Check, NumField, NumInput, Select, SelectField, Tag, TextInput, Toggle } from '../components/fields';
import type { TabProps } from '../types';

const CLASS_COLOR: Record<ModelClass, string> = { Top: '#2E2E38', Workhorse: '#188CE5', Small: '#27ACAA' };

export function Llm({ inputs, result, update }: TabProps) {
  const [showCatalog,setShowCatalog]=useState(false);
  const t = inputs.useCase.token;
  const tb = tokenBreakdown(inputs);
  const cmp = useMemo(() => llmComparison(inputs), [inputs]);
  const names = inputs.llms.map((m) => m.name);
  const suggestion = suggestedRoutingShare(inputs);
  const r = inputs.method.routing;

  const stepData = tb.steps.map((s) => ({ step: `S${s.step}`, 'Fixed context': s.fixed, 'Task context': s.task, History: s.history, Output: s.output }));
  const costData = cmp.rows.map((row) => ({ name: row.model.name, cost: row.annualTokenCost, cls: row.model.modelClass, approved: row.model.approved }));

  const setReq = (which: 'requirements' | 'requirementsSimple', k: keyof Capabilities, v: number) => update((d) => { d.useCase[which][k] = v; });

  return (
    <div className="stack">
      <section className="selection-hero">
        <div><span className="section-index">MODEL SELECTION ASSISTANT</span><h2>Capability first.<br/>Cost second.</h2><p>Screen the catalog against your process requirements, then compare the least expensive suitable options.</p><Pill tone="warn">Assumption-based screening · not a benchmark</Pill></div>
        <div className="selection-options">
          <div><span className="eyebrow">Primary agent candidate</span><h3>{cmp.recommended ?? 'No suitable approved model'}</h3><p>Meets every whole-agent requirement in your scoring table.</p><button className="btn" disabled={!cmp.recommended||cmp.recommended===inputs.control.baseModel} onClick={()=>update(d=>{d.control.baseModel=cmp.recommended!;})}>{cmp.recommended===inputs.control.baseModel?'Currently selected':'Apply primary model'}</button></div>
          <div><span className="eyebrow">Simple-task candidate</span><h3>{cmp.recommendedSmall ?? 'No suitable small model'}</h3><p>Small-class model for lower-complexity tasks. Confirm quality on your own test set.</p><button className="btn ghost" disabled={!cmp.recommendedSmall||suggestion===0} onClick={()=>update(d=>{d.method.routing.smallModel=cmp.recommendedSmall!;d.method.routing.smallShare=suggestion;d.method.routing.enabled=true;})}>Apply suggested routing</button></div>
        </div>
      </section>
      <Card title="A routing plan for your process" sub="Simple steps can use the routing model; standard and complex steps stay with the primary model. This is a deterministic planning assistant, not a live orchestration service.">
        <div className="routing-plan">{inputs.useCase.steps.filter(s=>s.inScope).map((s,i)=><div className="routing-step" key={i}><span className="step-no">{String(i+1).padStart(2,'0')}</span><strong>{s.name}</strong><Pill tone={s.complexity==='Simple'?'pass':'neutral'}>{s.complexity}</Pill><span className="small muted">{r.enabled&&s.complexity==='Simple'?r.smallModel:inputs.control.baseModel}</span></div>)}</div>
        <p className="small muted">Routing costs use a blended token share, not actual per-step token measurements. The {pct(suggestion,0)} suggestion is based on automated process time; calibrate it with execution traces before relying on the savings.</p>
      </Card>
      <div className="grid grid-2">
        <Card title="Token calculator" sub="Tokens per agent run with context accumulation: every step re-reads the growing history (Steininger et al. 2026; Bai et al. 2026).">
          <div className="form-grid">
            <NumField label="Agent steps per run" value={t.steps} onChange={(v) => update((d) => { d.useCase.token.steps = Math.max(1, Math.round(v)); })} kind="int" unit="steps" tag="A" />
            <NumField label="Fixed context per step" value={t.fixed} onChange={(v) => update((d) => { d.useCase.token.fixed = v; })} unit="tokens" tag="L" help="System prompt and tool definitions" />
            <NumField label="Task context in first step" value={t.task} onChange={(v) => update((d) => { d.useCase.token.task = v; })} unit="tokens" tag="A" help="Invoice document and master data" />
            <NumField label="History growth per step" value={t.growth} onChange={(v) => update((d) => { d.useCase.token.growth = v; })} unit="tokens" tag="L" />
            <NumField label="Output per step (incl. reasoning)" value={t.output} onChange={(v) => update((d) => { d.useCase.token.output = v; })} unit="tokens" tag="A" />
            <NumField label="Retry rate" value={t.retry} onChange={(v) => update((d) => { d.useCase.token.retry = v; })} kind="pct" tag="A" />
          </div>
          <div className="formula">input = S × (I<sub>fix</sub> + I<sub>0</sub>) + Δ × S(S−1)/2 = <strong>{num(tb.input, 0)}</strong> · output = S × O = <strong>{num(tb.output, 0)}</strong> · incl. retries <strong>{num(tb.total, 0)}</strong> tokens per run</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={stepData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="step" tick={{ fill: COLORS.muted, fontSize: 12 }} tickLine={false} />
              <YAxis tick={{ fill: COLORS.muted, fontSize: 12 }} width={48} tickLine={false} axisLine={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Fixed context" stackId="a" fill="#C4C4CD" isAnimationActive={false} />
              <Bar dataKey="Task context" stackId="a" fill="#747480" isAnimationActive={false} />
              <Bar dataKey="History" stackId="a" fill="#2E2E38" isAnimationActive={false} />
              <Bar dataKey="Output" stackId="a" fill="#FFE600" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Model choice and token levers">
          <div className="form-col">
            <SelectField label="LLM (base)" value={inputs.control.baseModel} options={names} onChange={(v) => update((d) => { d.control.baseModel = v; })} />
            <NumField label="Model switch in year (0 = none)" value={inputs.control.switchYear} onChange={(v) => update((d) => { d.control.switchYear = Math.max(0, Math.round(v)); })} kind="int" unit="model year" tag="EY" help="Covers the cost of switching the LLM provider" />
            <SelectField label="LLM after switch" value={inputs.control.switchModel} options={names} onChange={(v) => update((d) => { d.control.switchModel = v; })} />
            <p className="small">Cost per run: base <strong>{num(result.tokens.costPerRunBase, 4)} EUR</strong>, after switch <strong>{num(result.tokens.costPerRunSwitch, 4)} EUR</strong> (today's prices{r.enabled ? ', incl. routing' : ''}).</p>
            <div className="sub-head">Model routing <Tag t="new" /></div>
            <Toggle label="Route simple steps to a small model" checked={r.enabled} onChange={(v) => update((d) => { d.method.routing.enabled = v; })} help="Midterm feedback: low profile tasks can run on smaller models (Triage heuristic)" />
            <SelectField label="Small model" value={r.smallModel} options={names} onChange={(v) => update((d) => { d.method.routing.smallModel = v; })} />
            <NumField label="Assumed token share on the small model" value={r.smallShare} onChange={(v) => update((d) => { d.method.routing.smallShare = v; })} kind="pct" min={0} max={1} tag="A" />
            <p className="small muted">Suggestion from the process steps marked "Simple": {pct(suggestion, 0)} of the automated work. <button className="link" onClick={() => update((d) => { d.method.routing.smallShare = Math.round(suggestion * 100) / 100; d.method.routing.enabled = true; })}>Apply</button></p>
            <div className="sub-head">Token levers (optional sensitivities, off in the base case) <Tag t="EY" /></div>
            <Toggle label="Prompt caching" checked={inputs.control.caching} onChange={(v) => update((d) => { d.control.caching = v; })} />
            {inputs.control.caching && <NumField label="Cache share of history" value={inputs.tokenLevers.cacheShare} onChange={(v) => update((d) => { d.tokenLevers.cacheShare = v; })} kind="pct" />}
            <Toggle label="Additional token optimisation" checked={inputs.control.optimisation} onChange={(v) => update((d) => { d.control.optimisation = v; })} help="Exclude savings already counted through model routing or prompt caching." />
            {inputs.control.optimisation && <div className="form-grid">
              <NumField label="Central" value={inputs.tokenLevers.optimCentral} onChange={(v) => update((d) => { d.tokenLevers.optimCentral = v; })} kind="pct" />
              <NumField label="Local" value={inputs.tokenLevers.optimLocal} onChange={(v) => update((d) => { d.tokenLevers.optimLocal = v; })} kind="pct" />
            </div>}
            <Toggle label="Volume discounts" checked={inputs.control.discounts} onChange={(v) => update((d) => { d.control.discounts = v; })} />
            {inputs.control.discounts && <div className="form-grid">
              <NumField label="Central" value={inputs.tokenLevers.discountCentral} onChange={(v) => update((d) => { d.tokenLevers.discountCentral = v; })} kind="pct" />
              <NumField label="Local" value={inputs.tokenLevers.discountLocal} onChange={(v) => update((d) => { d.tokenLevers.discountLocal = v; })} kind="pct" />
            </div>}
            <Toggle label="Data residency surcharge" checked={inputs.control.residency} onChange={(v) => update((d) => { d.control.residency = v; })} />
            {inputs.control.residency && <NumField label="Surcharge" value={inputs.tokenLevers.residencySurcharge} onChange={(v) => update((d) => { d.tokenLevers.residencySurcharge = v; })} kind="pct" />}
          </div>
        </Card>
      </div>

      <Card
        title={<>LLM comparison and selection <Tag t="new" /></>}
        sub="Every model priced on the same token profile. NPV columns: the whole case re-calculated with this model as the only model (no switch, no routing). Capability fit compares the model's capability scores with the use case requirements below."
      >
        <div className="rec-row">
          <div><span className="eyebrow">Cheapest model that meets all requirements and is approved</span><div className="strong big">{cmp.recommended ?? 'none'}</div></div>
          <div><span className="eyebrow">Cheapest model for simple steps (routing)</span><div className="strong big">{cmp.recommendedSmall ?? 'none'}</div></div>
          <div className="row">
            {cmp.recommended && cmp.recommended !== inputs.control.baseModel && <button className="btn" onClick={() => update((d) => { d.control.baseModel = cmp.recommended!; })}>Use as base model</button>}
            {cmp.recommendedSmall && <button className="btn ghost" onClick={() => update((d) => { d.method.routing.smallModel = cmp.recommendedSmall!; d.method.routing.enabled = true; })}>Use for routing</button>}
          </div>
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Model</th><th>Class</th><th className="num">Cost per run (EUR)</th><th className="num">per 1,000 tx</th><th className="num">Full-volume tokens p.a. (EUR)</th>
                {SCENARIOS.map((k) => <th key={k} className="num">NPV <ScenarioName k={k} /></th>)}
                <th>Requirements</th><th>Simple steps</th>
              </tr>
            </thead>
            <tbody>
              {cmp.rows.map((row) => (
                <tr key={row.model.name} className={`${row.isBase ? 'hl' : ''} ${row.model.approved ? '' : 'off'}`}>
                  <td className="strong">{row.model.name}{row.isBase && <span className="small muted"> (base)</span>}{!row.model.approved && <span className="small muted"> (not approved)</span>}</td>
                  <td><span className="cls" style={{ background: CLASS_COLOR[row.model.modelClass] }}>{row.model.modelClass}</span></td>
                  <td className="num">{num(row.costPerRun, 4)}</td>
                  <td className="num">{num(row.costPer1000Tx, 2)}</td>
                  <td className="num">{eur(row.annualTokenCost)}</td>
                  {SCENARIOS.map((k) => <td key={k} className="num">{eurC(row.npv[k])}</td>)}
                  <td>{row.fit.meets ? <Pill tone="pass">meets</Pill> : <Pill tone="fail" >gap {row.fit.gap}</Pill>}</td>
                  <td>{row.fitSimple.meets ? <Pill tone="pass">meets</Pill> : <Pill tone="fail">gap {row.fitSimple.gap}</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={costData} margin={{ top: 16, right: 16, left: 8, bottom: 40 }}>
            <CartesianGrid stroke={COLORS.grid} vertical={false} />
            <XAxis dataKey="name" tick={{ fill: COLORS.muted, fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} tickLine={false} />
            <YAxis tick={{ fill: COLORS.muted, fontSize: 12 }} tickFormatter={(v) => eurC(v)} width={56} tickLine={false} axisLine={false} />
            <Tooltip formatter={(v) => [`${eur(v as number)} EUR`, 'Annual tokens at full volume, before timing / levers']} />
            <Bar dataKey="cost" isAnimationActive={false}>
              {costData.map((c) => <Cell key={c.name} fill={CLASS_COLOR[c.cls]} fillOpacity={c.approved ? 1 : 0.35} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="legend">{(['Top', 'Workhorse', 'Small'] as ModelClass[]).map((c) => <span key={c} className="scn"><span className="dot" style={{ background: CLASS_COLOR[c] }} />{c}</span>)}<span className="small muted">faded = not approved (compliance)</span></div>
      </Card>

      <Card title="Use case requirements (1 to 5)" sub="Which capability level does the agent need? Simple steps (capture, matching, routing) need less than exception handling.">
        <table className="tbl compact">
          <thead><tr><th>Capability</th><th className="num">Whole agent</th><th className="num">Simple steps</th></tr></thead>
          <tbody>
            {CAPABILITY_KEYS.map((k) => (
              <tr key={k}>
                <td>{CAPABILITY_LABEL[k]}</td>
                <td className="num"><NumInput value={inputs.useCase.requirements[k]} onChange={(v) => setReq('requirements', k, v)} min={1} max={5} width={56} /></td>
                <td className="num"><NumInput value={inputs.useCase.requirementsSimple[k]} onChange={(v) => setReq('requirementsSimple', k, v)} min={1} max={5} width={56} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <button className="btn ghost catalog-toggle" aria-expanded={showCatalog} onClick={()=>setShowCatalog(!showCatalog)}>{showCatalog?'− Hide':'＋ Edit'} model catalog, prices & capability scores</button>
      {showCatalog && <Card title="Model table" sub="Prices in USD per 1M tokens. Scores are illustrative class-based assumptions, not measured capabilities. Record a source and evaluation date in the comment." actions={<button className="btn" onClick={() => update((d) => { let n=d.llms.length+1;while(d.llms.some(m=>m.name===`Model ${n}`))n++; d.llms.push({ provider: '', name: `Model ${n}`, modelClass: 'Workhorse', inputUsd: 1, cachedUsd: 0.1, outputUsd: 5, tokenizer: 1, context: '', approved: false, caps: { reasoning: 4, toolUse: 4, documents: 4, multilingual: 4 }, comment: '' }); })}>Add model</button>}>
        <div className="tbl-wrap">
          <table className="tbl edit">
            <thead>
              <tr>
                <th>Provider</th><th>Model</th><th>Class</th><th className="num">Input</th><th className="num">Cached</th><th className="num">Output</th><th className="num">Tokenizer</th><th>Context</th><th>Approved</th>
                {CAPABILITY_KEYS.map((k) => <th key={k} className="num" title={CAPABILITY_LABEL[k]}>{CAPABILITY_LABEL[k].split(' ')[0]}</th>)}
                <th>Comment</th><th />
              </tr>
            </thead>
            <tbody>
              {inputs.llms.map((m, i) => (
                <tr key={i}>
                  <td><TextInput value={m.provider} onChange={(v) => update((d) => { d.llms[i].provider = v; })} width={90} /></td>
                  <td><TextInput value={m.name} onChange={(v) => update((d) => {
                    const old = d.llms[i].name;
                    d.llms[i].name = v;
                    if (d.control.baseModel === old) d.control.baseModel = v;
                    if (d.control.switchModel === old) d.control.switchModel = v;
                    if (d.method.routing.smallModel === old) d.method.routing.smallModel = v;
                  })} width={140} /></td>
                  <td><Select value={m.modelClass} options={['Top', 'Workhorse', 'Small'] as ModelClass[]} onChange={(v) => update((d) => { d.llms[i].modelClass = v; })} /></td>
                  <td><NumInput value={m.inputUsd} onChange={(v) => update((d) => { d.llms[i].inputUsd = v; })} width={64} /></td>
                  <td><NumInput value={m.cachedUsd} onChange={(v) => update((d) => { d.llms[i].cachedUsd = v; })} width={64} /></td>
                  <td><NumInput value={m.outputUsd} onChange={(v) => update((d) => { d.llms[i].outputUsd = v; })} width={64} /></td>
                  <td><NumInput value={m.tokenizer} onChange={(v) => update((d) => { d.llms[i].tokenizer = v; })} width={52} /></td>
                  <td><TextInput value={m.context} onChange={(v) => update((d) => { d.llms[i].context = v; })} width={60} /></td>
                  <td className="c"><Check checked={m.approved} onChange={(v) => update((d) => { d.llms[i].approved = v; })} /></td>
                  {CAPABILITY_KEYS.map((k) => <td key={k}><NumInput value={m.caps[k]} onChange={(v) => update((d) => { d.llms[i].caps[k] = v; })} min={1} max={5} width={48} /></td>)}
                  <td><TextInput value={m.comment} onChange={(v) => update((d) => { d.llms[i].comment = v; })} width={200} /></td>
                  <td><button className="icon" title="Delete model (choose another model first if selected)" aria-label={`Delete ${m.name}`} disabled={m.name===inputs.control.baseModel || (inputs.control.switchYear>0&&m.name===inputs.control.switchModel)||(r.enabled&&m.name===r.smallModel)} onClick={() => update((d) => { d.llms.splice(i, 1); })}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note>This catalog preserves the project’s illustrative model names and price assumptions for comparability with Excel. It is not a live or verified provider catalog. Confirm availability, contract pricing, context limits and capability scores before a client decision.</Note>
      </Card>}
    </div>
  );
}
