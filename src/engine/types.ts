/**
 * Input and output types of the business case engine.
 *
 * Conventions
 * - Percentages are decimals (0.15 = 15 %).
 * - Money is EUR unless the field name says USD.
 * - "PT" = person days (Personentage).
 * - Source tags used in the UI: [A] assumption, [EY] EY input, [L] literature.
 */

export type ScenarioKey = 'decentral' | 'central' | 'hybrid';
export const SCENARIOS: ScenarioKey[] = ['decentral', 'central', 'hybrid'];
export const SCENARIO_LABEL: Record<ScenarioKey, string> = {
  decentral: 'Decentral',
  central: 'Central',
  hybrid: 'Hybrid',
};

export type Execution = 'GBS' | 'Local';
export type StdLevel = 'High' | 'Medium' | 'Low';
export type HybridOverride = 'Auto' | 'Central' | 'Decentral';
export type Assignment = 'Local' | 'Central' | 'None';
export type Complexity = 'Simple' | 'Standard' | 'Complex';
export type ModelClass = 'Top' | 'Workhorse' | 'Small';

export interface Unit {
  id: string;
  name: string;
  inScope: boolean;
  execution: Execution;
  reasonLocal: string;
  blocker: boolean;
  hybridOverride: HybridOverride;
  laborLocation: string;
  fte: number;
  transactions: number;
  variants: number;
  systems: number;
  erp: string;
  standardisation: StdLevel;
  dayRateLocal: number;
  pilot: boolean;
  platformExists: boolean;
  comment: string;
}

export interface Location {
  name: string;
  city: string;
  salary: number;
  overhead: number;
}

export interface ProcessStep {
  name: string;
  timeShare: number;
  potential: number;
  inScope: boolean;
  complexity: Complexity;
  description: string;
}

export interface Criterion {
  name: string;
  weight: number;
  score: number;
  question: string;
}

export interface Capabilities {
  reasoning: number;
  toolUse: number;
  documents: number;
  multilingual: number;
}
export const CAPABILITY_KEYS: (keyof Capabilities)[] = ['reasoning', 'toolUse', 'documents', 'multilingual'];
export const CAPABILITY_LABEL: Record<keyof Capabilities, string> = {
  reasoning: 'Reasoning',
  toolUse: 'Tool use / agentic',
  documents: 'Document understanding',
  multilingual: 'Multilingual',
};

export interface LlmModel {
  provider: string;
  name: string;
  modelClass: ModelClass;
  inputUsd: number;
  cachedUsd: number;
  outputUsd: number;
  tokenizer: number;
  context: string;
  approved: boolean;
  caps: Capabilities;
  comment: string;
}

export type CustomType = 'Benefit' | 'One-time cost' | 'Recurring cost';
export type CustomScenario = 'All scenarios' | 'Decentral' | 'Central' | 'Hybrid';
export type CustomBasis = 'Fixed' | 'Per local unit' | 'Per central unit' | 'Per transaction' | 'Per FTE in scope';

export interface CustomLine {
  description: string;
  type: CustomType;
  scenario: CustomScenario;
  basis: CustomBasis;
  amount: number;
  startYear: number;
  endYear: number; // 0 = open end
  escalate: boolean;
  comment: string;
}

export type KpiKey =
  | 'npv'
  | 'irr'
  | 'roi'
  | 'payback'
  | 'oneTime'
  | 'benefitsRunRate'
  | 'recurringRunRate'
  | 'netRunRate'
  | 'ebitRunRate'
  | 'cumulativePL'
  | 'releasedFte'
  | 'tokenShareBenefits'
  | 'tokenShareRecurring'
  | 'runCostPerTx'
  | 'centralisability'
  | 'unitsGbs'
  | 'unitsLocal';

export interface DecisionRule {
  active: boolean;
  kpi: KpiKey;
  operator: '>=' | '<=';
  threshold: number;
  appliesTo: 'All scenarios' | 'Central and hybrid only';
}

export interface QualCriterion {
  id: string;
  group: 'EY' | 'DQ';
  name: string;
  weight: number;
  scores: Record<ScenarioKey, number>;
  rationale: string;
}

