import { useEffect, useState, type ReactNode } from 'react';

export type Kind = 'pct' | 'eur' | 'num' | 'int' | 'usd';
export type TagKey = 'A' | 'EY' | 'L' | 'new';

const TAG_TITLE: Record<TagKey, string> = {
  A: 'Assumption of the team, to be validated',
  EY: 'Input or requirement from EY',
  L: 'Literature-based',
  new: 'New in v0.3 (refinement after EY call / midterm)',
};

export function Tag({ t }: { t: TagKey }) {
  return <span className={`tag tag-${t.toLowerCase()}`} title={TAG_TITLE[t]}>{t === 'new' ? 'v0.3' : t}</span>;
}

function toDisplay(v: number, kind: Kind) {
  if (!isFinite(v)) return '';
  if (kind === 'pct') return String(Math.round(v * 100 * 1e6) / 1e6);
  return String(v);
}

export function NumInput({ value, onChange, kind = 'num', min, max, step, width, ariaLabel }: {
  value: number; onChange: (v: number) => void | boolean; kind?: Kind; min?: number; max?: number; step?: number; width?: number; ariaLabel?: string;
}) {
  const [text, setText] = useState(toDisplay(value, kind));
  useEffect(() => { setText(toDisplay(value, kind)); }, [value, kind]);
  const commit = (t: string) => {
    const n = parseFloat(t.replace(',', '.'));
    if (!isFinite(n)) { setText(toDisplay(value, kind)); return; }
    let v = kind === 'pct' ? n / 100 : n;
    if (kind === 'int') v = Math.round(v);
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    if (v !== value && onChange(v) === false) { setText(toDisplay(value, kind)); return; }
    setText(toDisplay(v, kind));
  };
  return (
    <input
      className="num"
      aria-label={ariaLabel}
      style={width ? { width } : undefined}
      type="number"
      min={min === undefined ? undefined : kind === 'pct' ? min * 100 : min}
      max={max === undefined ? undefined : kind === 'pct' ? max * 100 : max}
      step={step ?? (kind === 'pct' ? 1 : 'any')}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); }}
    />
  );
}

const UNIT: Partial<Record<Kind, string>> = { pct: '%', eur: 'EUR', usd: 'USD' };

export function NumField({ label, value, onChange, kind = 'num', unit, tag, help, min, max, step }: {
  label: ReactNode; value: number; onChange: (v: number) => void | boolean; kind?: Kind; unit?: string; tag?: TagKey; help?: string; min?: number; max?: number; step?: number;
}) {
  return (
    <label className="field" title={help}>
      <span className="field-label">{label}{tag && <Tag t={tag} />}</span>
      <span className="field-input">
        <NumInput value={value} onChange={onChange} kind={kind} min={min} max={max} step={step} ariaLabel={typeof label === 'string' ? label : undefined} />
        <span className="unit">{unit ?? UNIT[kind] ?? ''}</span>
      </span>
      {help && <span className="field-help">{help}</span>}
    </label>
  );
}

export function SelectField<T extends string>({ label, value, options, onChange, tag, help }: {
  label: ReactNode; value: T; options: readonly (T | { value: T; label: string })[]; onChange: (v: T) => void; tag?: TagKey; help?: string;
}) {
  return (
    <label className="field" title={help}>
      <span className="field-label">{label}{tag && <Tag t={tag} />}</span>
      <span className="field-input">
        <Select value={value} options={options} onChange={onChange} />
      </span>
      {help && <span className="field-help">{help}</span>}
    </label>
  );
}

export function Select<T extends string>({ value, options, onChange, ariaLabel }: {
  value: T; options: readonly (T | { value: T; label: string })[]; onChange: (v: T) => void; ariaLabel?: string;
}) {
  return (
    <select value={value} aria-label={ariaLabel} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        const l = typeof o === 'string' ? o : o.label;
        return <option key={v} value={v}>{l}</option>;
      })}
    </select>
  );
}

export function Toggle({ label, checked, onChange, tag, help }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; tag?: TagKey; help?: string }) {
  return (
    <label className="toggle" title={help}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden />
      <span className="field-label">{label}{tag && <Tag t={tag} />}</span>
      {help && <span className="field-help block">{help}</span>}
    </label>
  );
}

export function TextInput({ value, onChange, width, ariaLabel, placeholder }: { value: string; onChange: (v: string) => void | boolean; width?: number; ariaLabel?: string; placeholder?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      className="txt"
      aria-label={ariaLabel}
      placeholder={placeholder}
      style={width ? { width } : undefined}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text !== value && onChange(text) === false) setText(value); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}

export function Check({ checked, onChange, ariaLabel }: { checked: boolean; onChange: (v: boolean) => void; ariaLabel?: string }) {
  return <input type="checkbox" aria-label={ariaLabel} checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}
