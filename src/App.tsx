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
import { inputErrors } from './engine/validation';
import { Rollout } from './ui/tabs/Rollout';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'dashboard', label: 'Overview' },
  { key: 'usecase', label: 'Process & scope' },
  { key: 'units', label: 'Operating units' },
  { key: 'assumptions', label: 'Assumptions' },
  { key: 'llm', label: 'AI models & routing' },
  { key: 'rollout', label: 'Roll-out & hypercare' },
  { key: 'scenarios', label: 'Scenarios' },
  { key: 'sensitivity', label: 'Sensitivity' },
  { key: 'qualitative', label: 'Qualitative' },
  { key: 'decision', label: 'Decision rules' },
  { key: 'method', label: 'Method' },
];

const DESCRIPTIONS: Record<TabKey, string> = {
  dashboard: 'The business case, from every angle.', units: 'Where work happens. Where value is created.',
  usecase: 'Start with the process, not the technology.', assumptions: 'Make the economics your own.',
  llm: 'The right model for the right task.', rollout: 'Plan for learning before scaling.',
  scenarios: 'Follow every euro through the model.', sensitivity: 'Find out what changes the decision.',
  qualitative: 'Make the trade-offs explicit.', decision: 'Define what a worthwhile investment means.', method: 'A transparent model you can explain.',
};

