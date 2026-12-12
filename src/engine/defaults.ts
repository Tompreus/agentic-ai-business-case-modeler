import type { Inputs, LlmModel, ModelClass, Unit, Capabilities } from './types';

/**
 * Reference case = Excel model "Agentic_AI_Business_Case_Modeler_v0.2.xlsx"
 * (Invoice-to-Pay, 7 units, GBS hub Hungary). Values are copied 1:1 from the workbook.
 * Units are anonymised as Unit A to G like in the interim presentation (08.12.2026);
 * the country in brackets is the labour cost location of the current execution.
 */

const caps = (c: ModelClass): Capabilities => {
  const v = c === 'Top' ? 5 : c === 'Workhorse' ? 4 : 3;
  return { reasoning: v, toolUse: v, documents: v, multilingual: v };
};

const llm = (
  provider: string,
  name: string,
  modelClass: ModelClass,
  inputUsd: number,
  cachedUsd: number,
  outputUsd: number,
  context: string,
  comment: string,
  approved = true,
): LlmModel => ({
  provider,
  name,
  modelClass,
  inputUsd,
  cachedUsd,
  outputUsd,
  tokenizer: 1,
  context,
  approved,
  caps: caps(modelClass),
  comment,
});

const unit = (
  id: string,
  name: string,
  execution: 'GBS' | 'Local',
  reasonLocal: string,
  laborLocation: string,
  fte: number,
  transactions: number,
  variants: number,
  systems: number,
  erp: string,
  standardisation: 'High' | 'Medium' | 'Low',
  dayRateLocal: number,
  pilot: boolean,
  platformExists: boolean,
  comment: string,
): Unit => ({
  id,
  name,
  inScope: true,
  execution,
  reasonLocal,
  blocker: false,
  hybridOverride: 'Auto',
  laborLocation,
  fte,
  transactions,
  variants,
  systems,
  erp,
  standardisation,
  dayRateLocal,
  pilot,
  platformExists,
  comment,
});

