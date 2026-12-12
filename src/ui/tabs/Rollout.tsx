import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { clone } from '../../engine/analysis';
import { runModel } from '../../engine/model';
import { SCENARIOS } from '../../engine/types';
import { Card, Kpi, Note, ScenarioName } from '../components/common';
import { NumField, Toggle } from '../components/fields';
import { COLORS, eur, pct } from '../format';
import type { TabProps } from '../types';

export function Rollout({inputs,result,update}: TabProps) {
  const hc=inputs.method.hypercare;
  const off=useMemo(()=>{const x=clone(inputs);x.method.hypercare.enabled=false;return runModel(x);},[inputs]);
  const profile=Array.from({length:Math.min(181,hc.months+1)},(_,i)=>({month:i+1,review:100*(inputs.useCase.reviewRate+(hc.enabled?Math.max(0,hc.initialReviewRate-inputs.useCase.reviewRate)*Math.max(0,1-i/hc.months):0)),target:inputs.useCase.reviewRate*100}));
  return <div className="stack">
    <div className="section-intro"><span className="section-index">04 / DEPLOYMENT</span><h2>Budget for the learning curve.</h2><p>More human review at go-live. A gradual return to steady state. Explicit support effort for every roll-out.</p></div>
    <div className="grid grid-2">
      <Card title="Hypercare assumptions" sub="Midterm feedback · review intensity is a planning proxy, not a measured error rate.">
        <Toggle label="Include hypercare costs" checked={hc.enabled} onChange={v=>update(d=>{d.method.hypercare.enabled=v;})} />
        <div className="form-grid" style={{marginTop:20}}>
          <NumField label="Review rate at go-live" kind="pct" min={inputs.useCase.reviewRate} max={1} value={hc.initialReviewRate} onChange={v=>update(d=>{d.method.hypercare.initialReviewRate=v;})} tag="A" />
          <NumField label="Steady-state review rate" kind="pct" min={0} max={1} value={inputs.useCase.reviewRate} onChange={v=>update(d=>{d.useCase.reviewRate=v;})} tag="A" />
          <NumField label="Hypercare duration" kind="int" min={1} max={180} unit="months" value={hc.months} onChange={v=>update(d=>{d.method.hypercare.months=v;})} />
          <NumField label="Support per local agent" min={0} unit="person days" value={hc.supportPtLocal} onChange={v=>update(d=>{d.method.hypercare.supportPtLocal=v;})} />
          <NumField label="Central support" min={0} unit="person days" value={hc.supportPtCentral} onChange={v=>update(d=>{d.method.hypercare.supportPtCentral=v;})} />
          <NumField label="Support per GBS-served unit" min={0} unit="person days" value={hc.supportPtPerServedUnit} onChange={v=>update(d=>{d.method.hypercare.supportPtPerServedUnit=v;})} />
        </div>
      </Card>
      <Card title="From go-live to steady state" sub="Share of automated cases sent for human review. Excess review decays linearly; costs also reflect the automation ramp.">
        <div className="grid grid-3 rollout-metrics"><Kpi label="At go-live" value={pct(hc.enabled?Math.max(hc.initialReviewRate,inputs.useCase.reviewRate):inputs.useCase.reviewRate,0)} /><Kpi label="Steady state" value={pct(inputs.useCase.reviewRate,0)} /><Kpi label="Local share of GBS review" value={pct(inputs.method.hitlLocalShare,0)} /></div>
        <ResponsiveContainer width="100%" height={230}><AreaChart data={profile} margin={{top:20,right:12,left:0,bottom:0}}><CartesianGrid vertical={false} stroke={COLORS.grid}/><XAxis dataKey="month" tick={{fontSize:11}} label={{value:'Months after go-live',position:'insideBottom',offset:-2}} height={40}/><YAxis domain={[0,100]} tickFormatter={v=>`${v}%`} width={42} tick={{fontSize:11}}/><Tooltip formatter={v=>[`${Number(v).toFixed(1)}%`,'Human review']} labelFormatter={v=>`Month ${v}`}/><Area type="linear" dataKey="review" stroke="#9e8800" fill="#ffe600" fillOpacity={0.28} strokeWidth={2} isAnimationActive={false}/></AreaChart></ResponsiveContainer>
      </Card>
    </div>
    <Card title="What hypercare adds to the case" sub="Full discounted comparison against the same case with hypercare disabled. Hybrid may change its unit assignment when the cost changes.">
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Operating model</th><th className="num">Roll-out cost over horizon</th><th className="num">NPV without hypercare</th><th className="num">NPV with current settings</th><th className="num">NPV change</th></tr></thead><tbody>{SCENARIOS.map(k=><tr key={k}><td><ScenarioName k={k}/></td><td className="num">€{eur(result.scenarios[k].lines.otHypercare.reduce((a,b)=>a+b,0))}</td><td className="num">€{eur(off.scenarios[k].kpis.npv)}</td><td className="num">€{eur(result.scenarios[k].kpis.npv)}</td><td className="num">€{eur((result.scenarios[k].kpis.npv??0)-(off.scenarios[k].kpis.npv??0))}</td></tr>)}</tbody></table></div>
    </Card>
    <div className="grid grid-3">{[
      ['01','Evaluate','Test representative invoices, languages and exceptions. Record accuracy, tool-call success, latency and cost per successful case.'],
      ['02','Launch with oversight','Assign local reviewers, escalation owners and central support. Agree an acceptable error rate with EY and the process owner.'],
      ['03','Scale with evidence','Reduce review only after quality stabilises. Re-evaluate the model after prompt, provider or process changes.'],
    ].map(([n,title,body])=><Card key={n}><span className="section-index">{n} / ROLL-OUT GATE</span><h3 style={{margin:'10px 0'}}>{title}</h3><p className="muted">{body}</p></Card>)}</div>
    <Note>Initial review rate, duration and support effort are editable team assumptions. Confirm them with EY. Steady-state human review is already included in staffing; hypercare adds only the excess review and support effort, avoiding double counting.</Note>
  </div>;
}
