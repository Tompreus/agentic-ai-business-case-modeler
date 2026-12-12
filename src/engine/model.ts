/**
 * Calculation engine of the Agentic AI Business Case Modeler.
 *
 * The logic mirrors the Excel workbook v0.2 sheet by sheet:
 *   Calc_Token     -> computeTokens
 *   Calc_Timing    -> computeTiming
 *   Calc_Units     -> computeUnits (+ central fixed costs E29:E47)
 *   Calc_Scenarios -> computeScenario
 *   Decision_Rules -> computeDecision
 * Cell references are given in comments so every number can be traced back to the workbook.
 * Refinements (R2 to R6) are switched off in the "Excel v0.2 parity" preset; tests/excel-parity.test.ts
 * checks that the engine reproduces the workbook in that preset.
 */
import type {
  Assignment,
  CentralFixed,
  DecisionResult,
  Inputs,
  KpiKey,
  LineKey,
  LlmModel,
  ModelResult,
  RuleResult,
  ScenarioKey,
  ScenarioResult,
  TimingResult,
  TokenResult,
  UnitCalc,
} from './types';
import { CAPABILITY_KEYS, CAPABILITY_LABEL, SCENARIOS, SCENARIO_LABEL } from './types';

export const NEG = -1e15;
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Excel ROUNDDOWN(x, 0) for x >= 0, robust against floating point noise. */
const roundDown = (x: number) => Math.floor(x + 1e-9);

export const fullCostOf = (salary: number, overhead: number) => salary * (1 + overhead);

export function locationCost(inputs: Inputs, name: string): number {
  const l = inputs.locations.find((x) => x.name === name);
  return l ? fullCostOf(l.salary, l.overhead) : 0;
}

/** Inp_UseCase!C27: weighted automation rate of the in-scope steps. */
export function automationRate(inputs: Inputs): number {
  const steps = inputs.useCase.steps;
  const total = sum(steps.map((s) => s.timeShare || 0));
  if (total === 0) return 0;
  return sum(steps.map((s) => (s.inScope ? (s.timeShare || 0) * (s.potential || 0) : 0))) / total;
}

/** Inp_UseCase!C64: weighted centralisability score (criteria with score 0 are ignored). */
export function centralisabilityScore(inputs: Inputs): number {
  const c = inputs.useCase.criteria;
  const w = sum(c.map((x) => (x.score > 0 ? x.weight : 0)));
  if (w === 0) return 0;
  return sum(c.map((x) => (x.score > 0 ? x.weight * x.score : 0))) / w;
}

export function findModel(inputs: Inputs, name: string): LlmModel | undefined {
  return inputs.llms.find((m) => m.name === name);
}

/** Calc_Token!C8:C11 */
export function tokensPerRun(inputs: Inputs) {
  const t = inputs.useCase.token;
  const S = t.steps;
  const accumulation = (t.growth * S * (S - 1)) / 2;
  const input = S * (t.fixed + t.task) + accumulation;
  const cached = inputs.control.caching ? S * t.fixed + inputs.tokenLevers.cacheShare * accumulation : 0;
  const output = S * t.output;
  const total = (input + output) * (1 + t.retry);
  return { input, cached, output, total };
}

/** Calc_Token!C20: cost per agent run in EUR at today's prices for one model. */
export function costPerRun(inputs: Inputs, model: LlmModel | undefined): number {
  if (!model) throw new Error('The selected LLM is missing from the catalog.');
  const tok = tokensPerRun(inputs);
  const factor = model.tokenizer === 0 ? 1 : model.tokenizer;
  return (
    ((1 + inputs.useCase.token.retry) * factor) /
    (inputs.general.fx * 1e6) *
    ((tok.input - tok.cached) * model.inputUsd + tok.cached * model.cachedUsd + tok.output * model.outputUsd)
  );
}

/** Cost per run incl. optional routing of a share of steps to a small model (R6). */
export function blendedCostPerRun(inputs: Inputs, modelName: string): number {
  const primary = costPerRun(inputs, findModel(inputs, modelName));
  const r = inputs.method.routing;
  if (!r.enabled || r.smallShare <= 0) return primary;
  const small = costPerRun(inputs, findModel(inputs, r.smallModel));
  const q = clamp01(r.smallShare);
  return (1 - q) * primary + q * small;
}

export function computeTokens(inputs: Inputs): TokenResult {
  const tok = tokensPerRun(inputs);
  return {
    inputPerRun: tok.input,
    cachedPerRun: tok.cached,
    outputPerRun: tok.output,
    totalPerRun: tok.total,
    costPerRunBase: blendedCostPerRun(inputs, inputs.control.baseModel),
    costPerRunSwitch: inputs.control.switchYear > 0 ? blendedCostPerRun(inputs, inputs.control.switchModel) : blendedCostPerRun(inputs, inputs.control.baseModel),
    costPerRunBaseOnly: costPerRun(inputs, findModel(inputs, inputs.control.baseModel)),
  };
}

