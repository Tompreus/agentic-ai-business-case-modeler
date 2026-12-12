/**
 * Parity tests: in the "Excel v0.2 parity" preset the engine must reproduce the workbook
 * reference/Agentic_AI_Business_Case_Modeler_v0.2.xlsx (values recalculated with LibreOffice).
 */
import { describe, expect, it } from 'vitest';
import { excelParityInputs } from '../src/engine/defaults';
import { runModel } from '../src/engine/model';
import type { Inputs } from '../src/engine/types';

const close = (actual: number | null, expected: number, tol = 0.01) => {
  expect(actual).not.toBeNull();
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tol);
};

describe('Excel v0.2 parity: base case', () => {
  const r = runModel(excelParityInputs());
  const { decentral: D, central: C, hybrid: H } = r.scenarios;

  it('token calculator', () => {
    expect(r.tokens.inputPerRun).toBe(24000);
    expect(r.tokens.outputPerRun).toBe(2400);
    close(r.tokens.totalPerRun, 29040, 1e-6);
    close(r.tokens.costPerRunBase, 0.06886956521739131, 1e-12);
  });

  it('automation rate and centralisability', () => {
    close(r.automationRate, 0.63, 1e-12);
    close(r.centralisabilityScore, 3.8, 1e-12);
  });

  it('central fixed costs', () => {
    expect(r.central.platformSetup).toBe(40000);
    expect(r.central.agentBuild).toBe(96000);
    expect(r.central.connectors).toBe(72000);
    expect(r.central.totalOt).toBe(236000);
    close(r.central.totalRc, 205300, 1e-6);
    expect(r.central.modelSwitch).toBe(16000);
    close(r.central.groupGovDecentral, 11000, 1e-6);
    close(r.central.annuity, 3.992710037078087, 1e-12);
  });

  it('unit calculations (Germany = Unit D)', () => {
    const de = r.units[3];
    expect(de.releasableD).toBe(5);
    close(de.savingsD, 348000);
    close(de.totalOtD, 257100);
    close(de.totalRcD, 74100);
    close(de.tokenCostD, 11019.13, 0.01);
    close(de.freedC, 5.3937, 1e-3);
    close(de.savingsC, 142394, 1);
    close(de.totalOtC, 88799, 1);
    close(de.totalRcC, 8540, 1);
    close(de.npvLocal, 792507, 1);
    close(de.npvGbs, 401647, 1);
  });

  it('indicative unit NPVs', () => {
    const [hu, at, cz, , fr, itl, ch] = r.units;
    close(hu.npvGbs, 240695, 1);
    close(at.npvGbs, 144481, 1);
    close(cz.npvGbs, 92024, 1);
    close(fr.npvLocal, 56927, 1);
    close(fr.npvGbs, 206851, 1);
    close(itl.npvLocal, -87267, 1);
    close(itl.npvGbs, 173070, 1);
    close(ch.npvLocal, -44364, 1);
    close(ch.npvGbs, 36168, 1);
  });

  it('hybrid assignment', () => {
    expect(r.units.map((u) => u.assignment.hybrid)).toEqual(['Central', 'Central', 'Central', 'Local', 'Central', 'Central', 'Central']);
  });

  it('NPV, IRR, ROI, payback', () => {
    close(D.kpis.npv, -268730.4987923367, 0.01);
    close(C.kpis.npv, 26569.8509132466, 0.01);
    close(H.kpis.npv, 268384.44037557807, 0.01);
    close(D.kpis.irr, -0.0078, 0.0001);
    close(C.kpis.irr, 0.0958, 0.0001);
    close(H.kpis.irr, 0.2114, 0.0001);
    close(D.kpis.roi, -0.007119481321065331, 1e-9);
    close(C.kpis.roi, 0.09400475395491144, 1e-9);
    close(H.kpis.roi, 0.19841780717980237, 1e-9);
    expect(D.kpis.payback).toBe(999);
    expect(C.kpis.payback).toBe(52);
    expect(H.kpis.payback).toBe(45);
  });

  it('cost and benefit totals', () => {
    close(D.kpis.oneTime, 1406374.45, 0.01);
    close(C.kpis.oneTime, 647226.43, 0.01);
    close(H.kpis.oneTime, 845972.06, 0.01);
    close(D.kpis.benefitsRunRate, 1047117.12, 0.01);
    close(C.kpis.benefitsRunRate, 615662.58, 0.01);
    close(H.kpis.benefitsRunRate, 837772.48, 0.01);
    close(D.kpis.recurringRunRate, 610554.54, 0.01);
    close(C.kpis.recurringRunRate, 324727.08, 0.01);
    close(H.kpis.recurringRunRate, 410896.03, 0.01);
    expect(D.kpis.releasedFte).toBe(18);
    expect(C.kpis.releasedFte).toBe(19);
    expect(H.kpis.releasedFte).toBe(19);
    close(D.kpis.tokenShareBenefits, 0.016221638139923972, 1e-9);
    close(C.kpis.tokenShareBenefits, 0.02758971487227135, 1e-9);
    close(H.kpis.tokenShareBenefits, 0.02027514078521968, 1e-9);
  });

  it('cumulative cash flows', () => {
    const exp = {
      D: [-1389245, -1185219, -886590, -466866, -30304],
      C: [-711827, -593158, -365293, -86342, 204593],
      H: [-829397, -616172, -286863, 123457, 550334],
    };
    exp.D.forEach((v, i) => close(D.cumulative[i], v, 1));
    exp.C.forEach((v, i) => close(C.cumulative[i], v, 1));
    exp.H.forEach((v, i) => close(H.cumulative[i], v, 1));
  });

  it('decision rules and recommendation', () => {
    expect(r.decision.eligible).toEqual({ decentral: false, central: false, hybrid: true });
    expect(r.decision.recommended).toBe('hybrid');
    expect(r.decision.text).toContain('hybrid operating model');
  });
});

