import LZString from 'lz-string';
import type { Inputs } from '../engine/types';
import { defaultInputs } from '../engine/defaults';

const KEY = 'aibcm.inputs.v3';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Fill missing fields of an imported case with defaults (keeps arrays from the import). */
export function mergeDefaults<T>(base: T, incoming: unknown): T {
  if (!isObj(base) || !isObj(incoming)) return (incoming === undefined ? base : (incoming as T));
  const out: Obj = { ...base };
  for (const k of Object.keys(base)) {
    const b = (base as Obj)[k];
    const v = incoming[k];
    if (v === undefined) continue;
    out[k] = isObj(b) && isObj(v) ? mergeDefaults(b, v) : v;
  }
  return out as T;
}

export function decodeShare(hash: string): Inputs | null {
  const m = hash.match(/^#s=(.+)$/);
  if (!m) return null;
  try {
    const json = LZString.decompressFromEncodedURIComponent(m[1]);
    if (!json) return null;
    return mergeDefaults(defaultInputs(), JSON.parse(json));
  } catch {
    return null;
  }
}

export function encodeShare(inputs: Inputs): string {
  return `#s=${LZString.compressToEncodedURIComponent(JSON.stringify(inputs))}`;
}

export function loadInitial(): { inputs: Inputs; source: 'link' | 'saved' | 'default' } {
  if (typeof window !== 'undefined') {
    const fromLink = decodeShare(window.location.hash);
    if (fromLink) return { inputs: fromLink, source: 'link' };
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved) return { inputs: mergeDefaults(defaultInputs(), JSON.parse(saved)), source: 'saved' };
    } catch {
      /* storage not available */
    }
  }
  return { inputs: defaultInputs(), source: 'default' };
}

export function save(inputs: Inputs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(inputs));
  } catch {
    /* storage not available */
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
  return file.text().then((t) => mergeDefaults(defaultInputs(), JSON.parse(t)));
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
