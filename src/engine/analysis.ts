/**
 * Analyses on top of the engine: LLM comparison, sensitivities, tipping points,
 * Monte Carlo, savings bridge and the qualitative assessment.
 * Every analysis re-runs the full engine on a modified copy of the inputs.
 */
import type { Assignment, Capabilities, Inputs, LlmModel, ModelResult, ScenarioKey, ScenarioResult } from './types';
import { CAPABILITY_KEYS, SCENARIOS } from './types';
import { buildContext, computeScenario, costPerRun, runModel, tokensPerRun } from './model';

export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const npvOf = (r: ModelResult, k: ScenarioKey) => r.scenarios[k].kpis.npv ?? 0;

// ---------------------------------------------------------------------------
// LLM comparison and capability-based selection (midterm feedback)
// ---------------------------------------------------------------------------

export interface CapabilityFit {
  meets: boolean;
  gap: number;
  missing: (keyof Capabilities)[];
}

export function capabilityFit(model: LlmModel, req: Capabilities): CapabilityFit {
  const missing = CAPABILITY_KEYS.filter((k) => model.caps[k] < req[k]);
  return { meets: missing.length === 0, gap: sum(missing.map((k) => req[k] - model.caps[k])), missing };
}

export interface LlmRow {
  model: LlmModel;
  costPerRun: number;
  costPer1000Tx: number;
  annualTokenCost: number;
  npv: Record<ScenarioKey, number>;
  fit: CapabilityFit;
  fitSimple: CapabilityFit;
  isBase: boolean;
}

export function llmComparison(inputs: Inputs): { rows: LlmRow[]; recommended: string | null; recommendedSmall: string | null } {
  const base = runModel(inputs);
  const totalRuns = base.totalRuns;
  const rows: LlmRow[] = inputs.llms.map((m) => {
    const cpr = costPerRun(inputs, m);
    const x = clone(inputs);
    x.control.baseModel = m.name;
    x.control.switchYear = 0;
    x.method.routing.enabled = false;
    const r = runModel(x);
    return {
      model: m,
      costPerRun: cpr,
      costPer1000Tx: cpr * 1000 * inputs.useCase.runsPerTransaction,
      annualTokenCost: cpr * totalRuns,
      npv: { decentral: npvOf(r, 'decentral'), central: npvOf(r, 'central'), hybrid: npvOf(r, 'hybrid') },
      fit: capabilityFit(m, inputs.useCase.requirements),
      fitSimple: capabilityFit(m, inputs.useCase.requirementsSimple),
      isBase: m.name === inputs.control.baseModel,
    };
  });
  const pickCheapest = (ok: (r: LlmRow) => boolean) => {
    const c = rows.filter(ok).sort((a, b) => a.costPerRun - b.costPerRun);
    return c.length ? c[0].model.name : null;
  };
  return {
    rows,
    recommended: pickCheapest((r) => r.model.approved && r.fit.meets),
    recommendedSmall: pickCheapest((r) => r.model.approved && r.model.modelClass === 'Small' && r.fitSimple.meets),
  };
}

/** Share of the automated work in steps marked "Simple": a starting point for the routing share. */
export function suggestedRoutingShare(inputs: Inputs): number {
  const steps = inputs.useCase.steps.filter((s) => s.inScope);
  const total = sum(steps.map((s) => s.timeShare * s.potential));
  if (total === 0) return 0;
  return sum(steps.filter((s) => s.complexity === 'Simple').map((s) => s.timeShare * s.potential)) / total;
}

export function tokenBreakdown(inputs: Inputs) {
  const t = inputs.useCase.token;
  const tok = tokensPerRun(inputs);
  const steps = Array.from({ length: t.steps }, (_, i) => ({
    step: i + 1,
    fixed: t.fixed,
    task: t.task,
    history: t.growth * i,
    output: t.output,
  }));
  return { ...tok, steps };
}

// ---------------------------------------------------------------------------
// Sensitivity drivers
// ---------------------------------------------------------------------------