export default function App() {
  const initial = useMemo(() => loadInitial(), []);
  const [inputs, setInputs] = useState<Inputs>(initial.inputs);
  const [tab, setTab] = useState<TabKey>(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as TabKey | null;
    return t && TABS.some((x) => x.key === t) ? t : 'dashboard';
  });
  const [toast, setToast] = useState<string | null>(initial.notice ?? (initial.source === 'link' ? 'Case loaded from shared link' : null));
  const [saveState, setSaveState] = useState('Saving…');
  const [history, setHistory] = useState<Inputs[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const replace = (next: Inputs) => {
    // A shared link is a snapshot. Once edited, reload must restore the edited saved case.
    if (window.location.hash.startsWith('#s=')) {
      const url = new URL(window.location.href); url.hash = '';
      window.history.replaceState(null, '', url);
    }
    setHistory(h=>[...h.slice(-29),inputs]); setInputs(next); setSaveState('Saving…');
  };
  const update: Update = (fn) => {
    const next = clone(inputs); fn(next);
    const errors = inputErrors(next);
    if (errors.length) { setToast(errors[0]); return false; }
    replace(next);
    return true;
  };
  const undo = () => { const prev = history.at(-1); if (prev) { setInputs(prev); setSaveState('Saving…'); setHistory(h=>h.slice(0,-1)); setToast('Last change undone'); } };
  const navigate = (next: TabKey) => { setTab(next); setMenuOpen(false); };
  const result = useMemo(() => runModel(inputs), [inputs]);

  useEffect(() => { const t = setTimeout(() => setSaveState(save(inputs) ? 'Saved on this device' : 'Not saved · export your case'), 300); return () => clearTimeout(t); }, [inputs]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 7000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    const url = new URL(window.location.href); url.searchParams.set('tab',tab); window.history.replaceState(null,'',url);
    document.title = `${TABS.find(t=>t.key===tab)?.label} · Agentic Studio`;
  }, [tab]);

  const loadPreset = (p: PresetKey) => { replace(PRESETS[p].make()); setToast(`Preset loaded: ${PRESETS[p].label}`); };
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const panelOpen = !!shareUrl || exportOpen;
  useEffect(() => {
    if (!panelOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>('input, textarea, button')?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const controls = panelRef.current?.querySelectorAll<HTMLElement>('button, input, textarea');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', trap);
    return () => { window.removeEventListener('keydown', trap); previous?.focus(); };
  }, [panelOpen]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { setShareUrl(null); setExportOpen(false); setMenuOpen(false); } };
    window.addEventListener('keydown',close); return ()=>window.removeEventListener('keydown',close);
  }, []);
  const copyJson = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(inputs, null, 2)); setToast('Case JSON copied to the clipboard'); }
    catch { setToast('Copy blocked by the browser: select the text and copy it manually'); }
  };
  const share = async () => {
    if (window.location.protocol === 'file:') {
      setExportOpen(true);
      setToast('This offline copy cannot create a web link. Export the case as JSON to share it.');
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}${encodeShare(inputs)}`;
    setExportOpen(false);
    setShareUrl(url);
    try { await navigator.clipboard.writeText(url); setToast('Link with all inputs copied to the clipboard'); }
    catch { /* clipboard blocked: the link stays visible in the share panel */ }
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try { replace(await readJsonFile(f)); setToast(`Imported ${f.name}`); }
    catch (e) { setToast(`Import failed: ${e instanceof Error ? e.message : 'not a valid case file'}`); }
  };

  const rec = result.decision.recommended;
  const props = { inputs, result, update, go: navigate };

  return (
    <div className="app">
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`}>
        <a className="studio-brand" href="?tab=dashboard" onClick={e=>{e.preventDefault();navigate('dashboard');}}><span className="brand-mark">a<span>i</span></span><span>Agentic<span className="brand-sub">BUSINESS CASE STUDIO</span></span></a>
        <div className="sidebar-project"><span className="eyebrow">CIM / EY case challenge</span><strong>{inputs.useCase.name}</strong><span>Operating model decision</span></div>
        <nav aria-label="Workspace sections">
          {TABS.map((t,i)=><div key={t.key}>
            {(i===0||i===1||i===6||i===10)&&<div className="nav-group">{i===0?'Decision room':i===1?'Build your case':i===6?'Explore the evidence':'Reference'}</div>}
            <button aria-current={tab===t.key?'page':undefined} className={`nav-item ${tab===t.key?'active':''}`} onClick={()=>navigate(t.key)}><span className="nav-number">{String(i+1).padStart(2,'0')}</span>{t.label}<span className="nav-arrow">↗</span></button>
          </div>)}
        </nav>
        <div className="sidebar-bottom"><span className="status-dot" />Local workspace<span>Illustrative case · validate with EY</span></div>
      </aside>
      <div className="workspace-shell">
      <header className="top">
        <div className="brand">
          <button className="mobile-menu icon" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}>☰</button>
          <div>
            <div className="breadcrumb">Workspace <span>/</span> {TABS.find(t=>t.key===tab)?.label}</div>
            <div className="subtitle"><span className="status-dot" />{saveState}</div>
          </div>
        </div>
        <div className="top-actions">
          <button className="btn on-dark" disabled={!history.length} onClick={undo} title="Undo the last input change">↶ Undo</button>
          <button className="btn on-dark" onClick={share} title="Copy a link that contains all inputs">Share link</button>
          <button className="btn on-dark" onClick={() => { setShareUrl(null); setExportOpen(true); }}>Export</button>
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
          <span>{inputs.control.relocation && inputs.method.relocationPeopleCost === 'refined' ? 'v0.3 refined' : 'Custom configuration'}</span>
        </div>
      </div>

      <main className="content" id="workspace">
        <div className="page-heading"><div><div className="eyebrow">{tab==='dashboard'?'Investment intelligence':TABS.find(t=>t.key===tab)?.label}</div><h1>{DESCRIPTIONS[tab]}</h1></div><div className="horizon-badge">{inputs.general.startYear}—{inputs.general.startYear+inputs.general.horizon-1}<span>{inputs.general.horizon}-year horizon · {(inputs.general.wacc*100).toFixed(0)}% WACC</span></div></div>
        {tab === 'dashboard' && <Dashboard {...props} />}
        {tab === 'units' && <Units {...props} />}
        {tab === 'usecase' && <UseCase {...props} />}
        {tab === 'assumptions' && <Assumptions {...props} />}
        {tab === 'llm' && <Llm {...props} />}
        {tab === 'rollout' && <Rollout {...props} />}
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
      </div>

      {panelOpen && <div className="dialog-backdrop" onClick={() => { setShareUrl(null); setExportOpen(false); }} />}
      {shareUrl && (
        <div ref={panelRef} className="share-panel" role="dialog" aria-modal="true" aria-label="Share link">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Link with all inputs of this case</strong>
            <button className="icon" title="Close" onClick={() => setShareUrl(null)}>×</button>
          </div>
          <input className="txt" aria-label="Case snapshot link" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <p className="small muted">This link contains a snapshot of all inputs. Anyone with the link can read them. Share links from a hosted app; localhost links work only on this computer.</p>
        </div>
      )}
      {exportOpen && (
        <div ref={panelRef} className="share-panel" role="dialog" aria-modal="true" aria-label="Export case">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Export this case as JSON</strong>
            <button className="icon" title="Close" onClick={() => setExportOpen(false)}>×</button>
          </div>
          <textarea className="txt json" aria-label="Case JSON" readOnly value={JSON.stringify(inputs, null, 2)} onFocus={(e) => e.target.select()} rows={8} />
          <div className="row">
            <button className="btn" onClick={() => downloadJson(inputs)}>Download .json</button>
            <button className="btn ghost" onClick={copyJson}>Copy</button>
          </div>
          <p className="small muted">Load it again with Import, or commit it to the repository folder cases/.</p>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}<button className="icon" aria-label="Dismiss notification" onClick={()=>setToast(null)}>×</button></div>}
    </div>
  );
}