/** Calc_Timing: monthly flags aggregated to annual shares. */
export function computeTiming(inputs: Inputs, years: number): TimingResult {
  const t = inputs.control.timing;
  const months = years * 12;
  const hc = inputs.method.hypercare;
  const H = Math.max(1, Math.round(hc.months));
  const z = () => new Array(years).fill(0) as number[];
  const r: TimingResult = {
    years,
    buildD: z(), buildC: z(), activeD: z(), activeC: z(), liveD: z(), liveC: z(),
    rampD: z(), rampC: z(), rampIncrD: z(), rampIncrC: z(),
    hcReviewD: z(), hcReviewC: z(), hcSupportD: z(), hcSupportC: z(),
  };
  const bD = z(), bC = z();
  let totBD = 0, totBC = 0;
  for (let m = 1; m <= months; m++) {
    const y = Math.ceil(m / 12) - 1;
    const buildD = m >= t.dGoLive - t.dBuild && m < t.dGoLive ? 1 : 0;
    const activeD = m >= t.dGoLive - t.dBuild ? 1 : 0;
    const liveD = m >= t.dGoLive ? 1 : 0;
    const rampD = liveD ? Math.min(1, (m - t.dGoLive + 1) / Math.max(1, t.dRamp)) : 0;
    const buildC = m >= t.cGoLive - t.cBuild && m < t.cGoLive ? 1 : 0;
    const activeC = m >= t.cGoLive - t.cBuild ? 1 : 0;
    const liveC = m >= t.cGoLive ? 1 : 0;
    const rampC = liveC ? Math.min(1, (m - t.cGoLive + 1) / Math.max(1, t.cRamp)) : 0;
    bD[y] += buildD; bC[y] += buildC; totBD += buildD; totBC += buildC;
    r.activeD[y] += activeD / 12; r.liveD[y] += liveD / 12; r.rampD[y] += rampD / 12;
    r.activeC[y] += activeC / 12; r.liveC[y] += liveC / 12; r.rampC[y] += rampC / 12;
    // R4 hypercare: excess review decays linearly from go-live over H months
    const kD = m - t.dGoLive;
    if (liveD && kD < H) {
      r.hcReviewD[y] += ((1 - kD / H) * rampD) / 12;
      r.hcSupportD[y] += 1 / H;
    }
    const kC = m - t.cGoLive;
    if (liveC && kC < H) {
      r.hcReviewC[y] += ((1 - kC / H) * rampC) / 12;
      r.hcSupportC[y] += 1 / H;
    }
  }
  for (let y = 0; y < years; y++) {
    r.buildD[y] = totBD === 0 ? 0 : bD[y] / totBD;
    r.buildC[y] = totBC === 0 ? 0 : bC[y] / totBC;
    r.rampIncrD[y] = r.rampD[y] - (y > 0 ? r.rampD[y - 1] : 0);
    r.rampIncrC[y] = r.rampC[y] - (y > 0 ? r.rampC[y - 1] : 0);
  }
  return r;
}

/** Allocation share of the central platform, CoE and governance to this use case (R5). */
export function allocationShare(inputs: Inputs): number {
  const a = inputs.method.allocation;
  if (a.method === 'useCases') return 1 / Math.max(1, a.useCases);
  if (a.method === 'volume') {
    const tx = sum(inputs.units.filter((u) => u.inScope && u.name).map((u) => u.transactions));
    return a.platformTransactions > 0 ? Math.min(1, tx / a.platformTransactions) : inputs.platform.allocShareCentral;
  }
  return inputs.platform.allocShareCentral;
}

interface Ctx {
  inputs: Inputs;
  years: number;
  horizon: number;
  timing: TimingResult;
  tokens: TokenResult;
  units: UnitCalc[];
  central: CentralFixed;
  gbsCost: number;
  automation: number;
  score: number;
  /** sum of hypercare review weights within the horizon */
  hcSumD: number;
  hcSumC: number;
}

