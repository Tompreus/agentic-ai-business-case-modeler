import { useEffect, useState, type ReactNode } from 'react';
import type { ScenarioKey } from '../../engine/types';
import { SCENARIO_LABEL } from '../../engine/types';
import { COLORS } from '../format';

export function Card({ title, sub, children, actions, className }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className ?? ''}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {sub && <p className="sub">{sub}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/** onDark: the charcoal of "central" is drawn white on dark backgrounds. */
export function Dot({ k, onDark }: { k: ScenarioKey; onDark?: boolean }) {
  return <span className="dot" style={{ background: onDark && k === 'central' ? '#FFFFFF' : COLORS[k] }} aria-hidden />;
}

export function ScenarioName({ k, onDark }: { k: ScenarioKey; onDark?: boolean }) {
  return <span className="scn"><Dot k={k} onDark={onDark} />{SCENARIO_LABEL[k]}</span>;
}

export function Pill({ tone, children }: { tone: 'pass' | 'fail' | 'neutral' | 'info' | 'warn'; children: ReactNode }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="kpi" title={hint}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
    </div>
  );
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return <div className={`note note-${tone}`}>{children}</div>;
}

export function Grid({ children, cols = 3 }: { children: ReactNode; cols?: number }) {
  return <div className={`grid grid-${cols}`}>{children}</div>;
}

export function Legend3() {
  return (
    <div className="legend">
      {(['decentral', 'central', 'hybrid'] as ScenarioKey[]).map((k) => <ScenarioName key={k} k={k} />)}
    </div>
  );
}

/** Two-step confirmation without window.confirm (works inside sandboxed iframes). */
export function ConfirmButton({ label, confirmLabel, onConfirm, className }: { label: string; confirmLabel: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button className={`${className ?? 'btn'} ${armed ? 'armed' : ''}`} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirmLabel : label}
    </button>
  );
}