export interface Inputs {
  meta: { caseName: string; version: string; notes: string };
  general: {
    startYear: number;
    horizon: number;
    wacc: number;
    fx: number;
    wageGrowth: number;
    itGrowth: number;
    volumeGrowth: number;
    tokenPriceDecline: number;
    capitalisedShare: number;
    depreciationYears: number;
  };
  labour: {
    productiveHours: number;
    method: 'Headcount steps' | 'Proportional';
    step: number;
    buffer: number;
    minTeamLocal: number;
    minTeamGbs: number;
    realisationRate: number;
    restructuringMonths: number;
    gbsFactor: number;
    transitionCostPerFte: number;
  };
  itRates: { dayRateCentral: number; itFteCost: number };
  platform: {
    setupCentralPt: number;
    runCentral: number;
    allocShareCentral: number;
    setupLocalPt: number;
    runLocal: number;
    allocShareLocal: number;
  };
  integration: {
    connectorPt: number;
    stdFactorHigh: number;
    stdFactorMedium: number;
    stdFactorLow: number;
    stdFactorGbs: number;
    reuseUplift: number;
    configShare: number;
    localisationShare: number;
    coordinationUplift: number;
    pilotDiscount: number;
    maintenanceShare: number;
  };
  runTeam: {
    runTeamLocal: number;
    coeBase: number;
    dedicated: number;
    perServedUnit: number;
    governanceLocal: number;
    groupGovernanceDecentral: number;
    governanceCentral: number;
    releasesPerYear: number;
    reevalLocalPt: number;
    reevalCentralPt: number;
    reevalPerServedUnitPt: number;
  };
  tokenLevers: {
    cacheShare: number;
    optimCentral: number;
    optimLocal: number;
    discountCentral: number;
    discountLocal: number;
    residencySurcharge: number;
  };
  modelSwitch: {
    effortLocalPt: number;
    effortCentralPt: number;
    effortPerServedUnitPt: number;
    parallelRunMonths: number;
  };
  control: {
    gbsHub: string;
    relocation: boolean;
    baseModel: string;
    switchYear: number;
    switchModel: string;
    caching: boolean;
    optimisation: boolean;
    discounts: boolean;
    residency: boolean;
    timing: {
      dGoLive: number;
      dBuild: number;
      dRamp: number;
      cGoLive: number;
      cBuild: number;
      cRamp: number;
    };
    upliftDecentral: number;
    upliftCentral: number;
    hybridExcludeNegative: boolean;
    hybridMinAdvantage: number;
    allocateCentralFixed: 'Auto' | 'Yes' | 'No';
    mult: { benefits: number; oneTime: number; recurring: number; tokens: number };
  };
  useCase: {
    name: string;
    fn: string;
    transaction: string;
    runsPerTransaction: number;
    steps: ProcessStep[];
    reviewRate: number;
    reviewMinutes: number;
    buildPt: number;
    extraVariantShare: number;
    evalLocalPt: number;
    evalCentralPt: number;
    evalLocalisationPt: number;
    changePt: number;
    standardisationPt: number;
    connectorsGbs: number;
    coeEnablementPt: number;
    token: { steps: number; fixed: number; task: number; growth: number; output: number; retry: number };
    criteria: Criterion[];
    requirements: Capabilities;
    requirementsSimple: Capabilities;
  };
  units: Unit[];
  locations: Location[];
  llms: LlmModel[];
  custom: CustomLine[];
  decision: {
    gateThreshold: number;
    rules: DecisionRule[];
    minAdvantage: number;
    considerHybrid: boolean;
  };
  /** Refinements beyond Excel v0.2. All neutral in the "Excel v0.2 parity" preset. */
  method: {
    /** R2: share of the human-in-the-loop review that stays in the local country when a unit moves to the GBS [EY 25.11]. */
    hitlLocalShare: number;
    /** R3: people costs on relocation. 'v0.2' = restructuring at GBS cost on pooled releases; 'refined' = local severance on relocated FTE + GBS layoffs only for existing GBS staff. */
    relocationPeopleCost: 'v0.2' | 'refined';
    /** R4: hypercare / roll-out phase: higher review rate right after go-live, decaying to target [midterm feedback]. */
    hypercare: {
      enabled: boolean;
      initialReviewRate: number;
      months: number;
      supportPtLocal: number;
      supportPtCentral: number;
      supportPtPerServedUnit: number;
    };
    /** R5: allocation key for the central platform, CoE and governance [EY 25.11]. */
    allocation: { method: 'fixed' | 'useCases' | 'volume'; useCases: number; platformTransactions: number };
    /** R6: model routing: a share of agent steps runs on a smaller model [midterm feedback]. */
    routing: { enabled: boolean; smallModel: string; smallShare: number };
  };
  qualitative: { criteria: QualCriterion[]; weightQuant: number };
}

// ----------------------------------------------------------------------------
// Outputs
// ----------------------------------------------------------------------------

export interface TokenResult {
  inputPerRun: number;
  cachedPerRun: number;
  outputPerRun: number;
  totalPerRun: number;
  costPerRunBase: number;
  costPerRunSwitch: number;
  /** cost per run of the base model alone, used for the parallel run in the switch year */
  costPerRunBaseOnly: number;
}

export interface TimingResult {
  years: number;
  buildD: number[];
  buildC: number[];
  activeD: number[];
  activeC: number[];
  liveD: number[];
  liveC: number[];
  rampD: number[];
  rampC: number[];
  rampIncrD: number[];
  rampIncrC: number[];
  /** hypercare weights: sum over months of (decay weight x ramp) / 12 */
  hcReviewD: number[];
  hcReviewC: number[];
  /** share of hypercare months falling into each year */
  hcSupportD: number[];
  hcSupportC: number[];
}