function computeUnits(inputs: Inputs, timing: TimingResult, tokens: TokenResult, horizon: number) {
  const g = inputs.general;
  const L = inputs.labour;
  const P = inputs.platform;
  const I = inputs.integration;
  const R = inputs.runTeam;
  const T = inputs.tokenLevers;
  const MS = inputs.modelSwitch;
  const C = inputs.control;
  const U = inputs.useCase;
  const M = inputs.method;
  const dayC = inputs.itRates.dayRateCentral;
  const itFte = inputs.itRates.itFteCost;
  const gbsCost = locationCost(inputs, C.gbsHub); // Control!C9
  const a = automationRate(inputs);
  const score = centralisabilityScore(inputs);
  const gate = score >= inputs.decision.gateThreshold; // Decision_Rules!F9
  const headcount = L.method === 'Headcount steps';
  const allocShare = allocationShare(inputs);
  const hcOn = M.hypercare.enabled;
  const excessReview = hcOn ? Math.max(0, M.hypercare.initialReviewRate - U.reviewRate) : 0;
  const hcSumD = sum(timing.hcReviewD.slice(0, horizon));
  const hcSumC = sum(timing.hcReviewC.slice(0, horizon));
  const s = M.hitlLocalShare;
  const refinedPeople = M.relocationPeopleCost === 'refined';

  const units: UnitCalc[] = inputs.units.map((u) => {
    const active = u.inScope && u.name.trim() !== ''; // D
    const centralisable = active && gate && !u.blocker; // F
    const G = active ? u.fte || 0 : 0;
    const H = active ? u.transactions || 0 : 0;
    const Iv = active ? Math.max(1, u.variants || 0) : 0;
    const J = active ? u.systems || 0 : 0;
    const K = u.standardisation === 'Low' ? I.stdFactorLow : u.standardisation === 'Medium' ? I.stdFactorMedium : I.stdFactorHigh;
    const Lr = u.dayRateLocal || 0;
    const Mc = locationCost(inputs, u.laborLocation);
    const isLocal = active && u.execution === 'Local';
    const N = isLocal ? 1 : 0;
    const O = active && (u.execution === 'GBS' || centralisable) ? 1 : 0;
    const Pr = H * U.runsPerTransaction;

    // ---- local (decentral) option: columns Q..AJ
    const Q = clamp01(a + C.upliftDecentral);
    const Rh = (H * Q * U.reviewRate * U.reviewMinutes) / 60 / L.productiveHours;
    const S = G * (1 - Q) + Rh;
    const Tr = N * (headcount
      ? roundDown(Math.max(0, G - Math.max(S * (1 + L.buffer), L.minTeamLocal)) / L.step) * L.step
      : Math.max(0, G - S * (1 + L.buffer)) * L.realisationRate);
    const Us = Tr * Mc;
    const V = N * Pr * (1 + (C.residency ? T.residencySurcharge : 0)) * (1 - (C.optimisation ? T.optimLocal : 0)) * (1 - (C.discounts ? T.discountLocal : 0));
    const W = N * (u.platformExists ? 0 : P.setupLocalPt * Lr * P.allocShareLocal);
    const X = N * U.buildPt * (1 + (Iv - 1) * U.extraVariantShare) * (1 - (u.pilot ? I.pilotDiscount : 0)) * Lr;
    const Y = N * J * I.connectorPt * K * Lr;
    const Z = N * U.evalLocalPt * Iv * Lr;
    const AA = N * U.changePt * Lr;
    const AB = Tr * Mc * L.restructuringMonths / 12;
    const AC = N * P.runLocal * P.allocShareLocal;
    const AD = Y * I.maintenanceShare;
    const AE = N * R.releasesPerYear * R.reevalLocalPt * Iv * Lr;
    const AF = N * R.runTeamLocal * itFte;
    const AG = N * R.governanceLocal * itFte;
    const AH = N * MS.effortLocalPt * Iv * Lr;
    const hcReviewCostD = N * excessReview * H * Q * U.reviewMinutes / 60 / L.productiveHours * Mc;
    const hcSupportCostD = hcOn ? N * M.hypercare.supportPtLocal * Lr : 0;
    const otHypercareD = hcReviewCostD * hcSumD + hcSupportCostD;
    const AI = W + X + Y + Z + AA + AB + otHypercareD;
    const AJ = AC + AD + AE + AF + AG;

    // ---- GBS (central) option: columns AK..BE
    const AL = clamp01(a + C.upliftCentral);
    const AM = (H * AL * U.reviewRate * U.reviewMinutes) / 60 / L.productiveHours;
    const hL = isLocal && O ? Math.min(G, s * AM) : 0; // Retained staffing cannot make relocated FTE negative.
    const relocated = isLocal && O ? G - hL : 0;
    const AK = u.execution === 'GBS' ? G : (G - hL) * L.gbsFactor;
    const AN = G * (u.execution === 'GBS' ? 1 : L.gbsFactor) * (1 - AL) + AM * (1 - (isLocal ? s : 0));
    const AO = O * Math.max(0, AK - AN * (1 + L.buffer)) * (headcount ? 1 : L.realisationRate);
    const AP = AO * gbsCost;
    const AQ = O * Pr * (1 + (C.residency ? T.residencySurcharge : 0)) * (1 - (C.optimisation ? T.optimCentral : 0)) * (1 - (C.discounts ? T.discountCentral : 0));
    const AR = O * U.buildPt * I.localisationShare * dayC;
    const AS = O * J * I.configShare * I.connectorPt * K * dayC;
    const AT = O * U.evalLocalisationPt * dayC;
    const AU = O * U.changePt * (1 + I.coordinationUplift) * dayC;
    const AV = O * (isLocal ? Iv * U.standardisationPt * dayC : 0);
    const reloc = isLocal && C.relocation;
    const AW = O * (reloc ? relocated * L.transitionCostPerFte : 0);
    const AX = O * (refinedPeople && reloc
      ? relocated * Mc * L.restructuringMonths / 12
      : AO * gbsCost * L.restructuringMonths / 12);
    const AY = AS * I.maintenanceShare;
    const AZ = O * R.releasesPerYear * R.reevalPerServedUnitPt * dayC;
    const BA = O * R.perServedUnit * itFte;
    const BB = O * (reloc ? relocated * Mc - AK * gbsCost : 0);
    const BC = O * MS.effortPerServedUnitPt * dayC;
    const reviewCostC = isLocal ? s * Mc + (1 - s) * gbsCost : gbsCost;
    const hcReviewCostC = O * excessReview * H * AL * U.reviewMinutes / 60 / L.productiveHours * reviewCostC;
    const hcSupportCostC = hcOn ? O * M.hypercare.supportPtPerServedUnit * dayC : 0;
    const otHypercareC = hcReviewCostC * hcSumC + hcSupportCostC;
    const BD = AR + AS + AT + AU + AV + AW + AX + otHypercareC;
    const BE = AY + AZ + BA;
    const BF = V * tokens.costPerRunBase;
    const BG = AQ * tokens.costPerRunBase;

    const calc: UnitCalc & { _hc: { rD: number; sD: number; rC: number; sC: number } } = {
      unit: u,
      active,
      centralisable,
      localPossible: N === 1,
      gbsPossible: O === 1,
      fullCostToday: Mc,
      stdFactor: K,
      runs: Pr,
      automationD: Q,
      hitlD: Rh,
      fteNeededD: S,
      releasableD: Tr,
      savingsD: Us,
      tokenRunsD: V,
      otPlatformD: W,
      otBuildD: X,
      otIntegrationD: Y,
      otEvalD: Z,
      otChangeD: AA,
      otRestructD: AB,
      otHypercareD,
      rcPlatformD: AC,
      rcMaintD: AD,
      rcReevalD: AE,
      rcRunTeamD: AF,
      rcGovD: AG,
      switchD: AH,
      totalOtD: AI,
      totalRcD: AJ,
      tokenCostD: BF,
      hitlLocalRetained: hL,
      relocatedFte: relocated,
      fteInGbs: AK,
      automationC: AL,
      hitlC: AM,
      fteNeededC: AN,
      freedC: AO,
      savingsC: AP,
      tokenRunsC: AQ,
      otLocalisationC: AR,
      otIntegrationC: AS,
      otEvalC: AT,
      otChangeC: AU,
      otStandardisationC: AV,
      otTransitionC: AW,
      otRestructC: AX,
      otHypercareC,
      rcMaintC: AY,
      rcReevalC: AZ,
      rcRunTeamC: BA,
      arbitrageC: BB,
      switchC: BC,
      totalOtC: BD,
      totalRcC: BE,
      tokenCostC: BG,
      allocOt: 0,
      allocRc: 0,
      npvLocal: null,
      npvGbs: null,
      assignment: { decentral: 'None', central: 'None', hybrid: 'None' },
      _hc: { rD: hcReviewCostD, sD: hcSupportCostD, rC: hcReviewCostC, sC: hcSupportCostC },
    };
    return calc;
  });

  // ---- central fixed costs: Calc_Units!E29:E47
  const hcCentral = hcOn ? M.hypercare.supportPtCentral * dayC : 0;
  const platformSetup = P.setupCentralPt * dayC * allocShare;
  const agentBuild = U.buildPt * I.reuseUplift * dayC;
  const connectors = U.connectorsGbs * I.connectorPt * I.stdFactorGbs * I.reuseUplift * dayC;
  const evaluation = U.evalCentralPt * dayC;
  const coe = U.coeEnablementPt * dayC;
  const platformRun = P.runCentral * allocShare;
  const integrationMaint = connectors * I.maintenanceShare;
  const reeval = R.releasesPerYear * R.reevalCentralPt * dayC;
  const runTeam = (R.coeBase * allocShare + R.dedicated) * itFte;
  const governance = R.governanceCentral * allocShare * itFte;
  const annuity = g.wacc === 0 ? horizon : (1 - Math.pow(1 + g.wacc, -horizon)) / g.wacc;
  const unitsCentralInCentral = units.filter((x) => x.active && x.gbsPossible).length; // E45
  const unitsInGbsToday = units.filter((x) => x.active && x.unit.execution === 'GBS').length; // E46
  const central: CentralFixed = {
    platformSetup,
    agentBuild,
    connectors,
    evaluation,
    coe,
    hypercareSupport: hcCentral,
    totalOt: platformSetup + agentBuild + connectors + evaluation + coe + hcCentral,
    platformRun,
    integrationMaint,
    reeval,
    runTeam,
    governance,
    totalRc: platformRun + integrationMaint + reeval + runTeam + governance,
    modelSwitch: MS.effortCentralPt * dayC,
    groupGovDecentral: R.groupGovernanceDecentral * allocShare * itFte,
    unitsCentralInCentral,
    unitsInGbsToday,
    annuity,
    allocShare,
  };

  // ---- indicative unit NPVs and assignments: BH..BP
  const allocate = C.allocateCentralFixed === 'Yes' || (C.allocateCentralFixed === 'Auto' && unitsInGbsToday === 0);
  const mult = C.mult;
  for (const x of units) {
    if (x.gbsPossible && allocate && unitsCentralInCentral > 0) {
      x.allocOt = central.totalOt / unitsCentralInCentral;
      x.allocRc = central.totalRc / unitsCentralInCentral;
    }
    x.npvLocal = x.localPossible
      ? -x.totalOtD * mult.oneTime + (x.savingsD * mult.benefits - x.totalRcD * mult.recurring - x.tokenCostD * mult.tokens) * annuity
      : null;
    x.npvGbs = x.gbsPossible
      ? -(x.totalOtC + x.allocOt) * mult.oneTime + ((x.savingsC + x.arbitrageC) * mult.benefits - (x.totalRcC + x.allocRc) * mult.recurring - x.tokenCostC * mult.tokens) * annuity
      : null;
    const BL = x.npvLocal ?? NEG;
    const BM = x.npvGbs ?? NEG;
    const none: Assignment = 'None';
    if (!x.active) {
      x.assignment = { decentral: none, central: none, hybrid: none };
      continue;
    }
    const isGbs = x.unit.execution === 'GBS';
    let hybrid: Assignment;
    if (isGbs) hybrid = 'Central';
    else if (!x.gbsPossible) hybrid = C.hybridExcludeNegative && BL < 0 ? 'None' : 'Local';
    else if (x.unit.hybridOverride === 'Central') hybrid = 'Central';
    else if (x.unit.hybridOverride === 'Decentral') hybrid = 'Local';
    else if (C.hybridExcludeNegative && Math.max(BL, BM) < 0) hybrid = 'None';
    else hybrid = BM - BL > C.hybridMinAdvantage ? 'Central' : 'Local';
    x.assignment = {
      decentral: isGbs ? 'Central' : 'Local',
      central: x.gbsPossible ? 'Central' : 'Local',
      hybrid,
    };
  }
  return { units, central, gbsCost, automation: a, score, hcSumD, hcSumC };
}

