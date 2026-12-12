import { describe, expect, it } from 'vitest';
import { defaultInputs, excelParityInputs } from '../src/engine/defaults';
import { buildContext, computeScenario, runModel } from '../src/engine/model';
import { llmComparison, qualitativeScores, relocationSplit } from '../src/engine/analysis';
import { inputErrors } from '../src/engine/validation';
import { decodeShare, parseCase } from '../src/ui/state';
import { SCENARIOS, type Inputs } from '../src/engine/types';

describe('case integrity', () => {
  it('accepts both supported presets without changing their values', () => {
    for (const x of [defaultInputs(),excelParityInputs()]) {
      expect(inputErrors(x)).toEqual([]);
      expect(parseCase(JSON.parse(JSON.stringify(x)))).toEqual(x);
    }
  });
  it.each([null,[],{},42,'text'])('rejects non-case payload %j', payload => expect(()=>parseCase(payload)).toThrow());
  it.each([
    (x:Inputs)=>{x.general.fx=0;},
    (x:Inputs)=>{x.labour.productiveHours=0;},
    (x:Inputs)=>{x.labour.step=0;},
    (x:Inputs)=>{x.general.horizon=1000000;},
    (x:Inputs)=>{x.general.horizon=2.5;},
    (x:Inputs)=>{x.useCase.token.steps=10000000;},
    (x:Inputs)=>{x.useCase.buildPt=-10;},
    (x:Inputs)=>{x.llms[0].inputUsd=-5;},
    (x:Inputs)=>{x.method.routing.smallShare=2;},
    (x:Inputs)=>{x.control.timing.cGoLive=1;},
    (x:Inputs)=>{x.units[0].laborLocation='unknown';},
    (x:Inputs)=>{x.units[1].id=x.units[0].id;},
    (x:Inputs)=>{x.llms[1].name=x.llms[0].name;},
    (x:Inputs)=>{x.llms=[];},
    (x:Inputs)=>{x.decision.gateThreshold=7;},
    (x:Inputs)=>{x.decision.minAdvantage=-1;},
    (x:Inputs)=>{x.custom[0].startYear=0;},
    (x:Inputs)=>{x.custom[0].startYear=5;x.custom[0].endYear=4;},
  ])('rejects invalid domain inputs %#', change => {
    const x=defaultInputs();change(x);expect(()=>parseCase(x)).toThrow();
  });
  it('rejects malformed rows and enum values',()=>{
    const x=JSON.parse(JSON.stringify(defaultInputs()));
    x.units[0]=null;expect(()=>parseCase(x)).toThrow();
    x.units=[];x.general.horizon='5';expect(()=>parseCase(x)).toThrow();
    x.general.horizon=5;x.labour.method='arbitrary';expect(()=>parseCase(x)).toThrow();
  });
  it('requires review of older catalog rows with missing capability assessments',()=>{
    const x=JSON.parse(JSON.stringify(defaultInputs()));delete x.llms[0].caps;
    expect(parseCase(x).llms[0].caps).toEqual({reasoning:1,toolUse:1,documents:1,multilingual:1});
    expect(parseCase(x).llms[0].approved).toBe(false);
  });
  it('does not mutate the source while importing',()=>{
    const source=defaultInputs();const parsed=parseCase(source);parsed.units[0].fte=0;
    expect(source.units[0].fte).toBe(6);
  });
  it('returns null for malformed shared links',()=>{
    expect(decodeShare('#s=broken')).toBeNull();
    expect(decodeShare('#anything')).toBeNull();
  });
});