/** Excel v0.2 parity preset: every refinement is neutral, relocation effects off (as in the workbook). */
export function excelParityInputs(): Inputs {
  return {
    meta: {
      caseName: 'Reference case: Invoice-to-Pay (Excel v0.2 parity)',
      version: '0.3.0',
      notes: '',
    },
    general: {
      startYear: 2027,
      horizon: 5,
      wacc: 0.08,
      fx: 1.15,
      wageGrowth: 0.03,
      itGrowth: 0.03,
      volumeGrowth: 0.03,
      tokenPriceDecline: 0.2,
      capitalisedShare: 0,
      depreciationYears: 5,
    },
    labour: {
      productiveHours: 1650,
      method: 'Headcount steps',
      step: 1,
      buffer: 0.15,
      minTeamLocal: 1,
      minTeamGbs: 2,
      realisationRate: 0.75,
      restructuringMonths: 3,
      gbsFactor: 1,
      transitionCostPerFte: 15000,
    },
    itRates: { dayRateCentral: 800, itFteCost: 110000 },
    platform: {
      setupCentralPt: 250,
      runCentral: 300000,
      allocShareCentral: 0.2,
      setupLocalPt: 60,
      runLocal: 30000,
      allocShareLocal: 0.5,
    },
    integration: {
      connectorPt: 10,
      stdFactorHigh: 1,
      stdFactorMedium: 1.6,
      stdFactorLow: 2.5,
      stdFactorGbs: 1,
      reuseUplift: 1.5,
      configShare: 0.2,
      localisationShare: 0.2,
      coordinationUplift: 0.1,
      pilotDiscount: 0.3,
      maintenanceShare: 0.15,
    },
    runTeam: {
      runTeamLocal: 0.25,
      coeBase: 2.5,
      dedicated: 0.25,
      perServedUnit: 0.05,
      governanceLocal: 0.05,
      groupGovernanceDecentral: 0.5,
      governanceCentral: 2,
      releasesPerYear: 2,
      reevalLocalPt: 5,
      reevalCentralPt: 5,
      reevalPerServedUnitPt: 1,
    },
    tokenLevers: {
      cacheShare: 0.8,
      optimCentral: 0.4,
      optimLocal: 0,
      discountCentral: 0.1,
      discountLocal: 0,
      residencySurcharge: 0.1,
    },
    modelSwitch: { effortLocalPt: 15, effortCentralPt: 20, effortPerServedUnitPt: 2, parallelRunMonths: 2 },
    control: {
      gbsHub: 'Hungary',
      relocation: false,
      baseModel: 'Claude Sonnet 5.5',
      switchYear: 3,
      switchModel: 'GPT 6.1 Sol',
      caching: false,
      optimisation: false,
      discounts: false,
      residency: false,
      timing: { dGoLive: 7, dBuild: 6, dRamp: 6, cGoLive: 10, cBuild: 9, cRamp: 6 },
      upliftDecentral: 0,
      upliftCentral: 0,
      hybridExcludeNegative: true,
      hybridMinAdvantage: 0,
      allocateCentralFixed: 'Auto',
      mult: { benefits: 1, oneTime: 1, recurring: 1, tokens: 1 },
    },
    useCase: {
      name: 'Invoice-to-Pay (accounts payable)',
      fn: 'Finance',
      transaction: 'Incoming supplier invoice',
      runsPerTransaction: 1,
      steps: [
        { name: 'Invoice receipt and capture', timeShare: 0.2, potential: 0.85, inScope: true, complexity: 'Simple', description: 'Receive invoice, extract header and line data' },
        { name: 'Validation and coding', timeShare: 0.15, potential: 0.7, inScope: true, complexity: 'Standard', description: 'Check mandatory fields, tax, account assignment' },
        { name: 'Matching (2/3-way)', timeShare: 0.2, potential: 0.75, inScope: true, complexity: 'Simple', description: 'Match with purchase order and goods receipt' },
        { name: 'Exception handling and clarification', timeShare: 0.25, potential: 0.4, inScope: true, complexity: 'Complex', description: 'Price or quantity deviations, supplier contact' },
        { name: 'Approval routing', timeShare: 0.1, potential: 0.5, inScope: true, complexity: 'Simple', description: 'Route to approver, follow up' },
        { name: 'Payment proposal and run', timeShare: 0.05, potential: 0.6, inScope: true, complexity: 'Standard', description: 'Prepare payment proposal' },
        { name: 'Supplier inquiries', timeShare: 0.05, potential: 0.5, inScope: true, complexity: 'Standard', description: 'Answer payment status requests' },
      ],
      reviewRate: 0.15,
      reviewMinutes: 2,
      buildPt: 80,
      extraVariantShare: 0.5,
      evalLocalPt: 20,
      evalCentralPt: 25,
      evalLocalisationPt: 3,
      changePt: 5,
      standardisationPt: 15,
      connectorsGbs: 6,
      coeEnablementPt: 10,
      token: { steps: 8, fixed: 800, task: 1150, growth: 300, output: 300, retry: 0.1 },
      criteria: [
        { name: 'Process complexity', weight: 0.25, score: 4, question: 'Low complexity, rule based = 5; judgement heavy = 1 [EY]' },
        { name: 'Required skills', weight: 0.15, score: 4, question: 'Standard accounting skills = 5; rare local expertise = 1 [EY]' },
        { name: 'Business criticality', weight: 0.2, score: 3, question: 'Low risk if done remotely = 5; business critical close to operations = 1 [EY]' },
        { name: 'Management proximity', weight: 0.2, score: 5, question: 'No proximity needed (e.g. accounting) = 5; close to management = 1 [EY]' },
        { name: 'Standardisability of variants', weight: 0.1, score: 3, question: 'Variants can be harmonised = 5; legally different = 1 [A]' },
        { name: 'Local language and regulation', weight: 0.1, score: 3, question: 'No local dependency = 5; strong dependency = 1 [A]' },
      ],
      requirements: { reasoning: 3, toolUse: 4, documents: 4, multilingual: 4 },
      requirementsSimple: { reasoning: 2, toolUse: 3, documents: 3, multilingual: 3 },
    },
    units: [
      unit('u1', 'Unit A (Hungary)', 'GBS', '', 'Hungary', 6, 90000, 1, 3, 'SAP S/4HANA', 'High', 800, false, false, 'Hosts the GBS hub (Budapest)'),
      unit('u2', 'Unit B (Austria)', 'GBS', '', 'Hungary', 4, 60000, 1, 2, 'SAP S/4HANA', 'High', 800, false, false, 'Already centralised, executed in the GBS'),
      unit('u3', 'Unit C (Czech Republic)', 'GBS', '', 'Hungary', 3, 45000, 1, 2, 'MS Dynamics 365', 'Medium', 800, false, false, 'Already centralised, executed in the GBS'),
      unit('u4', 'Unit D (Germany)', 'Local', 'Too individual', 'Germany', 10, 160000, 2, 6, 'SAP S/4HANA', 'High', 900, true, true, 'Two process variants; existing local pilot'),
      unit('u5', 'Unit E (France)', 'Local', 'Different ERP', 'France', 6, 85000, 1, 5, 'Oracle EBS', 'Low', 1000, false, false, 'Heavily customised ERP from an acquisition'),
      unit('u6', 'Unit F (Italy)', 'Local', 'Different ERP', 'Italy', 5, 70000, 1, 4, 'SAP ECC 6.0', 'Medium', 850, false, false, 'Older ERP, maintenance ends 2027'),
      unit('u7', 'Unit G (Switzerland)', 'Local', 'Too small', 'Switzerland', 2, 25000, 1, 2, 'SAP S/4HANA', 'High', 1100, false, false, 'Small unit'),
    ],
    locations: [
      { name: 'Germany', city: 'Frankfurt', salary: 58000, overhead: 0.2 },
      { name: 'France', city: 'Paris', salary: 48000, overhead: 0.2 },
      { name: 'Italy', city: 'Milan', salary: 40000, overhead: 0.2 },
      { name: 'Switzerland', city: 'Zurich', salary: 85000, overhead: 0.2 },
      { name: 'Austria', city: 'Vienna', salary: 52000, overhead: 0.2 },
      { name: 'Czech Republic', city: 'Prague', salary: 26000, overhead: 0.2 },
      { name: 'Hungary', city: 'Budapest', salary: 22000, overhead: 0.2 },
      { name: 'Poland', city: 'Krakow', salary: 24000, overhead: 0.2 },
      { name: 'Portugal', city: 'Lisbon', salary: 25000, overhead: 0.2 },
      { name: 'India', city: 'Bangalore', salary: 12000, overhead: 0.2 },
      { name: 'Spain', city: 'Madrid', salary: 36000, overhead: 0.2 },
      { name: 'Netherlands', city: 'Amsterdam', salary: 55000, overhead: 0.2 },
    ],
    llms: [
      llm('Anthropic', 'Claude Sonnet 5.5', 'Workhorse', 2, 0.1, 10, '1M', 'Default model'),
      llm('Anthropic', 'Claude Opus 5.5', 'Top', 4, 0.2, 20, '1M', ''),
      llm('OpenAI', 'GPT 6.1 Sol', 'Workhorse', 2, 0.1, 10, '272k', 'Covered by Azure group contract in reference case'),
      llm('OpenAI', 'GPT 6 Astra', 'Top', 10, 1, 50, '272k', ''),
      llm('Google', 'Gemini 3.8 Flash', 'Workhorse', 1.5, 0.15, 7.5, '1M', 'List price from 01.01.2027'),
      llm('Google', 'Gemini 4 Argon', 'Top', 4, 0.2, 20, '1M', 'List price from 01.12.2026'),
      llm('xAI', 'Grok 4.3', 'Workhorse', 1.25, 0.2, 2.5, '1M', ''),
      llm('xAI', 'Grok 4.7', 'Top', 2, 0.5, 6, '500k', ''),
      llm('DeepSeek', 'DeepSeek Flash', 'Workhorse', 0.3, 0.006, 1.2, '1M', 'Peak price; benchmark only (compliance)', false),
      llm('DeepSeek', 'DeepSeek V4 Pro', 'Top', 1.32, 0.044, 3.96, '1M', 'Peak price; benchmark only (compliance)', false),
      llm('Moonshot', 'Kimi K3.1 Pro', 'Workhorse', 2, 0.2, 10, '1M', 'Benchmark only (compliance)', false),
    ],
    custom: [
      { description: 'AI Act documentation and audit', type: 'Recurring cost', scenario: 'All scenarios', basis: 'Fixed', amount: 10000, startYear: 1, endYear: 0, escalate: true, comment: 'Example [A]' },
      { description: 'Early payment discounts captured', type: 'Benefit', scenario: 'All scenarios', basis: 'Per transaction', amount: 0.05, startYear: 2, endYear: 0, escalate: false, comment: 'Example: faster cycle time [A]' },
      { description: 'Decommissioning of local OCR tools', type: 'Benefit', scenario: 'Central', basis: 'Per central unit', amount: 3000, startYear: 2, endYear: 0, escalate: false, comment: 'Example: application consolidation [A]' },
    ],
    decision: {
      gateThreshold: 3,
      rules: [
        { active: true, kpi: 'npv', operator: '>=', threshold: 0, appliesTo: 'All scenarios' },
        { active: true, kpi: 'payback', operator: '<=', threshold: 48, appliesTo: 'All scenarios' },
        { active: true, kpi: 'roi', operator: '>=', threshold: 0.1, appliesTo: 'All scenarios' },
        { active: true, kpi: 'releasedFte', operator: '>=', threshold: 1, appliesTo: 'All scenarios' },
        { active: true, kpi: 'tokenShareBenefits', operator: '<=', threshold: 0.15, appliesTo: 'All scenarios' },
        { active: true, kpi: 'centralisability', operator: '>=', threshold: 3, appliesTo: 'Central and hybrid only' },
      ],
      minAdvantage: 100000,
      considerHybrid: true,
    },
    method: {
      hitlLocalShare: 0,
      relocationPeopleCost: 'v0.2',
      hypercare: { enabled: false, initialReviewRate: 0.6, months: 6, supportPtLocal: 5, supportPtCentral: 10, supportPtPerServedUnit: 2 },
      allocation: { method: 'fixed', useCases: 5, platformTransactions: 2675000 },
      routing: { enabled: false, smallModel: 'Claude Haiku 5.5', smallShare: 0.5 },
    },
    qualitative: {
      weightQuant: 0.6,
      criteria: [
        { id: 'q1', group: 'EY', name: 'Process quality', weight: 1, scores: { decentral: 3, central: 4, hybrid: 4 }, rationale: 'One agent, one evaluation set and CoE quality gates centrally; locally quality depends on each team [A]' },
        { id: 'q2', group: 'EY', name: 'Standardisation of process and tools', weight: 1, scores: { decentral: 2, central: 5, hybrid: 4 }, rationale: 'Central forces harmonised variants and one tool stack; hybrid keeps one local variant [A]' },
        { id: 'q3', group: 'EY', name: 'Data quality and availability', weight: 1, scores: { decentral: 3, central: 4, hybrid: 4 }, rationale: 'Harmonised master data in the GBS; low-standardised ERPs need cleansing first [A]' },
        { id: 'q4', group: 'EY', name: 'Risk (operational, regulatory, concentration)', weight: 1, scores: { decentral: 4, central: 3, hybrid: 3 }, rationale: 'Central = single point of failure and concentrated AI Act obligations, but stronger governance [A]' },
        { id: 'q5', group: 'EY', name: 'Scalability to further units and use cases', weight: 1, scores: { decentral: 2, central: 5, hybrid: 4 }, rationale: 'Platform, connectors and CoE are reused; decentral rebuilds per unit [A]' },
        { id: 'q6', group: 'EY', name: 'Time to value', weight: 1, scores: { decentral: 4, central: 2, hybrid: 3 }, rationale: 'Decentral go-live month 7, central month 10 incl. standardisation [A]' },
        { id: 'dq1', group: 'DQ', name: 'Time (throughput time)', weight: 0.5, scores: { decentral: 3, central: 4, hybrid: 4 }, rationale: 'Devil\'s quadrangle. Agent cuts lead time everywhere; GBS adds follow-the-sun coverage [A][L]' },
        { id: 'dq2', group: 'DQ', name: 'Cost', weight: 0, scores: { decentral: 3, central: 3, hybrid: 3 }, rationale: 'Devil\'s quadrangle. Scored automatically from NPV (weight 0 to avoid double counting) [L]' },
        { id: 'dq3', group: 'DQ', name: 'Quality', weight: 0.5, scores: { decentral: 3, central: 4, hybrid: 4 }, rationale: 'Devil\'s quadrangle. Specialised GBS team and one evaluated agent [A][L]' },
        { id: 'dq4', group: 'DQ', name: 'Flexibility', weight: 0.5, scores: { decentral: 5, central: 2, hybrid: 4 }, rationale: 'Devil\'s quadrangle. Local agents adapt to local variants; a central agent is less adaptable [A][L]' },
      ],
    },
  };
}