export interface UnitCalc {
  unit: Unit;
  active: boolean;
  centralisable: boolean;
  localPossible: boolean;
  gbsPossible: boolean;
  fullCostToday: number;
  stdFactor: number;
  runs: number;
  // local option
  automationD: number;
  hitlD: number;
  fteNeededD: number;
  releasableD: number;
  savingsD: number;
  tokenRunsD: number;
  otPlatformD: number;
  otBuildD: number;
  otIntegrationD: number;
  otEvalD: number;
  otChangeD: number;
  otRestructD: number;
  otHypercareD: number;
  rcPlatformD: number;
  rcMaintD: number;
  rcReevalD: number;
  rcRunTeamD: number;
  rcGovD: number;
  switchD: number;
  totalOtD: number;
  totalRcD: number;
  tokenCostD: number;
  // GBS option
  hitlLocalRetained: number;
  relocatedFte: number;
  fteInGbs: number;
  automationC: number;
  hitlC: number;
  fteNeededC: number;
  freedC: number;
  savingsC: number;
  tokenRunsC: number;
  otLocalisationC: number;
  otIntegrationC: number;
  otEvalC: number;
  otChangeC: number;
  otStandardisationC: number;
  otTransitionC: number;
  otRestructC: number;
  otHypercareC: number;
  rcMaintC: number;
  rcReevalC: number;
  rcRunTeamC: number;
  arbitrageC: number;
  switchC: number;
  totalOtC: number;
  totalRcC: number;
  tokenCostC: number;
  allocOt: number;
  allocRc: number;
  npvLocal: number | null;
  npvGbs: number | null;
  assignment: Record<ScenarioKey, Assignment>;
}

export interface CentralFixed {
  platformSetup: number;
  agentBuild: number;
  connectors: number;
  evaluation: number;
  coe: number;
  totalOt: number;
  platformRun: number;
  integrationMaint: number;
  reeval: number;
  runTeam: number;
  governance: number;
  totalRc: number;
  modelSwitch: number;
  groupGovDecentral: number;
  hypercareSupport: number;
  unitsCentralInCentral: number;
  unitsInGbsToday: number;
  annuity: number;
  allocShare: number;
}

export type LineKey =
  | 'benLocalFte'
  | 'benPoolFte'
  | 'benArbitrage'
  | 'benCustom'
  | 'otPlatform'
  | 'otBuild'
  | 'otIntegration'
  | 'otEval'
  | 'otChange'
  | 'otStdTransition'
  | 'otRestructuring'
  | 'otHypercare'
  | 'otModelSwitch'
  | 'otCustom'
  | 'rcTokens'
  | 'rcPlatform'
  | 'rcMaint'
  | 'rcReeval'
  | 'rcRunTeam'
  | 'rcGovernance'
  | 'rcCustom';

export interface ScenarioResult {
  key: ScenarioKey;
  /** Additional staffing required beyond the baseline; not priced by the savings-only model. */
  staffingGap: number;
  unitsLocal: number;
  unitsCentral: number;
  centralFlag: number;
  localFlag: number;
  transactions: number;
  baselineFte: number;
  poolBase: number;
  poolExistingBase: number;
  poolNeed: number;
  poolMinStaff: number;
  poolReleased: number;
  gbsLayoffs: number;
  gbsHires: number;
  localReleased: number;
  releasedFte: number;
  years: number[];
  lines: Record<LineKey, number[]>;
  benefits: number[];
  oneTime: number[];
  recurring: number[];
  cashFlow: number[];
  discount: number[];
  pv: number[];
  cumulative: number[];
  cumulativePv: number[];
  expensed: number[];
  capitalised: number[];
  depreciation: number[];
  ebit: number[];
  kpis: Record<KpiKey, number | null>;
}

export interface RuleResult {
  rule: DecisionRule;
  values: Record<ScenarioKey, number | null>;
  status: Record<ScenarioKey, 'Pass' | 'Fail' | '–'>;
}

export interface DecisionResult {
  gatePassed: boolean;
  blockers: Record<ScenarioKey, string[]>;
  rules: RuleResult[];
  eligible: Record<ScenarioKey, boolean>;
  best: ScenarioKey | 'none';
  recommended: ScenarioKey | 'none';
  recommendedNpv: number;
  recommendedPayback: number;
  text: string;
  preferenceApplied: boolean;
}

export interface ModelResult {
  tokens: TokenResult;
  timing: TimingResult;
  units: UnitCalc[];
  central: CentralFixed;
  scenarios: Record<ScenarioKey, ScenarioResult>;
  decision: DecisionResult;
  automationRate: number;
  centralisabilityScore: number;
  gbsCost: number;
  totalRuns: number;
  warnings: string[];
}