const LINE_KEYS: LineKey[] = [
  'benLocalFte', 'benPoolFte', 'benArbitrage', 'benCustom',
  'otPlatform', 'otBuild', 'otIntegration', 'otEval', 'otChange', 'otStdTransition', 'otRestructuring', 'otHypercare', 'otModelSwitch', 'otCustom',
  'rcTokens', 'rcPlatform', 'rcMaint', 'rcReeval', 'rcRunTeam', 'rcGovernance', 'rcCustom',
];

export const LINE_LABEL: Record<LineKey, string> = {
  benLocalFte: 'FTE savings, local units',
  benPoolFte: 'FTE savings, GBS pool',
  benArbitrage: 'Wage arbitrage from relocation',
  benCustom: 'Additional benefits (custom)',
  otPlatform: 'Platform setup',
  otBuild: 'Agent build and localisation',
  otIntegration: 'Integration',
  otEval: 'Evaluation and testing',
  otChange: 'Change and enablement',
  otStdTransition: 'Process standardisation and transition',
  otRestructuring: 'Restructuring / severance',
  otHypercare: 'Hypercare and roll-out',
  otModelSwitch: 'Model switch',
  otCustom: 'Additional one-time costs (custom)',
  rcTokens: 'Tokens (LLM consumption)',
  rcPlatform: 'Platform run',
  rcMaint: 'Integration maintenance',
  rcReeval: 'Model re-evaluation',
  rcRunTeam: 'Run team',
  rcGovernance: 'Governance and FinOps',
  rcCustom: 'Additional recurring costs (custom)',
};

/** Calc_Custom: one custom line in one scenario and year. */
function customValue(
  inputs: Inputs,
  scenarioLabel: string,
  type: string,
  y: number,
  basis: { local: number; central: number; tx: number; fte: number },
): number {
  let total = 0;
  for (const c of inputs.custom) {
    if (!c.description || !c.amount || c.type !== type) continue;
    if (!(c.scenario === 'All scenarios' || c.scenario === scenarioLabel)) continue;
    const start = Math.max(1, c.startYear || 0);
    const inWindow = c.type === 'One-time cost' ? y === start : y >= start && y <= (c.endYear ? c.endYear : 99);
    if (!inWindow || y > inputs.general.horizon) continue;
    const b =
      c.basis === 'Fixed' ? 1
        : c.basis === 'Per local unit' ? basis.local
          : c.basis === 'Per central unit' ? basis.central
            : c.basis === 'Per transaction' ? basis.tx * Math.pow(1 + inputs.general.volumeGrowth, y - 1)
              : c.basis === 'Per FTE in scope' ? basis.fte : 0;
    total += c.amount * b * (c.escalate ? Math.pow(1 + inputs.general.itGrowth, y - 1) : 1);
  }
  return total;
}