export interface Driver {
  id: string;
  label: string;
  low: number;
  high: number;
  base: (x: Inputs) => number;
  apply: (x: Inputs, v: number) => void;
  format: 'pct' | 'eur' | 'num' | 'x' | 'months';
  /** true: low/high are multipliers on the base value */
  relative?: boolean;
}

const scaleLocations = (x: Inputs, f: number, hubOnly: boolean) => {
  for (const l of x.locations) {
    const isHub = l.name === x.control.gbsHub;
    if (hubOnly ? isHub : !isHub) l.salary *= f;
  }
};

export const DRIVERS: Driver[] = [
  { id: 'automation', label: 'Automation potential (all steps)', low: 0.8, high: 1.2, relative: true, format: 'x', base: () => 1, apply: (x, v) => x.useCase.steps.forEach((s) => (s.potential = Math.min(1, s.potential * v))) },
  { id: 'gbsWage', label: 'GBS full cost per FTE', low: 0.8, high: 1.2, relative: true, format: 'x', base: () => 1, apply: (x, v) => scaleLocations(x, v, true) },
  { id: 'localWage', label: 'Local full cost per FTE', low: 0.8, high: 1.2, relative: true, format: 'x', base: () => 1, apply: (x, v) => scaleLocations(x, v, false) },
  { id: 'alloc', label: 'Allocation share of central platform', low: 0.1, high: 0.5, format: 'pct', base: (x) => x.platform.allocShareCentral, apply: (x, v) => { x.method.allocation.method = 'fixed'; x.platform.allocShareCentral = v; } },
  { id: 'tokens', label: 'Token cost (factor)', low: 0.5, high: 3, relative: true, format: 'x', base: () => 1, apply: (x, v) => (x.control.mult.tokens *= v) },
  { id: 'oneTime', label: 'One-time costs (factor)', low: 0.8, high: 1.3, relative: true, format: 'x', base: () => 1, apply: (x, v) => (x.control.mult.oneTime *= v) },
  { id: 'recurring', label: 'Recurring costs excl. tokens (factor)', low: 0.8, high: 1.2, relative: true, format: 'x', base: () => 1, apply: (x, v) => (x.control.mult.recurring *= v) },
  { id: 'volume', label: 'Transaction volume (factor)', low: 0.8, high: 1.2, relative: true, format: 'x', base: () => 1, apply: (x, v) => x.units.forEach((u) => (u.transactions *= v)) },
  { id: 'dayRate', label: 'Day rate central team', low: 0.8, high: 1.2, relative: true, format: 'x', base: () => 1, apply: (x, v) => (x.itRates.dayRateCentral *= v) },
  { id: 'wacc', label: 'WACC', low: 0.06, high: 0.1, format: 'pct', base: (x) => x.general.wacc, apply: (x, v) => (x.general.wacc = v) },
  { id: 'cGoLive', label: 'Central go-live month', low: -3, high: 3, format: 'months', base: (x) => x.control.timing.cGoLive, apply: (x, v) => (x.control.timing.cGoLive = Math.max(1, x.control.timing.cGoLive + v)) },
  { id: 'transition', label: 'Transition cost per relocated FTE', low: 0.5, high: 2, relative: true, format: 'x', base: () => 1, apply: (x, v) => (x.labour.transitionCostPerFte *= v) },
  { id: 'restructuring', label: 'Restructuring (months of full cost)', low: 1.5, high: 6, format: 'num', base: (x) => x.labour.restructuringMonths, apply: (x, v) => (x.labour.restructuringMonths = v) },
  { id: 'hitlLocal', label: 'HITL share staying local', low: 0, high: 1, format: 'pct', base: (x) => x.method.hitlLocalShare, apply: (x, v) => (x.method.hitlLocalShare = v) },
];

export type TornadoTarget = ScenarioKey | 'gap';
const targetValue = (r: ModelResult, t: TornadoTarget) => (t === 'gap' ? npvOf(r, 'central') - npvOf(r, 'decentral') : npvOf(r, t));

