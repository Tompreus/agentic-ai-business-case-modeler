import { useEffect, useMemo, useRef, useState } from 'react';
import type { Inputs } from './engine/types';
import { SCENARIO_LABEL } from './engine/types';
import { runModel } from './engine/model';
import { clone } from './engine/analysis';
import { PRESETS, type PresetKey } from './engine/defaults';
import { downloadJson, encodeShare, loadInitial, readJsonFile, save } from './ui/state';
import type { TabKey, Update } from './ui/types';
import { COLORS, eurC } from './ui/format';
import { TextInput } from './ui/components/fields';
import { ConfirmButton } from './ui/components/common';
import { Dashboard } from './ui/tabs/Dashboard';
import { Units } from './ui/tabs/Units';
import { UseCase } from './ui/tabs/UseCase';
import { Assumptions } from './ui/tabs/Assumptions';
import { Llm } from './ui/tabs/Llm';
import { Scenarios } from './ui/tabs/Scenarios';
import { Sensitivity } from './ui/tabs/Sensitivity';
import { Qualitative } from './ui/tabs/Qualitative';
import { Decision } from './ui/tabs/Decision';
import { Method } from './ui/tabs/Method';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'units', label: 'Units' },
  { key: 'usecase', label: 'Use case' },
  { key: 'assumptions', label: 'Assumptions' },
  { key: 'llm', label: 'LLM and tokens' },
  { key: 'scenarios', label: 'Scenarios' },
  { key: 'sensitivity', label: 'Sensitivity' },
  { key: 'qualitative', label: 'Qualitative' },
  { key: 'decision', label: 'Decision rules' },
  { key: 'method', label: 'Method' },
];

export default function App() {
  const initial = useMemo(() => loadInitial(), []);
  const [inputs, setInputs] = useState<Inputs>(initial.inputs);
  const [tab, setTab] = useState<TabKey>(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as TabKey | null;
    return t && TABS.some((x) => x.key === t) ? t : 'dashboard';
  });
  const [toast, setToast] = useState<string | null>(initial.source === 'link' ? 'Case loaded from shared link' : null);
  const fileRef = useRef<HTMLInputElement>(null);

  const update: Update = (fn) => setInputs((prev) => { const next = clone(prev); fn(next); return next; });
  const result = useMemo(() => runModel(inputs), [inputs]);

  useEffect(() => { const t = setTimeout(() => save(inputs), 300); return () => clearTimeout(t); }, [inputs]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);

  const loadPreset = (p: PresetKey) => { setInputs(PRESETS[p].make()); setToast(`Preset loaded: ${PRESETS[p].label}`); };
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const copyJson = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(inputs, null, 2)); setToast('Case JSON copied to the clipboard'); }
    catch { setToast('Copy blocked by the browser: select the text and copy it manually'); }
  };
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${encodeShare(inputs)}`;
    setShareUrl(url);
    try { await navigator.clipboard.writeText(url); setToast('Link with all inputs copied to the clipboard'); }
    catch { /* clipboard blocked: the link stays visible in the share panel */ }
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try { setInputs(await readJsonFile(f)); setToast(`Imported ${f.name}`); }
    catch { setToast('Import failed: not a valid case file'); }
  };

  const rec = result.decision.recommended;
  const props = { inputs, result, update, go: setTab };

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="7" fill="#fff" fillOpacity="0.12" /><path d="M8 22l5-6 4 3 7-9" stroke="#FFE600" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <div>
            <div className="title">Agentic AI Business Case Modeler</div>
            <div className="subtitle">Decentral vs. central (GBS) vs. hybrid roll-out of one agentic AI use case</div>
          </div>
        </div>
        <div className="top-actions">
          <button className="btn on-dark" onClick={share} title="Copy a link that contains all inputs">Share link</button>
          <button className="btn on-dark" onClick={() => setExportOpen(true)}>Export</button>
          <button className="btn on-dark" onClick={() => fileRef.current?.click()}>Import</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = ''; }} />
          <button className="btn on-dark" onClick={() => window.print()}>Print</button>
          <ConfirmButton className="btn on-dark" label="Reset" confirmLabel="Confirm reset" onConfirm={() => loadPreset('refined')} />
        </div>
      </header>

      <div className="casebar">
        <div className="case-name">
          <span className="eyebrow">Case</span>
          <TextInput value={inputs.meta.caseName} onChange={(v) => update((d) => { d.meta.caseName = v; })} ariaLabel="Case name" width={380} />
        </div>
        <div className="case-summary">
          <span className="eyebrow">Recommendation</span>
          {rec === 'none'
            ? <span className="strong">none</span>
            : <span className="strong"><span className="dot" style={{ background: COLORS[rec] }} />{SCENARIO_LABEL[rec]} · NPV {eurC(result.decision.recommendedNpv)} EUR</span>}
        </div>
        <div className="case-summary">
          <span className="eyebrow">Logic</span>
          <span>{inputs.control.relocation && inputs.method.relocationPeopleCost === 'refined' ? 'v0.3 refined' : inputs.control.relocation ? 'mixed' : 'Excel v0.2'}</span>
        </div>
      </div>

      <nav className="tabs" role="tablist" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </nav>

      <main className="content">
        {tab === 'dashboard' && <Dashboard {...props} />}
        {tab === 'units' && <Units {...props} />}
        {tab === 'usecase' && <UseCase {...props} />}
        {tab === 'assumptions' && <Assumptions {...props} />}
        {tab === 'llm' && <Llm {...props} />}
        {tab === 'scenarios' && <Scenarios {...props} />}
        {tab === 'sensitivity' && <Sensitivity {...props} />}
        {tab === 'qualitative' && <Qualitative {...props} />}
        {tab === 'decision' && <Decision {...props} />}
        {tab === 'method' && <Method {...props} onPreset={loadPreset} />}
      </main>

      <footer className="foot">
        <span>Student prototype · Challenges in Information Management · case provided by EY · not an official EY product</span>
        <span>Tags: <b>A</b> assumption · <b>EY</b> EY input · <b>L</b> literature · <b>v0.3</b> new after midterm</span>
      </footer>

      {shareUrl && (
        <div className="share-panel" role="dialog" aria-label="Share link">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Link with all inputs of this case</strong>
            <button className="icon" title="Close" onClick={() => setShareUrl(null)}>×</button>
          </div>
          <input className="txt" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <p className="small muted">Anyone with the link opens the app with exactly these inputs. Nothing is stored on a server.</p>
        </div>
      )}
      {exportOpen && (
        <div className="share-panel" role="dialog" aria-label="Export case">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Export this case as JSON</strong>
            <button className="icon" title="Close" onClick={() => setExportOpen(false)}>×</button>
          </div>
          <textarea className="txt json" readOnly value={JSON.stringify(inputs, null, 2)} onFocus={(e) => e.target.select()} rows={8} />
          <div className="row">
            <button className="btn" onClick={() => downloadJson(inputs)}>Download .json</button>
            <button className="btn ghost" onClick={copyJson}>Copy</button>
          </div>
          <p className="small muted">Load it again with Import, or commit it to the repository folder cases/.</p>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
