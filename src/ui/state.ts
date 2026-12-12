import LZString from 'lz-string';
import type { Inputs } from '../engine/types';
import { defaultInputs } from '../engine/defaults';
import { inputErrors } from '../engine/validation';

const KEY = 'aibcm.inputs.v3';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Fill missing fields of an imported case with defaults (keeps arrays from the import). */
export function mergeDefaults<T>(base: T, incoming: unknown): T {
  if (incoming === undefined) return structuredClone(base);
  if (Array.isArray(base)) {
    if (!Array.isArray(incoming) || incoming.length > 200) throw new Error('Expected an array with at most 200 rows.');
    return incoming.map(v => mergeDefaults(base[0], v)) as T;
  }
  if (!isObj(base)) {
    if (typeof incoming !== typeof base || (typeof incoming === 'number' && !Number.isFinite(incoming))) throw new Error('Invalid field type in case file.');
    if (typeof incoming === 'string' && incoming.length > 20000) throw new Error('Text field is too long.');
    return incoming as T;
  }
  if (!isObj(incoming)) throw new Error('Expected a case object.');
  const out: Obj = { ...base };
  for (const k of Object.keys(base)) {
    const b = (base as Obj)[k];
    const v = incoming[k];
    if (v === undefined) continue;
    out[k] = mergeDefaults(b, v);
  }
  return out as T;
}

const enums: Record<string, string[]> = {
  execution: ['GBS','Local'], standardisation: ['High','Medium','Low'], hybridOverride: ['Auto','Central','Decentral'],
  complexity: ['Simple','Standard','Complex'], modelClass: ['Top','Workhorse','Small'],
  relocationPeopleCost: ['v0.2','refined'], allocateCentralFixed: ['Auto','Yes','No'],
  operator: ['>=','<='], appliesTo: ['All scenarios','Central and hybrid only'], group: ['EY','DQ'],
  type: ['Benefit','One-time cost','Recurring cost'], scenario: ['All scenarios','Decentral','Central','Hybrid'],
  basis: ['Fixed','Per local unit','Per central unit','Per transaction','Per FTE in scope'],
  kpi: ['npv','irr','roi','payback','oneTime','benefitsRunRate','recurringRunRate','netRunRate','ebitRunRate','cumulativePL','releasedFte','tokenShareBenefits','tokenShareRecurring','runCostPerTx','centralisability','unitsGbs','unitsLocal'],
};
export function parseCase(value: unknown): Inputs {
  if (!isObj(value) || !isObj(value.meta) || !Array.isArray(value.units) || !isObj(value.useCase)) throw new Error('This is not a business case file (meta, units and useCase are required).');
  const x = mergeDefaults(defaultInputs(), value);
  // An older catalog row without an assessment must not inherit another model's capability or approval.
  if (Array.isArray(value.llms)) value.llms.forEach((row: unknown, i: number) => {
    if (!isObj(row)) return; // Structural errors have already been rejected by mergeDefaults.
    for (const k of ['reasoning', 'toolUse', 'documents', 'multilingual'] as const)
      if (!isObj(row.caps) || row.caps[k] === undefined) {
        x.llms[i].caps[k] = 1;
        x.llms[i].approved = false;
      }
    if (row.approved === undefined) x.llms[i].approved = false;
  });
  const check = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(check);
    else if (isObj(v)) for (const [k,a] of Object.entries(v)) {
      if (enums[k] && !enums[k].includes(a as string)) throw new Error(`Unknown ${k}: ${String(a)}`);
      check(a);
    }
  };
  check(x);
  if (!['Headcount steps','Proportional'].includes(x.labour.method) || !['fixed','useCases','volume'].includes(x.method.allocation.method)) throw new Error('Unknown calculation method.');
  const errors = inputErrors(x);
  if (errors.length) throw new Error(errors[0]);
  return x;
}

export function decodeShare(hash: string): Inputs | null {
  if (hash.length > 200_000) return null;
  const m = hash.match(/^#s=(.+)$/);
  if (!m) return null;
  try {
    const json = LZString.decompressFromEncodedURIComponent(m[1]);
    if (!json) return null;
    if (json.length > 2_000_000) return null;
    return parseCase(JSON.parse(json));
  } catch {
    return null;
  }
}

export function encodeShare(inputs: Inputs): string {
  return `#s=${LZString.compressToEncodedURIComponent(JSON.stringify(inputs))}`;
}

export function loadInitial(): { inputs: Inputs; source: 'link' | 'saved' | 'default'; notice?: string } {
  if (typeof window !== 'undefined') {
    const fromLink = decodeShare(window.location.hash);
    if (fromLink) return { inputs: fromLink, source: 'link' };
    if (window.location.hash.startsWith('#s=') && !fromLink) return { inputs: defaultInputs(), source: 'default', notice: 'The shared case is invalid. The reference case is shown instead.' };
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved) return { inputs: parseCase(JSON.parse(saved)), source: 'saved' };
    } catch {
      return { inputs: defaultInputs(), source: 'default', notice: 'Saved case could not be loaded. The reference case is shown instead.' };
    }
  }
  return { inputs: defaultInputs(), source: 'default' };
}

export function save(inputs: Inputs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(inputs));
    return true;
  } catch {
    return false;
  }
}

export function downloadJson(inputs: Inputs) {
  const blob = new Blob([JSON.stringify(inputs, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const slug = inputs.meta.caseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'case';
  a.download = `${slug}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function readJsonFile(file: File): Promise<Inputs> {
  if (file.size > 2_000_000) return Promise.reject(new Error('Case files must be smaller than 2 MB.'));
  return file.text().then((t) => parseCase(JSON.parse(t)));
}

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => (typeof c === 'string' && /[",;\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : String(c))).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