export interface TornadoRow { id: string; label: string; lowLabel: string; highLabel: string; low: number; high: number; base: number; spread: number }

const fmtDriver = (d: Driver, v: number) =>
  d.format === 'pct' ? `${(v * 100).toFixed(0)} %` : d.format === 'x' ? `x${v.toFixed(2)}` : d.format === 'months' ? `${v > 0 ? '+' : ''}${v} m` : `${v}`;

export function tornado(inputs: Inputs, target: TornadoTarget): TornadoRow[] {
  const base = targetValue(runModel(inputs), target);
  const rows = DRIVERS.map((d) => {
    const run = (v: number) => {
      const x = clone(inputs);
      d.apply(x, v);
      return targetValue(runModel(x), target);
    };
    const low = run(d.low);
    const high = run(d.high);
    return { id: d.id, label: d.label, lowLabel: fmtDriver(d, d.low), highLabel: fmtDriver(d, d.high), low, high, base, spread: Math.abs(high - low) };
  });
  return rows.sort((a, b) => b.spread - a.spread);
}

export function allocationSensitivity(inputs: Inputs, shares = [0.1, 0.2, 0.5]) {
  return shares.map((s) => {
    const x = clone(inputs);
    x.method.allocation.method = 'fixed';
    x.platform.allocShareCentral = s;
    const r = runModel(x);
    return {
      share: s,
      npv: Object.fromEntries(SCENARIOS.map((k) => [k, npvOf(r, k)])) as Record<ScenarioKey, number>,
      payback: Object.fromEntries(SCENARIOS.map((k) => [k, r.scenarios[k].kpis.payback ?? 999])) as Record<ScenarioKey, number>,
      recommended: r.decision.recommended,
    };
  });
}

// ---------------------------------------------------------------------------
// Tipping points
// ---------------------------------------------------------------------------

export interface SweepDef { id: string; label: string; unit: string; values: number[]; apply: (x: Inputs, v: number) => void; format: (v: number) => string }

export const SWEEPS: SweepDef[] = [
  {
    id: 'useCases', label: 'Number of use cases sharing the central platform', unit: 'use cases',
    values: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20],
    apply: (x, v) => { x.method.allocation.method = 'useCases'; x.method.allocation.useCases = v; },
    format: (v) => `${v}`,
  },
  {
    id: 'gbsCost', label: 'GBS full cost per FTE', unit: 'EUR',
    values: [15000, 20000, 26400, 30000, 40000, 50000, 60000, 70000],
    apply: (x, v) => { const hub = x.locations.find((l) => l.name === x.control.gbsHub); if (hub) hub.salary = v / (1 + hub.overhead); },
    format: (v) => `${Math.round(v / 1000)}k`,
  },
  {
    id: 'volume', label: 'Transaction volume (factor on all units)', unit: 'x',
    values: [0.25, 0.5, 0.75, 1, 1.5, 2, 3],
    apply: (x, v) => x.units.forEach((u) => { u.transactions *= v; u.fte *= v; }),
    format: (v) => `x${v}`,
  },
  {
    id: 'automation', label: 'Automation potential (factor)', unit: 'x',
    values: [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2],
    apply: (x, v) => x.useCase.steps.forEach((s) => (s.potential = Math.min(1, s.potential * v))),
    format: (v) => `x${v}`,
  },
  {
    id: 'tokens', label: 'Token cost (factor)', unit: 'x',
    values: [0.5, 1, 2, 5, 10, 20, 30],
    apply: (x, v) => (x.control.mult.tokens *= v),
    format: (v) => `x${v}`,
  },
];

export interface SweepPoint { x: number; label: string; decentral: number; central: number; hybrid: number; gap: number; recommended: string }

