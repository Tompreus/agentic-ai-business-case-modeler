/**
 * Behavioural tests for the refinements beyond Excel v0.2 (R1 to R6) and the analysis layer.
 */
import { describe, expect, it } from 'vitest';
import { defaultInputs, excelParityInputs } from '../src/engine/defaults';
import { allocationShare, runModel } from '../src/engine/model';
import {
  allocationSensitivity,
  clone,
  llmComparison,
  monteCarlo,
  qualitativeScores,
  relocationSplit,
  savingsBridge,
  scaleCurve,
  sweep,
  SWEEPS,
  tornado,
  unitsServedCurve,
} from '../src/engine/analysis';

describe('refinements', () => {
  it('R1: relocation effects are on in the default preset', () => {
    const r = runModel(defaultInputs());
    expect(r.scenarios.central.lines.benArbitrage.some((v) => v > 0)).toBe(true);
  });

  it('R2: HITL share staying local reduces relocated FTE and arbitrage', () => {
    const a = excelParityInputs();
    a.control.relocation = true;
    const b = clone(a);
    b.method.hitlLocalShare = 1;
    const ra = runModel(a), rb = runModel(b);
    const de = (r: typeof ra) => r.units[3];
    expect(de(rb).relocatedFte).toBeLessThan(de(ra).relocatedFte);
    expect(de(rb).hitlLocalRetained).toBeCloseTo(de(ra).hitlC, 10);
    expect(de(rb).arbitrageC).toBeLessThan(de(ra).arbitrageC);
  });

  it('R3: refined people costs price local severance on relocated FTE', () => {
    const a = excelParityInputs();
    a.control.relocation = true;
    const b = clone(a);
    b.method.relocationPeopleCost = 'refined';
    const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
    const ra = runModel(a).scenarios.central, rb = runModel(b).scenarios.central;
    expect(sum(rb.lines.otRestructuring)).toBeGreaterThan(sum(ra.lines.otRestructuring));
    // severance for DE 10, FR 6, IT 5, CH 2 FTE at local full cost x 3/12 (before wage index)
    const severance = (10 * 69600 + 6 * 57600 + 5 * 48000 + 2 * 102000) * 0.25;
    expect(sum(rb.lines.otRestructuring)).toBeGreaterThan(severance);
    expect(rb.gbsLayoffs).toBe(0);
  });

  it('R4: hypercare adds one-time costs only when enabled', () => {
    const off = runModel(excelParityInputs());
    const x = excelParityInputs();
    x.method.hypercare.enabled = true;
    const on = runModel(x);
    expect(off.scenarios.decentral.lines.otHypercare.every((v) => v === 0)).toBe(true);
    expect((on.scenarios.decentral.kpis.oneTime ?? 0)).toBeGreaterThan(off.scenarios.decentral.kpis.oneTime ?? 0);
    expect((on.scenarios.decentral.kpis.npv ?? 0)).toBeLessThan(off.scenarios.decentral.kpis.npv ?? 0);
  });

  it('R5: allocation by number of use cases (5) equals a fixed 20 % share', () => {
    const a = excelParityInputs();
    const b = clone(a);
    b.method.allocation = { method: 'useCases', useCases: 5, platformTransactions: 0 };
    expect(allocationShare(b)).toBeCloseTo(0.2, 12);
    expect(runModel(b).scenarios.hybrid.kpis.npv).toBeCloseTo(runModel(a).scenarios.hybrid.kpis.npv ?? 0, 6);
    const c = clone(a);
    c.method.allocation = { method: 'volume', useCases: 5, platformTransactions: 1070000 };
    expect(allocationShare(c)).toBeCloseTo(535000 / 1070000, 12);
  });

  it('R6: routing to a small model lowers token costs', () => {
    const a = defaultInputs();
    const b = clone(a);
    b.method.routing = { enabled: true, smallModel: 'Claude Haiku 5.5', smallShare: 0.6 };
    const ta = runModel(a).scenarios.central.lines.rcTokens[2];
    const tb = runModel(b).scenarios.central.lines.rcTokens[2];
    expect(tb).toBeLessThan(ta);
  });
});

describe('analysis layer', () => {
  const x = defaultInputs();
  const r = runModel(x);

  it('LLM comparison recommends the cheapest approved model that meets the requirements', () => {
    const c = llmComparison(x);
    expect(c.rows.length).toBe(x.llms.length);
    expect(c.recommended).not.toBeNull();
    const rec = c.rows.find((row) => row.model.name === c.recommended)!;
    expect(rec.model.approved && rec.fit.meets).toBe(true);
    for (const row of c.rows) if (row.model.approved && row.fit.meets) expect(row.costPerRun).toBeGreaterThanOrEqual(rec.costPerRun);
    expect(c.recommendedSmall).not.toBeNull();
  });

  it('tornado is sorted by spread', () => {
    const t = tornado(x, 'gap');
    for (let i = 1; i < t.length; i++) expect(t[i - 1].spread).toBeGreaterThanOrEqual(t[i].spread);
  });

  it('allocation sensitivity 10/20/50 %', () => {
    const a = allocationSensitivity(excelParityInputs());
    expect(a.map((p) => p.recommended)).toEqual(['hybrid', 'hybrid', 'none']);
  });

  it('sweeps and tipping curves run', () => {
    for (const d of SWEEPS) expect(sweep(x, d).points.length).toBe(d.values.length);
    const u = unitsServedCurve(x);
    expect(u[0].k).toBe(0);
    expect(u.length).toBe(5);
    const s = scaleCurve(excelParityInputs(), 'u5', 10);
    expect(s.points.length).toBe(10);
  });

  it('Monte Carlo is reproducible with a seed', () => {
    const a = monteCarlo(x, 60, 7);
    const b = monteCarlo(x, 60, 7);
    expect(a.stats.central.p50).toBe(b.stats.central.p50);
    expect(a.stats.central.p10).toBeLessThanOrEqual(a.stats.central.p90);
    const shares = Object.values(a.recommendedShare).reduce((s, v) => s + v, 0);
    expect(shares).toBeCloseTo(1, 10);
  });

  it('savings bridge adds up to the NPV', () => {
    for (const k of ['decentral', 'central', 'hybrid'] as const) {
      const b = savingsBridge(r, k);
      const parts = b.filter((s) => s.kind !== 'total').reduce((s, v) => s + v.value, 0);
      expect(parts).toBeCloseTo(b[b.length - 1].value, 4);
    }
  });

  it('relocation split: decentral has no relocation effect', () => {
    const s = relocationSplit(x);
    expect(s.find((v) => v.key === 'decentral')!.relocationEffect).toBeCloseTo(0, 6);
  });

  it('qualitative scores stay within 1 to 5', () => {
    const q = qualitativeScores(x, r);
    for (const k of ['decentral', 'central', 'hybrid'] as const) {
      expect(q.qual[k]).toBeGreaterThanOrEqual(1);
      expect(q.qual[k]).toBeLessThanOrEqual(5);
      expect(q.combined[k]).toBeGreaterThanOrEqual(1);
    }
  });
});