describe('Excel v0.2 parity: variants', () => {
  const variant = (f: (x: Inputs) => void) => {
    const x = excelParityInputs();
    f(x);
    return runModel(x);
  };

  it('relocation effects on', () => {
    const r = variant((x) => { x.control.relocation = true; });
    close(r.scenarios.decentral.kpis.npv, -268730, 1);
    close(r.scenarios.central.kpis.npv, 2804282, 1);
    close(r.scenarios.hybrid.kpis.npv, 2739879, 1);
    expect(r.scenarios.central.kpis.payback).toBe(22);
    expect(r.scenarios.hybrid.kpis.payback).toBe(23);
    close(r.scenarios.central.kpis.oneTime, 992226, 1);
    expect(r.decision.recommended).toBe('central');
    expect(r.units.every((u) => u.assignment.hybrid === 'Central')).toBe(true);
  });

  it('proportional FTE realisation', () => {
    const r = variant((x) => { x.labour.method = 'Proportional'; });
    close(r.scenarios.decentral.kpis.npv, -793660, 1);
    close(r.scenarios.central.kpis.npv, -332588, 1);
    close(r.scenarios.hybrid.kpis.npv, -234273, 1);
    expect(r.decision.recommended).toBe('none');
  });

  it('allocation share 10 %', () => {
    const r = variant((x) => { x.platform.allocShareCentral = 0.1; });
    close(r.scenarios.decentral.kpis.npv, 108518, 1);
    close(r.scenarios.central.kpis.npv, 380606, 1);
    close(r.scenarios.hybrid.kpis.npv, 645633, 1);
    expect(r.scenarios.decentral.kpis.payback).toBe(51);
    expect(r.scenarios.central.kpis.payback).toBe(40);
    expect(r.scenarios.hybrid.kpis.payback).toBe(37);
    expect(r.decision.recommended).toBe('hybrid');
  });

  it('allocation share 40 %', () => {
    const r = variant((x) => { x.platform.allocShareCentral = 0.4; });
    close(r.scenarios.decentral.kpis.npv, -1023227, 1);
    close(r.scenarios.central.kpis.npv, -681503, 1);
    close(r.scenarios.hybrid.kpis.npv, -486112, 1);
    expect(r.decision.recommended).toBe('none');
  });

  it('minimum residual teams 0 does not change the base case', () => {
    const r = variant((x) => { x.labour.minTeamLocal = 0; x.labour.minTeamGbs = 0; });
    close(r.scenarios.hybrid.kpis.npv, 268384.44, 0.01);
  });
});