export function sweep(inputs: Inputs, def: SweepDef): { points: SweepPoint[]; crossings: number[] } {
  const points = def.values.map((v) => {
    const x = clone(inputs);
    def.apply(x, v);
    const r = runModel(x);
    const d = npvOf(r, 'decentral'), c = npvOf(r, 'central'), h = npvOf(r, 'hybrid');
    return { x: v, label: def.format(v), decentral: d, central: c, hybrid: h, gap: c - d, recommended: r.decision.recommended };
  });
  const crossings: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if ((a.gap < 0 && b.gap >= 0) || (a.gap > 0 && b.gap <= 0)) {
      crossings.push(a.x + ((b.x - a.x) * (0 - a.gap)) / (b.gap - a.gap));
    }
  }
  return { points, crossings };
}

/** Full-model NPV when the k most attractive local units are moved to the GBS (k = 0..n). */
export function unitsServedCurve(inputs: Inputs) {
  const ctx = buildContext(inputs);
  const movable = ctx.units
    .map((u, i) => ({ u, i }))
    .filter(({ u }) => u.active && u.unit.execution === 'Local' && u.gbsPossible)
    .sort((a, b) => ((b.u.npvGbs ?? 0) - (b.u.npvLocal ?? 0)) - ((a.u.npvGbs ?? 0) - (a.u.npvLocal ?? 0)));
  const points: { k: number; moved: string; npv: number; oneTime: number; runRate: number }[] = [];
  for (let k = 0; k <= movable.length; k++) {
    const moved = new Set(movable.slice(0, k).map((m) => m.i));
    const assign: Assignment[] = ctx.units.map((u, i) => (!u.active ? 'None' : u.unit.execution === 'GBS' || moved.has(i) ? 'Central' : 'Local'));
    const sc: ScenarioResult = computeScenario(ctx, 'hybrid', assign);
    points.push({
      k,
      moved: k === 0 ? 'none' : movable[k - 1].u.unit.name,
      npv: sc.kpis.npv ?? 0,
      oneTime: sc.kpis.oneTime ?? 0,
      runRate: sc.kpis.netRunRate ?? 0,
    });
  }
  return points;
}

/**
 * Economies of scale: n identical copies of one template unit, no existing GBS.
 * Shows from how many units a central agent beats one agent per unit.
 */
export function scaleCurve(inputs: Inputs, templateId: string, nMax = 12) {
  const tpl = inputs.units.find((u) => u.id === templateId) ?? inputs.units.find((u) => u.execution === 'Local');
  if (!tpl) return { points: [], tipping: null as number | null };
  const points: { n: number; decentral: number; central: number; perUnitD: number; perUnitC: number }[] = [];
  let tipping: number | null = null;
  for (let n = 1; n <= nMax; n++) {
    const x = clone(inputs);
    x.units = Array.from({ length: n }, (_, i) => ({ ...clone(tpl), id: `s${i}`, name: `${tpl.name} #${i + 1}`, execution: 'Local' as const, hybridOverride: 'Auto' as const, inScope: true, blocker: false }));
    const r = runModel(x);
    const d = npvOf(r, 'decentral'), c = npvOf(r, 'central');
    points.push({ n, decentral: d, central: c, perUnitD: d / n, perUnitC: c / n });
    if (tipping === null && c > d) tipping = n;
  }
  return { points, tipping };
}

// ---------------------------------------------------------------------------
// Monte Carlo
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const triangular = (u: number, a: number, m: number, b: number) => {
  const f = (m - a) / (b - a);
  return u < f ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
};

export interface McDist { id: string; label: string; min: number; mode: number; max: number }

export const MC_DEFAULTS: McDist[] = [
  { id: 'automation', label: 'Automation potential (factor)', min: 0.75, mode: 1, max: 1.1 },
  { id: 'benefits', label: 'Benefits (factor)', min: 0.85, mode: 1, max: 1.1 },
  { id: 'oneTime', label: 'One-time costs (factor)', min: 0.9, mode: 1, max: 1.5 },
  { id: 'recurring', label: 'Recurring costs (factor)', min: 0.9, mode: 1, max: 1.25 },
  { id: 'tokens', label: 'Token cost (factor)', min: 0.5, mode: 1, max: 4 },
  { id: 'alloc', label: 'Allocation share', min: 0.1, mode: 0.2, max: 0.5 },
  { id: 'gbsWage', label: 'GBS wage (factor)', min: 0.95, mode: 1, max: 1.3 },
];