/** Excel IRR on the annual cash flows (first value = period 0). Returns null if no solution. */
export function irr(cf: number[]): number | null {
  const hasPos = cf.some((v) => v > 0);
  const hasNeg = cf.some((v) => v < 0);
  if (!hasPos || !hasNeg) return null;
  const npvAt = (r: number) => cf.reduce((s, v, t) => s + v / Math.pow(1 + r, t), 0);
  let lo = -0.9999, hi = 10;
  let flo = npvAt(lo), fhi = npvAt(hi);
  if (flo * fhi > 0) {
    // try Newton from 10 %
    let r = 0.1;
    for (let i = 0; i < 100; i++) {
      const f = npvAt(r);
      const d = cf.reduce((s, v, t) => s - (t * v) / Math.pow(1 + r, t + 1), 0);
      if (Math.abs(d) < 1e-12) break;
      const nr = r - f / d;
      if (!isFinite(nr)) break;
      if (Math.abs(nr - r) < 1e-12) return nr;
      r = nr;
    }
    return Math.abs(npvAt(r)) < 1e-6 ? r : null;
  }
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fm = npvAt(mid);
    if (Math.abs(fm) < 1e-9 || hi - lo < 1e-14) return mid;
    if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}

/** Calc_Scenarios: one scenario block for a given unit assignment. */
export function computeScenario(ctx: Ctx, key: ScenarioKey, assign: Assignment[]): ScenarioResult {
  const { inputs, years, timing: tm, units, central: E, gbsCost: C9 } = ctx;
  const g = inputs.general;
  const L = inputs.labour;
  const C = inputs.control;
  const mult = C.mult;
  const M = inputs.method;
  const headcount = L.method === 'Headcount steps';
  const pick = (k: Assignment) => units.filter((_, i) => assign[i] === k);
  const loc = pick('Local');
  const cen = pick('Central');
  const S = (arr: UnitCalc[], f: (u: UnitCalc) => number) => sum(arr.map(f));

  const unitsLocal = loc.length; // C30
  const unitsCentral = cen.length; // C31
  const cF = unitsCentral > 0 ? 1 : 0; // C32
  const lF = unitsLocal > 0 ? 1 : 0; // C33
  const served = units.filter((_, i) => assign[i] !== 'None');
  const transactions = S(served, (u) => (u.active ? u.unit.transactions : 0)); // C34
  const baselineFte = S(served, (u) => (u.active ? u.unit.fte : 0)); // C35
  const poolBase = S(cen, (u) => u.fteInGbs); // C36
  const poolNeed = S(cen, (u) => u.fteNeededC); // C37
  const poolMinStaff = unitsCentral === 0 ? 0 : Math.max(poolNeed * (1 + L.buffer), L.minTeamGbs); // C38
  const poolReleased = unitsCentral === 0 ? 0 : headcount
    ? roundDown(Math.max(0, poolBase - poolMinStaff) / L.step) * L.step
    : Math.max(0, poolBase - poolNeed * (1 + L.buffer)) * L.realisationRate; // C39
  const localReleased = S(loc, (u) => u.releasableD); // C40
  const staffingGap = Math.max(0, (headcount ? poolMinStaff : poolNeed * (1 + L.buffer)) - poolBase)
    + S(loc, u => Math.max(0, Math.max(u.fteNeededD * (1 + L.buffer), headcount ? L.minTeamLocal : 0) - u.unit.fte));
  const poolExistingBase = S(cen.filter((u) => u.unit.execution === 'GBS'), (u) => u.fteInGbs);
  const staffAfter = poolBase - poolReleased;
  const gbsLayoffs = Math.max(0, poolExistingBase - staffAfter);
  const gbsHires = Math.max(0, staffAfter - poolExistingBase);
  const refinedRestructuring = M.relocationPeopleCost === 'refined' && C.relocation;
  const relocSeverance = S(cen.filter((u) => u.unit.execution === 'Local'), (u) => u.relocatedFte * u.fullCostToday * L.restructuringMonths / 12);

  const sumL = (f: (u: UnitCalc) => number) => S(loc, f);
  const sumC = (f: (u: UnitCalc) => number) => S(cen, f);
  const hc = (u: UnitCalc) => (u as UnitCalc & { _hc: { rD: number; sD: number; rC: number; sC: number } })._hc;

  const lines = Object.fromEntries(LINE_KEYS.map((k) => [k, new Array(years).fill(0)])) as Record<LineKey, number[]>;
  const label = SCENARIO_LABEL[key];
  const yearsArr: number[] = [];
  const discount: number[] = [];

  for (let i = 0; i < years; i++) {
    const y = i + 1;
    yearsArr.push(g.startYear + i);
    const f = y <= g.horizon ? 1 : 0;
    const disc = f / Math.pow(1 + g.wacc, y);
    discount.push(disc);
    const wage = Math.pow(1 + g.wageGrowth, y - 1);
    const it = Math.pow(1 + g.itGrowth, y - 1);
    const vol = Math.pow(1 + g.volumeGrowth, y - 1);
    const tokIdx = Math.pow(1 - g.tokenPriceDecline, y - 1);
    const sw = C.switchYear > 0 && y === C.switchYear ? 1 : 0;
    const newActive = C.switchYear > 0 && y >= C.switchYear;
    const cpr = newActive ? ctx.tokens.costPerRunSwitch : ctx.tokens.costPerRunBase;
    const bD = tm.buildD[i], bC = tm.buildC[i];
    const aD = tm.activeD[i], aC = tm.activeC[i];
    const lD = tm.liveD[i], lC = tm.liveC[i];
    const custBasis = { local: unitsLocal, central: unitsCentral, tx: transactions, fte: baselineFte };

    lines.benLocalFte[i] = sumL((u) => u.savingsD) * tm.rampD[i] * wage * f * mult.benefits;
    lines.benPoolFte[i] = poolReleased * C9 * tm.rampC[i] * wage * f * mult.benefits;
    lines.benArbitrage[i] = sumC((u) => u.arbitrageC) * lC * wage * f * mult.benefits;
    lines.benCustom[i] = customValue(inputs, label, 'Benefit', y, custBasis);

    const ot = it * f * mult.oneTime;
    lines.otPlatform[i] = (sumL((u) => u.otPlatformD) * bD + cF * E.platformSetup * bC) * ot;
    lines.otBuild[i] = (sumL((u) => u.otBuildD) * bD + (cF * E.agentBuild + sumC((u) => u.otLocalisationC)) * bC) * ot;
    lines.otIntegration[i] = (sumL((u) => u.otIntegrationD) * bD + (cF * E.connectors + sumC((u) => u.otIntegrationC)) * bC) * ot;
    lines.otEval[i] = (sumL((u) => u.otEvalD) * bD + (cF * E.evaluation + sumC((u) => u.otEvalC)) * bC) * ot;
    lines.otChange[i] = (sumL((u) => u.otChangeD) * bD + (cF * (E.coe) + sumC((u) => u.otChangeC)) * bC) * ot;
    lines.otStdTransition[i] = (sumC((u) => u.otStandardisationC) + sumC((u) => u.otTransitionC)) * bC * ot;
    const restructC = refinedRestructuring
      ? relocSeverance + gbsLayoffs * C9 * L.restructuringMonths / 12
      : poolReleased * C9 * L.restructuringMonths / 12;
    lines.otRestructuring[i] = (sumL((u) => u.otRestructD) * tm.rampIncrD[i] + restructC * tm.rampIncrC[i]) * wage * f * mult.oneTime;
    lines.otHypercare[i] =
      (sumL((u) => hc(u).rD) * tm.hcReviewD[i] + sumC((u) => hc(u).rC) * tm.hcReviewC[i]) * wage * vol * f * mult.oneTime +
      (sumL((u) => hc(u).sD) * tm.hcSupportD[i] + (sumC((u) => hc(u).sC) + cF * E.hypercareSupport) * tm.hcSupportC[i]) * ot;
    lines.otModelSwitch[i] = sw * (sumL((u) => u.switchD) + cF * E.modelSwitch + sumC((u) => u.switchC)) * ot;
    lines.otCustom[i] = customValue(inputs, label, 'One-time cost', y, custBasis);

    const rc = it * f * mult.recurring;
    lines.rcTokens[i] =
      (sumL((u) => u.tokenRunsD) * lD + sumC((u) => u.tokenRunsC) * lC) * vol * tokIdx *
      (cpr + sw * inputs.modelSwitch.parallelRunMonths / 12 * ctx.tokens.costPerRunBase) * f * mult.tokens;
    lines.rcPlatform[i] = (sumL((u) => u.rcPlatformD) * aD + cF * E.platformRun * aC) * rc;
    lines.rcMaint[i] = (sumL((u) => u.rcMaintD) * lD + (cF * E.integrationMaint + sumC((u) => u.rcMaintC)) * lC) * rc;
    lines.rcReeval[i] = (sumL((u) => u.rcReevalD) * lD + (cF * E.reeval + sumC((u) => u.rcReevalC)) * lC) * rc;
    lines.rcRunTeam[i] = (sumL((u) => u.rcRunTeamD) * aD + (cF * E.runTeam + sumC((u) => u.rcRunTeamC)) * aC) * rc;
    lines.rcGovernance[i] = ((sumL((u) => u.rcGovD) + lF * E.groupGovDecentral) * aD + cF * E.governance * aC) * rc;
    lines.rcCustom[i] = customValue(inputs, label, 'Recurring cost', y, custBasis);
  }

  const col = (keys: LineKey[]) => yearsArr.map((_, i) => sum(keys.map((k) => lines[k][i])));
  const benefits = col(['benLocalFte', 'benPoolFte', 'benArbitrage', 'benCustom']);
  const oneTime = col(['otPlatform', 'otBuild', 'otIntegration', 'otEval', 'otChange', 'otStdTransition', 'otRestructuring', 'otHypercare', 'otModelSwitch', 'otCustom']);
  const recurring = col(['rcTokens', 'rcPlatform', 'rcMaint', 'rcReeval', 'rcRunTeam', 'rcGovernance', 'rcCustom']);
  const cashFlow = benefits.map((b, i) => b - oneTime[i] - recurring[i]);
  const pv = cashFlow.map((c, i) => c * discount[i]);
  const cumulative: number[] = [];
  const cumulativePv: number[] = [];
  cashFlow.forEach((c, i) => {
    cumulative.push(c + (i > 0 ? cumulative[i - 1] : 0));
    cumulativePv.push(pv[i] + (i > 0 ? cumulativePv[i - 1] : 0));
  });
  // payback helper (row 74)
  const helpers: number[] = [];
  for (let i = 0; i < years; i++) {
    const y = i + 1;
    if (cashFlow[i] === 0 || y > g.horizon) continue;
    const prev = i === 0 ? -1e-9 : cumulative[i - 1];
    if (prev < 0 && cumulative[i] >= 0) helpers.push((y - 1) * 12 + (12 * -prev) / cashFlow[i]);
  }
  const pb = helpers.length ? Math.min(...helpers) : null;
  const payback = pb === null ? 999 : Math.max(1, Math.ceil(pb - 1e-9));
  // P&L view (rows 76 to 79)
  const expensed = oneTime.map((v) => v * (1 - g.capitalisedShare));
  const capitalised = oneTime.map((v) => v * g.capitalisedShare);
  const D = Math.max(1, g.depreciationYears);
  const depreciation = yearsArr.map((_, i) => {
    const y = i + 1;
    if (y > g.horizon) return 0;
    let s = 0;
    for (let j = 0; j < years; j++) if (j + 1 >= y - D + 1 && j + 1 <= y) s += capitalised[j];
    return s / D;
  });
  const ebit = benefits.map((b, i) => b - recurring[i] - expensed[i] - depreciation[i]);

  const h = Math.min(g.horizon, years) - 1;
  const totBen = sum(benefits), totOt = sum(oneTime), totRc = sum(recurring);
  const kpis: Record<KpiKey, number | null> = {
    npv: sum(pv),
    irr: irr(cashFlow),
    roi: totOt + totRc === 0 ? 0 : (totBen - totOt - totRc) / (totOt + totRc),
    payback,
    oneTime: totOt,
    benefitsRunRate: benefits[h],
    recurringRunRate: recurring[h],
    netRunRate: benefits[h] - recurring[h],
    ebitRunRate: ebit[h],
    cumulativePL: sum(ebit),
    releasedFte: poolReleased + localReleased,
    tokenShareBenefits: benefits[h] ? lines.rcTokens[h] / benefits[h] : 0,
    tokenShareRecurring: recurring[h] ? lines.rcTokens[h] / recurring[h] : 0,
    runCostPerTx: transactions ? recurring[h] / (transactions * Math.pow(1 + g.volumeGrowth, h)) : 0,
    centralisability: ctx.score,
    unitsGbs: unitsCentral,
    unitsLocal,
  };

  return {
    key,
    staffingGap,
    unitsLocal,
    unitsCentral,
    centralFlag: cF,
    localFlag: lF,
    transactions,
    baselineFte,
    poolBase,
    poolExistingBase,
    poolNeed,
    poolMinStaff,
    poolReleased,
    gbsLayoffs,
    gbsHires,
    localReleased,
    releasedFte: poolReleased + localReleased,
    years: yearsArr,
    lines,
    benefits,
    oneTime,
    recurring,
    cashFlow,
    discount,
    pv,
    cumulative,
    cumulativePv,
    expensed,
    capitalised,
    depreciation,
    ebit,
    kpis,
  };
}

