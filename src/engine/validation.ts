import type { Inputs } from './types';

/** Domain constraints shared by imports and edits. Invalid inputs never reach the engine. */
export function inputErrors(x: Inputs): string[] {
  const errors: string[] = [];
  const range = (name: string, value: number, min: number, max = 1e12, integer = false) => {
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value)))
      errors.push(`${name}: enter ${integer ? 'a whole number' : 'a number'} between ${min} and ${max}.`);
  };
  const walk = (v: unknown, path = '') => {
    if (typeof v === 'number') range(path, v, -1e12);
    else if (Array.isArray(v)) v.forEach((a, i) => walk(a, `${path}[${i + 1}]`));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, a]) => walk(a, path ? `${path}.${k}` : k));
  };
  walk(x);
  range('Horizon', x.general.horizon, 1, 15, true);
  range('Start year', x.general.startYear, 1900, 2200, true);
  range('FX (USD per EUR)', x.general.fx, 0.0001, 10000);
  range('WACC', x.general.wacc, 0, 1);
  for (const k of ['wageGrowth', 'itGrowth', 'volumeGrowth'] as const) range(k, x.general[k], -0.99, 5);
  range('Token price decline', x.general.tokenPriceDecline, 0, 1);
  range('Capitalised share', x.general.capitalisedShare, 0, 1);
  range('Depreciation years', x.general.depreciationYears, 1, 50, true);
  range('Productive hours', x.labour.productiveHours, 1, 8760);
  range('FTE step size', x.labour.step, 0.01, 100);
  range('GBS staffing factor', x.labour.gbsFactor, 0.01, 10);
  for (const [k, v] of Object.entries(x.labour)) if (typeof v === 'number') range(`Labour ${k}`, v, 0);
  for (const key of ['realisationRate', 'buffer'] as const) range(key, x.labour[key], 0, 1);
  for (const [k, v] of Object.entries(x.control.timing)) range(`Timing ${k}`, v, 1, 180, true);
  for (const side of ['d', 'c'] as const) {
    const t = x.control.timing;
    if (t[`${side}GoLive`] <= t[`${side}Build`]) errors.push(`${side === 'd' ? 'Decentral' : 'Central'} go-live must be after the build duration (build starts in month 1 or later).`);
  }
  for (const [k, v] of Object.entries(x.useCase.token)) range(`Token ${k}`, v, 0, k === 'steps' ? 100 : 1e7, k === 'steps');
  range('Agent steps', x.useCase.token.steps, 1, 100, true);
  range('Review share', x.useCase.reviewRate, 0, 1);
  range('Review minutes', x.useCase.reviewMinutes, 0, 10000);
  range('Runs per transaction', x.useCase.runsPerTransaction, 0, 1000);
  for (const [k,v] of Object.entries(x.useCase)) if (typeof v === 'number') range(`Use case ${k}`,v,0);
  range('Extra variant share', x.useCase.extraVariantShare, 0, 1);
  for (const s of x.useCase.steps) { range(`${s.name} time share`, s.timeShare, 0, 1); range(`${s.name} automation`, s.potential, 0, 1); }
  for (const c of x.useCase.criteria) { range(`${c.name} weight`, c.weight, 0); range(`${c.name} score`, c.score, 0, 5); }
  for (const req of [x.useCase.requirements, x.useCase.requirementsSimple]) Object.values(req).forEach(v => range('Capability requirement', v, 1, 5));
  for (const [k, v] of Object.entries(x.tokenLevers)) range(k, v, 0, 1);
  for (const group of [x.itRates, x.platform, x.integration, x.runTeam, x.modelSwitch])
    for (const [k, v] of Object.entries(group)) range(k, v, 0);
  for (const v of [x.platform.allocShareCentral, x.platform.allocShareLocal, x.integration.pilotDiscount]) range('Allocation / discount share', v, 0, 1);
  for (const [k,v] of Object.entries(x.control.mult)) range(`${k} multiplier`, v, 0, 100);
  range('Local automation uplift', x.control.upliftDecentral, -1, 1);
  range('Central automation uplift', x.control.upliftCentral, -1, 1);
  range('Switch year', x.control.switchYear, 0, 15, true);
  range('Retained local review share', x.method.hitlLocalShare, 0, 1);
  range('Routing share', x.method.routing.smallShare, 0, 1);
  range('Initial review rate', x.method.hypercare.initialReviewRate, 0, 1);
  range('Hypercare months', x.method.hypercare.months, 1, 180, true);
  for (const k of ['supportPtLocal', 'supportPtCentral', 'supportPtPerServedUnit'] as const) range(k, x.method.hypercare[k], 0);
  range('Platform use cases', x.method.allocation.useCases, 1, 10000, true);
  range('Platform transactions', x.method.allocation.platformTransactions, 0);
  range('Quantitative weight', x.qualitative.weightQuant, 0, 1);
  range('Centralisability gate', x.decision.gateThreshold, 1, 5);
  range('Minimum scenario advantage', x.decision.minAdvantage, 0);
  range('Minimum unit advantage', x.control.hybridMinAdvantage, 0);
  for (const c of x.custom) {
    range(`${c.description} amount`, c.amount, 0);
    range(`${c.description} start year`, c.startYear, 1, 15, true);
    range(`${c.description} end year`, c.endYear, 0, 15, true);
    if (c.endYear > 0 && c.endYear < c.startYear) errors.push(`${c.description}: end year must be at or after start year (0 means open-ended).`);
  }
  for (const c of x.qualitative.criteria) { range(`${c.name} weight`, c.weight, 0); Object.values(c.scores).forEach(v => range(`${c.name} score`, v, 1, 5)); }
  const unique = (values: string[], label: string) => {
    if (values.some(v => !v.trim()) || new Set(values).size !== values.length) errors.push(`${label} must be non-empty and unique.`);
  };
  unique(x.units.map(u => u.id), 'Unit IDs');
  unique(x.locations.map(l => l.name), 'Location names');
  unique(x.llms.map(m => m.name), 'Model names');
  for (const u of x.units) {
    for (const k of ['fte','transactions','systems','dayRateLocal'] as const) range(`${u.name} ${k}`,u[k],0);
    range(`${u.name} variants`,u.variants,1,1000,true);
    if (u.inScope && !x.locations.some(l=>l.name===u.laborLocation)) errors.push(`${u.name}: select an existing labour location.`);
  }
  for (const l of x.locations) { range(`${l.name} salary`, l.salary, 0); range(`${l.name} overhead`, l.overhead, 0, 5); }
  if (!x.locations.some(l=>l.name===x.control.gbsHub)) errors.push('Select an existing GBS hub location.');
  const modelNames = [x.control.baseModel, ...(x.control.switchYear > 0 ? [x.control.switchModel] : []), ...(x.method.routing.enabled ? [x.method.routing.smallModel] : [])];
  for (const n of modelNames) if (!x.llms.some(m=>m.name===n)) errors.push(`Selected model "${n}" is missing. Choose another model before removing it.`);
  for (const m of x.llms) {
    for (const k of ['inputUsd','cachedUsd','outputUsd'] as const) range(`${m.name} ${k}`, m[k], 0);
    range(`${m.name} tokenizer`,m.tokenizer,0.01,100);
    Object.values(m.caps).forEach(v=>range(`${m.name} capability`,v,1,5));
  }
  return [...new Set(errors)];
}