export interface McResult {
  n: number;
  stats: Record<ScenarioKey, { p10: number; p50: number; p90: number; mean: number; pPositive: number }>;
  recommendedShare: Record<ScenarioKey | 'none', number>;
  bestNpvShare: Record<ScenarioKey, number>;
  histogram: { bin: string; mid: number; decentral: number; central: number; hybrid: number }[];
}

export function monteCarlo(inputs: Inputs, n = 400, seed = 42, dists: McDist[] = MC_DEFAULTS): McResult {
  const rnd = mulberry32(seed);
  const samples: Record<ScenarioKey, number[]> = { decentral: [], central: [], hybrid: [] };
  const rec: Record<string, number> = { decentral: 0, central: 0, hybrid: 0, none: 0 };
  const best: Record<ScenarioKey, number> = { decentral: 0, central: 0, hybrid: 0 };
  for (let i = 0; i < n; i++) {
    const x = clone(inputs);
    for (const d of dists) {
      const v = triangular(rnd(), d.min, d.mode, d.max);
      switch (d.id) {
        case 'automation': x.useCase.steps.forEach((s) => (s.potential = Math.min(1, s.potential * v))); break;
        case 'benefits': x.control.mult.benefits *= v; break;
        case 'oneTime': x.control.mult.oneTime *= v; break;
        case 'recurring': x.control.mult.recurring *= v; break;
        case 'tokens': x.control.mult.tokens *= v; break;
        case 'alloc': x.method.allocation.method = 'fixed'; x.platform.allocShareCentral = v; break;
        case 'gbsWage': scaleLocations(x, v, true); break;
      }
    }
    const r = runModel(x);
    for (const k of SCENARIOS) samples[k].push(npvOf(r, k));
    rec[r.decision.recommended] += 1;
    const b = SCENARIOS.reduce((acc, k) => (npvOf(r, k) > npvOf(r, acc) ? k : acc), 'decentral' as ScenarioKey);
    best[b] += 1;
  }
  const q = (arr: number[], p: number) => {
    const s = [...arr].sort((a, b) => a - b);
    const idx = (s.length - 1) * p;
    const lo = Math.floor(idx), hi = Math.ceil(idx);
    return s[lo] + (s[hi] - s[lo]) * (idx - lo);
  };
  const stats = Object.fromEntries(
    SCENARIOS.map((k) => [k, { p10: q(samples[k], 0.1), p50: q(samples[k], 0.5), p90: q(samples[k], 0.9), mean: sum(samples[k]) / n, pPositive: samples[k].filter((v) => v > 0).length / n }]),
  ) as McResult['stats'];
  const all = SCENARIOS.flatMap((k) => samples[k]);
  const lo = Math.min(...all), hi = Math.max(...all);
  const bins = 24;
  const w = (hi - lo) / bins || 1;
  const histogram = Array.from({ length: bins }, (_, b) => {
    const from = lo + b * w;
    const to = from + w;
    const cnt = (k: ScenarioKey) => samples[k].filter((v) => (b === bins - 1 ? v >= from && v <= to : v >= from && v < to)).length;
    return { bin: `${Math.round(from / 1000)}k`, mid: from + w / 2, decentral: cnt('decentral'), central: cnt('central'), hybrid: cnt('hybrid') };
  });
  return {
    n,
    stats,
    recommendedShare: { decentral: rec.decentral / n, central: rec.central / n, hybrid: rec.hybrid / n, none: rec.none / n },
    bestNpvShare: { decentral: best.decentral / n, central: best.central / n, hybrid: best.hybrid / n },
    histogram,
  };
}