export const KPI_LABEL: Record<KpiKey, string> = {
  npv: 'NPV (EUR)',
  irr: 'IRR',
  roi: 'ROI over horizon',
  payback: 'Payback (months)',
  oneTime: 'One-time costs (EUR)',
  benefitsRunRate: 'Benefits run-rate (EUR p.a.)',
  recurringRunRate: 'Recurring costs run-rate (EUR p.a.)',
  netRunRate: 'Net run-rate (EUR p.a.)',
  ebitRunRate: 'EBIT effect run-rate (EUR p.a.)',
  cumulativePL: 'Cumulative P&L effect (EUR)',
  releasedFte: 'Released FTE (steady state)',
  tokenShareBenefits: 'Token cost share of benefits',
  tokenShareRecurring: 'Token cost share of recurring costs',
  runCostPerTx: 'Run cost per transaction (EUR)',
  centralisability: 'Centralisability score (1-5)',
  unitsGbs: 'Units served from GBS',
  unitsLocal: 'Units served locally',
};

/** Decision_Rules */
export function computeDecision(inputs: Inputs, sc: Record<ScenarioKey, ScenarioResult>, score: number): DecisionResult {
  const d = inputs.decision;
  const commonBlockers: string[]=[];
  const inspectModel=(name:string,simple=false)=>{
    const m=findModel(inputs,name);
    if (!m) {commonBlockers.push(`Selected model ${name} is missing.`);return;}
    if (!m.approved) commonBlockers.push(`${name} is not approved in the case catalog.`);
    const req=simple?inputs.useCase.requirementsSimple:inputs.useCase.requirements;
    const gaps=CAPABILITY_KEYS.filter(k=>m.caps[k]<req[k]);
    if(gaps.length) commonBlockers.push(`${name}: assumed capability gap in ${gaps.map(k=>CAPABILITY_LABEL[k]).join(', ')}.`);
  };
  inspectModel(inputs.control.baseModel);
  if(inputs.control.switchYear>0&&inputs.control.switchYear<=inputs.general.horizon) inspectModel(inputs.control.switchModel);
  if(inputs.method.routing.enabled&&inputs.method.routing.smallShare>0) inspectModel(inputs.method.routing.smallModel,true);
  if(!inputs.units.some(u=>u.inScope&&u.name.trim())) commonBlockers.push('No operating units are in scope.');
  const blockers=Object.fromEntries(SCENARIOS.map(k=>[k,[...commonBlockers,
    ...(sc[k].staffingGap>1e-6?[`${sc[k].staffingGap.toFixed(1)} additional FTE would be needed. Revise staffing / review assumptions; incremental hiring costs are not modelled.`]:[]),
    ...(k==='hybrid'&&!d.considerHybrid?['Hybrid is excluded from the recommendation.']:[]),
  ]])) as Record<ScenarioKey,string[]>;
  const rules: RuleResult[] = d.rules.map((rule) => {
    const values = { decentral: sc.decentral.kpis[rule.kpi], central: sc.central.kpis[rule.kpi], hybrid: sc.hybrid.kpis[rule.kpi] };
    const status = {} as RuleResult['status'];
    for (const k of SCENARIOS) {
      if (!rule.active) status[k] = '–';
      else if (rule.appliesTo === 'Central and hybrid only' && k === 'decentral') status[k] = '–';
      else {
        const v = values[k];
        if (v === null || !isFinite(v)) status[k] = 'Fail';
        else status[k] = (rule.operator === '>=' ? v >= rule.threshold : v <= rule.threshold) ? 'Pass' : 'Fail';
      }
    }
    return { rule, values, status };
  });
  const eligible = Object.fromEntries(SCENARIOS.map((k) => [k, blockers[k].length===0 && rules.every((r) => r.status[k] !== 'Fail')])) as Record<ScenarioKey, boolean>;
  const J: Record<ScenarioKey, number> = {
    decentral: eligible.decentral ? (sc.decentral.kpis.npv ?? NEG) : NEG,
    central: eligible.central ? (sc.central.kpis.npv ?? NEG) : NEG,
    hybrid: eligible.hybrid && d.considerHybrid ? (sc.hybrid.kpis.npv ?? NEG) : NEG,
  };
  const max = Math.max(J.decentral, J.central, J.hybrid);
  const best: ScenarioKey | 'none' = max <= NEG ? 'none' : max === J.decentral ? 'decentral' : max === J.central ? 'central' : 'hybrid';
  let recommended = best;
  let preferenceApplied = false;
  if (best !== 'none' && best !== 'decentral' && eligible.decentral && max - (sc.decentral.kpis.npv ?? 0) < d.minAdvantage) {
    recommended = 'decentral';
    preferenceApplied = true;
  }
  const recommendedNpv = recommended === 'none' ? 0 : sc[recommended].kpis.npv ?? 0;
  const recommendedPayback = recommended === 'none' ? 999 : sc[recommended].kpis.payback ?? 999;
  const fmt = (v: number) => Math.round(v).toLocaleString('en-US');
  const text = recommended === 'none'
    ? 'No scenario meets all decision rules and feasibility checks. Review the blockers below before proceeding.'
    : `The ${SCENARIO_LABEL[recommended].toLowerCase()} operating model is preferred for ${inputs.useCase.name} under the active rules. NPV ${fmt(recommendedNpv)} EUR, estimated payback ${recommendedPayback === 999 ? 'beyond the horizon' : `after ${recommendedPayback} months`}. Validate the assumptions before implementation.`;
  return {
    gatePassed: score >= d.gateThreshold,
    blockers,
    rules,
    eligible,
    best,
    recommended,
    recommendedNpv,
    recommendedPayback,
    text,
    preferenceApplied,
  };
}