describe('decision consistency',()=>{
  it('does not recommend an empty scope even with decision rules disabled',()=>{
    const x=defaultInputs();x.units.forEach(u=>u.inScope=false);x.decision.rules.forEach(r=>r.active=false);
    expect(runModel(x).decision.recommended).toBe('none');
  });
  it('excludes hybrid consistently in both eligibility and recommendation',()=>{
    const x=excelParityInputs();x.decision.considerHybrid=false;
    expect(runModel(x).decision.eligible.hybrid).toBe(false);
    expect(runModel(x).decision.recommended).toBe('none');
  });
  it('never treats an unknown model as zero-cost inference',()=>{
    const x=defaultInputs();x.control.baseModel='unknown';
    expect(()=>runModel(x)).toThrow('LLM');
  });
  it('ignores a missing switch model when no switch is scheduled',()=>{
    const x=defaultInputs();x.control.switchYear=0;x.control.switchModel='unknown';
    expect(runModel(x).tokens.costPerRunSwitch).toBe(runModel(x).tokens.costPerRunBase);
  });
  it('warns for approval and capability failures of every active model',()=>{
    const x=defaultInputs();x.llms[0].approved=false;x.llms[0].caps.toolUse=1;
    const warnings=runModel(x).warnings.join(' ');
    expect(warnings).toContain('not approved');expect(warnings).toContain('Tool use');
  });
  it('blocks unapproved or unsuitable models even with all financial rules disabled',()=>{
    for (const reason of ['approval','capability']) {
      const x=defaultInputs();x.decision.rules=[];
      const model=x.llms.find(m=>m.name===x.control.baseModel)!;
      if(reason==='approval') model.approved=false; else model.caps.toolUse=1;
      const r=runModel(x);
      expect(r.decision.recommended).toBe('none');
      for(const k of SCENARIOS) expect(r.decision.blockers[k].join(' ')).toContain(reason==='approval'?'not approved':'Tool use');
    }
  });
  it('checks routed and switched models only when they are used within the horizon',()=>{
    const x=defaultInputs();x.decision.rules=[];
    x.llms.find(m=>m.name===x.control.switchModel)!.approved=false;
    x.control.switchYear=x.general.horizon+1;
    expect(runModel(x).decision.recommended).not.toBe('none');
    x.control.switchYear=2;
    expect(runModel(x).decision.recommended).toBe('none');
    x.control.switchYear=0;x.method.routing.enabled=true;x.method.routing.smallShare=0;
    x.llms.find(m=>m.name===x.method.routing.smallModel)!.approved=false;
    expect(runModel(x).decision.recommended).not.toBe('none');
    x.method.routing.smallShare=0.5;
    expect(runModel(x).decision.recommended).toBe('none');
  });
  it('blocks a positive case when review staffing exceeds the costed workforce',()=>{
    const x=defaultInputs();x.decision.rules=[];
    x.useCase.reviewRate=1;x.useCase.reviewMinutes=100;x.method.hitlLocalShare=1;
    const r=runModel(x);
    expect(r.scenarios.central.staffingGap).toBeGreaterThan(0);
    expect(r.decision.eligible.central).toBe(false);
    expect(r.decision.blockers.central.join(' ')).toContain('additional FTE');
  });
  it('applies minimum team constraints only in headcount-step mode',()=>{
    const x=defaultInputs();x.decision.rules=[];
    x.labour.minTeamLocal=100;x.labour.minTeamGbs=100;
    expect(runModel(x).decision.recommended).toBe('none');
    x.labour.method='Proportional';
    expect(runModel(x).scenarios.central.staffingGap).toBe(0);
    expect(runModel(x).decision.recommended).not.toBe('none');
  });
  it('does not select a large model for the small-model slot',()=>{
    const x=defaultInputs();x.llms.forEach(m=>{if(m.modelClass==='Small')m.approved=false;});
    expect(llmComparison(x).recommendedSmall).toBeNull();
  });
  it('keeps relocated FTE non-negative under excessive review requirements',()=>{
    const x=defaultInputs();x.useCase.reviewRate=1;x.useCase.reviewMinutes=100;x.method.hitlLocalShare=1;
    for(const u of runModel(x).units) expect(u.relocatedFte).toBeGreaterThanOrEqual(0);
  });
  it('reports absent qualitative assessment neutrally, without a zero score',()=>{
    const x=defaultInputs();x.qualitative.criteria.forEach(c=>c.weight=0);
    const r=runModel(x);expect(qualitativeScores(x,r).qual.central).toBe(3);
    expect(r.warnings.join(' ')).toContain('All qualitative weights');
  });
  it.each([false,true])('reconciles relocation at fixed assignment (relocation=%s)',relocation=>{
    const x=defaultInputs();x.control.relocation=relocation;
    const current=runModel(x);
    const noRelocation=structuredClone(x);noRelocation.control.relocation=false;
    const full=structuredClone(x);full.control.relocation=true;
    for(const row of relocationSplit(x)) {
      const assignment=current.units.map(u=>u.assignment[row.key]);
      expect(row.pureAgent).toBeCloseTo(computeScenario(buildContext(noRelocation),row.key,assignment).kpis.npv!,6);
      expect(row.withRelocation).toBeCloseTo(computeScenario(buildContext(full),row.key,assignment).kpis.npv!,6);
      expect(row.pureAgent+row.relocationEffect).toBeCloseTo(row.withRelocation,6);
      expect(relocation?row.withRelocation:row.pureAgent).toBeCloseTo(current.scenarios[row.key].kpis.npv!,6);
    }
  });
  it('charges only excess review and support in hypercare, and only after go-live',()=>{
    const x=defaultInputs();x.method.hypercare.initialReviewRate=x.useCase.reviewRate;
    x.method.hypercare.supportPtLocal=0;x.method.hypercare.supportPtCentral=0;x.method.hypercare.supportPtPerServedUnit=0;
    const r=runModel(x);
    for(const k of SCENARIOS) expect(r.scenarios[k].lines.otHypercare.every(v=>v===0)).toBe(true);
    x.method.hypercare.initialReviewRate=0.9;x.control.timing.cGoLive=14;
    const later=runModel(x).scenarios.central;
    expect(later.lines.otHypercare[0]).toBe(0);expect(later.lines.otHypercare[1]).toBeGreaterThan(0);
  });
});