// ---------------------------------------------------------------------------
// Savings bridge: agent effect vs relocation effect
// ---------------------------------------------------------------------------

export interface BridgeStep { label: string; value: number; kind: 'plus' | 'minus' | 'total' }

export function savingsBridge(r: ModelResult, k: ScenarioKey): BridgeStep[] {
  const s = r.scenarios[k];
  const pv = (keys: (keyof ScenarioResult['lines'])[]) => sum(keys.map((key) => sum(s.lines[key].map((v, i) => v * s.discount[i]))));
  const steps: BridgeStep[] = [
    { label: 'Agent effect (FTE savings)', value: pv(['benLocalFte', 'benPoolFte']), kind: 'plus' },
    { label: 'Relocation effect (wage arbitrage)', value: pv(['benArbitrage']), kind: 'plus' },
    { label: 'Other benefits', value: pv(['benCustom']), kind: 'plus' },
    { label: 'Build and roll-out', value: -pv(['otPlatform', 'otBuild', 'otIntegration', 'otEval', 'otChange', 'otHypercare', 'otModelSwitch', 'otCustom']), kind: 'minus' },
    { label: 'Restructuring, standardisation, transition', value: -pv(['otStdTransition', 'otRestructuring']), kind: 'minus' },
    { label: 'Tokens', value: -pv(['rcTokens']), kind: 'minus' },
    { label: 'Run, platform, governance', value: -pv(['rcPlatform', 'rcMaint', 'rcReeval', 'rcRunTeam', 'rcGovernance', 'rcCustom']), kind: 'minus' },
  ];
  steps.push({ label: 'NPV', value: s.kpis.npv ?? 0, kind: 'total' });
  return steps;
}

/** NPV without relocation effects ("pure agentic AI view") vs. with, per scenario. */
export function relocationSplit(inputs: Inputs) {
  const withInputs = clone(inputs);
  withInputs.control.relocation = true;
  const withCtx = buildContext(withInputs);
  const x = clone(inputs);
  x.control.relocation = false;
  const withoutCtx = buildContext(x);
  // Hold the current operating-model assignment fixed: re-optimising hybrid would
  // mix a change in the deployment plan into the reported relocation effect.
  const current = buildContext(inputs);
  return SCENARIOS.map((key) => {
    const assignment = current.units.map(u=>u.assignment[key]);
    const withRelocation = computeScenario(withCtx,key,assignment).kpis.npv ?? 0;
    const pureAgent = computeScenario(withoutCtx,key,assignment).kpis.npv ?? 0;
    return {key,withRelocation,pureAgent,relocationEffect:withRelocation-pureAgent};
  });
}

// ---------------------------------------------------------------------------
// Qualitative assessment (EY criteria + devil's quadrangle)
// ---------------------------------------------------------------------------

export const npvScore = (npv: number, all: number[]) => {
  const maxAbs = Math.max(...all.map((v) => Math.abs(v)), 1);
  return Math.min(5, Math.max(1, 3 + (2 * npv) / maxAbs));
};

export function qualitativeScores(inputs: Inputs, r: ModelResult) {
  const npvs = SCENARIOS.map((k) => npvOf(r, k));
  const scoreOf = (id: string, k: ScenarioKey, manual: number) => (id === 'dq2' ? npvScore(npvOf(r, k), npvs) : manual);
  const crit = inputs.qualitative.criteria.map((c) => ({
    ...c,
    effective: Object.fromEntries(SCENARIOS.map((k) => [k, scoreOf(c.id, k, c.scores[k])])) as Record<ScenarioKey, number>,
  }));
  const wsum = sum(crit.map((c) => c.weight));
  const qual = Object.fromEntries(
    SCENARIOS.map((k) => [k, wsum ? sum(crit.map((c) => c.weight * c.effective[k])) / wsum : 3]),
  ) as Record<ScenarioKey, number>;
  const quant = Object.fromEntries(SCENARIOS.map((k) => [k, npvScore(npvOf(r, k), npvs)])) as Record<ScenarioKey, number>;
  const w = inputs.qualitative.weightQuant;
  const combined = Object.fromEntries(SCENARIOS.map((k) => [k, w * quant[k] + (1 - w) * qual[k]])) as Record<ScenarioKey, number>;
  const ranking = [...SCENARIOS].sort((a, b) => combined[b] - combined[a]);
  return { crit, qual, quant, combined, ranking };
}