export function validate(inputs: Inputs): string[] {
  const w: string[] = [];
  if (!inputs.units.some(u=>u.inScope && u.name.trim())) w.push('No operating units are in scope. Add or activate a unit to build a case.');
  const checkModel = (name: string, simple = false) => {
    const m = findModel(inputs,name); if (!m) return;
    if (!m.approved) w.push(`${name} is not approved in this case. Financial results are illustrative only.`);
    const req = simple ? inputs.useCase.requirementsSimple : inputs.useCase.requirements;
    const missing = CAPABILITY_KEYS.filter(k=>m.caps[k]<req[k]);
    if (missing.length) w.push(`${name} is below the assumed requirement for ${missing.map(k=>CAPABILITY_LABEL[k]).join(', ')}. Validate capability before implementation.`);
  };
  checkModel(inputs.control.baseModel);
  if (inputs.control.switchYear>0) checkModel(inputs.control.switchModel);
  if (inputs.method.routing.enabled) checkModel(inputs.method.routing.smallModel,true);
  if (inputs.method.routing.enabled && inputs.control.optimisation) w.push('Routing and token optimisation are both enabled. The optimisation reduction must exclude savings already attributed to routing.');
  if (inputs.control.switchYear>inputs.general.horizon) w.push('The selected model switch is outside the evaluation horizon.');
  if (!inputs.qualitative.criteria.some(c=>c.weight>0)) w.push('All qualitative weights are zero. A neutral score of 3 is shown; there is no qualitative assessment.');
  const ts = sum(inputs.useCase.steps.map((s) => s.timeShare || 0));
  if (Math.abs(ts - 1) > 1e-6) w.push(`Time shares of the process steps add up to ${(ts * 100).toFixed(1)} % instead of 100 %.`);
  const cw = sum(inputs.useCase.criteria.map((c) => c.weight));
  if (Math.abs(cw - 1) > 1e-6) w.push(`Centralisability weights add up to ${(cw * 100).toFixed(0)} % (normalised in the score).`);
  if (!inputs.locations.some((l) => l.name === inputs.control.gbsHub)) w.push(`GBS hub location "${inputs.control.gbsHub}" not found in the location table.`);
  for (const u of inputs.units) {
    if (u.inScope && !inputs.locations.some((l) => l.name === u.laborLocation)) w.push(`${u.name}: labour cost location "${u.laborLocation}" not found (cost = 0).`);
  }
  if (!findModel(inputs, inputs.control.baseModel)) w.push(`Base model "${inputs.control.baseModel}" not found in the LLM table.`);
  if (inputs.control.switchYear > 0 && !findModel(inputs, inputs.control.switchModel)) w.push(`Switch model "${inputs.control.switchModel}" not found in the LLM table.`);
  if (inputs.method.routing.enabled && !findModel(inputs, inputs.method.routing.smallModel)) w.push(`Routing model "${inputs.method.routing.smallModel}" not found in the LLM table.`);
  if (inputs.general.horizon < 1 || inputs.general.horizon > 15) w.push('Horizon should be between 1 and 15 years.');
  if (inputs.control.timing.cGoLive > inputs.general.horizon * 12 || inputs.control.timing.dGoLive > inputs.general.horizon * 12)
    w.push('A go-live month lies beyond the horizon.');
  return w;
}