/** Small-model examples from the project catalog (midterm: "low profile -> smaller models"). Names, prices and scores are unverified illustrative inputs. */
export const SMALL_MODELS: LlmModel[] = [
  llm('Anthropic', 'Claude Haiku 5.5', 'Small', 0.1, 0.01, 0.5, '1M', 'List price for prompts up to 100k tokens (5x above)'),
  llm('OpenAI', 'GPT-6 Luna', 'Small', 0.1, 0.01, 0.5, '1.05M', 'List price for prompts up to 272k tokens'),
];

/**
 * Default preset of the web app (v0.3): Excel v0.2 plus the refinements agreed after
 * the EY call (25.11.2026) and the midterm presentation (08.12.2026).
 */
export function defaultInputs(): Inputs {
  const x = excelParityInputs();
  x.meta.caseName = 'Reference case: Invoice-to-Pay';
  x.llms = [...x.llms, ...SMALL_MODELS.map((m) => ({ ...m, caps: { ...m.caps } }))];
  // R1: relocation effects are always part of the business case [EY 25.11, interim presentation]
  x.control.relocation = true;
  x.method = {
    hitlLocalShare: 0.5,
    relocationPeopleCost: 'refined',
    hypercare: { enabled: true, initialReviewRate: 0.6, months: 6, supportPtLocal: 5, supportPtCentral: 10, supportPtPerServedUnit: 2 },
    allocation: { method: 'fixed', useCases: 5, platformTransactions: 2675000 },
    routing: { enabled: false, smallModel: 'Claude Haiku 5.5', smallShare: 0.5 },
  };
  return x;
}

export const PRESETS = {
  refined: { label: 'v0.3 refined (EY feedback)', make: defaultInputs },
  parity: { label: 'Excel v0.2 parity', make: excelParityInputs },
} as const;
export type PresetKey = keyof typeof PRESETS;