/**
 * Process redesign heuristics relevant for the operating model decision.
 * Case-specific workshop hypotheses for time, cost, quality and flexibility.
 * These signs are not an extracted or verified reproduction of a literature table.
 * "+" assumed improvement, "−" assumed trade-off, "·" not assessed.
 */
export const REDESIGN_HEURISTICS = [
  { name: 'Task automation', link: 'The agent itself', effect: { time: '+', cost: '+', quality: '+', flexibility: '−' } },
  { name: 'Centralization', link: 'GBS: dispersed resources treated as one pool', effect: { time: '+', cost: '·', quality: '·', flexibility: '+' } },
  { name: 'Internal service provision', link: 'GBS as an internal provider; distinct from external outsourcing', effect: { time: '·', cost: '+', quality: '·', flexibility: '·' } },
  { name: 'Exception', link: 'Agent handles standard cases, humans the exceptions', effect: { time: '+', cost: '·', quality: '·', flexibility: '−' } },
  { name: 'Triage', link: 'Model routing: simple steps to small models', effect: { time: '+', cost: '+', quality: '+', flexibility: '−' } },
  { name: 'Specialist-generalist (specialists)', link: 'GBS specialists vs. local generalists', effect: { time: '+', cost: '·', quality: '+', flexibility: '−' } },
  { name: 'Interfacing', link: 'Standard connectors in the GBS target landscape', effect: { time: '+', cost: '+', quality: '+', flexibility: '·' } },
];

// ---------------------------------------------------------------------------
// Reconciliation Excel v0.2 -> v0.3: impact of each refinement in the current case
// ---------------------------------------------------------------------------

export function reconciliation(inputs: Inputs) {
  const x = clone(inputs);
  x.control.relocation = false;
  x.method.hitlLocalShare = 0;
  x.method.relocationPeopleCost = 'v0.2';
  x.method.hypercare.enabled = false;
  x.method.allocation.method = 'fixed';
  x.method.routing.enabled = false;
  const steps: { id: string; label: string; apply: (y: Inputs) => void }[] = [
    { id: 'R1', label: 'Relocation effects always included', apply: (y) => { y.control.relocation = inputs.control.relocation; } },
    { id: 'R2', label: 'Part of the HITL review stays local', apply: (y) => { y.method.hitlLocalShare = inputs.method.hitlLocalShare; } },
    { id: 'R3', label: 'People costs on relocation (local severance)', apply: (y) => { y.method.relocationPeopleCost = inputs.method.relocationPeopleCost; } },
    { id: 'R4', label: 'Hypercare and roll-out costs', apply: (y) => { y.method.hypercare = clone(inputs.method.hypercare); } },
    { id: 'R5', label: 'Allocation key', apply: (y) => { y.method.allocation = clone(inputs.method.allocation); } },
    { id: 'R6', label: 'Model routing to a small model', apply: (y) => { y.method.routing = clone(inputs.method.routing); } },
  ];
  const snap = (id: string, label: string, y: Inputs) => {
    const r = runModel(y);
    return { id, label, npv: Object.fromEntries(SCENARIOS.map((k) => [k, npvOf(r, k)])) as Record<ScenarioKey, number>, recommended: r.decision.recommended };
  };
  const rows = [snap('v0.2', 'Excel v0.2 logic (same inputs)', x)];
  for (const s of steps) {
    s.apply(x);
    rows.push(snap(s.id, s.label, x));
  }
  return rows;
}