export function buildContext(inputs: Inputs): Ctx {
  const horizon = Math.max(1, Math.round(inputs.general.horizon));
  const years = Math.max(7, horizon); // the workbook always carries 7 annual columns
  const timing = computeTiming(inputs, years);
  const tokens = computeTokens(inputs);
  const u = computeUnits(inputs, timing, tokens, horizon);
  return { inputs, years, horizon, timing, tokens, units: u.units, central: u.central, gbsCost: u.gbsCost, automation: u.automation, score: u.score, hcSumD: u.hcSumD, hcSumC: u.hcSumC };
}

export type { Ctx };

export function runModel(inputs: Inputs): ModelResult {
  const ctx = buildContext(inputs);
  const scenarios = Object.fromEntries(
    SCENARIOS.map((k) => [k, computeScenario(ctx, k, ctx.units.map((u) => u.assignment[k]))]),
  ) as Record<ScenarioKey, ScenarioResult>;
  const decision = computeDecision(inputs, scenarios, ctx.score);
  return {
    tokens: ctx.tokens,
    timing: ctx.timing,
    units: ctx.units,
    central: ctx.central,
    scenarios,
    decision,
    automationRate: ctx.automation,
    centralisabilityScore: ctx.score,
    gbsCost: ctx.gbsCost,
    totalRuns: sum(ctx.units.map((u) => (u.active ? u.runs : 0))),
    warnings: validate(inputs),
  };
}
