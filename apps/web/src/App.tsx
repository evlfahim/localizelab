import { useEffect, useMemo, useState } from 'react';
import type { ProjectState } from '@localize-lab/core';
import { fetchState, postValue, postDelete, postSuggest } from './api';

type Tab = 'grid' | 'diff' | 'health';

export default function App() {
  const [state, setState] = useState<ProjectState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('grid');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<{ locale: string; key: string; prev: string | undefined; next: string }[]>([]);
  const [lastEdit, setLastEdit] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState<string | null>(null);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);

  const suggest = async (locale: string, key: string) => {
    const id = `${locale}:${key}`;
    setSuggesting(id);
    try {
      const src = valueOf(state?.sourceLocale ?? '', key);
      const res = await postSuggest(key, locale, src);
      setSuggestNote(res.untranslated ? (res.note ?? 'Offline/untranslated suggestion') : null);
      await save(locale, key, res.suggestion);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSuggesting(null); }
  };

  const load = async () => {
    try { setState(await fetchState()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  useEffect(() => { load(); }, []);

  const allKeys = useMemo(() => {
    if (!state) return [];
    const set = new Set<string>();
    for (const l of state.locales) for (const e of l.entries) set.add(e.key);
    for (const k of state.scan.keys) set.add(k);
    return [...set].sort();
  }, [state]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? allKeys.filter((k) => k.toLowerCase().includes(q)) : allKeys;
  }, [allKeys, filter]);

  const valueOf = (locale: string, key: string) =>
    state?.locales.find((l) => l.name === locale)?.entries.find((e) => e.key === key)?.value;

  const save = async (locale: string, key: string, value: string) => {
    const prev = valueOf(locale, key);
    if (prev === value) return;
    setSaving(`${locale}:${key}`);
    try {
      setState(await postValue(locale, key, value));
      setUndoStack((st) => [...st.slice(-49), { locale, key, prev, next: value }]);
      setLastEdit(`${locale}:${key}`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(null); }
  };

  const undo = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((st) => st.slice(0, -1));
    setSaving(`${last.locale}:${last.key}`);
    try {
      if (last.prev === undefined) {
        setState(await postDelete(last.locale, last.key));
      } else {
        setState(await postValue(last.locale, last.key, last.prev));
      }
      setLastEdit(`${last.locale}:${last.key} (undone)`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(null); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        const t = e.target as HTMLElement;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        e.preventDefault(); undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (error && !state) return <Shell><div className="err">Error: {error}<br/><small>Start the API with <code>npm run cli -- serve &lt;dir&gt;</code> and the dev server with <code>npm run dev</code>.</small></div></Shell>;
  if (!state) return <Shell><div className="muted">Loading…</div></Shell>;

  const unused = new Set(state.stale.unusedKeys.map((u) => u.key));
  const missing = new Map(state.stale.missingKeys.map((m) => [m.key, m.missingIn]));
  const changed = new Set(state.stale.changedSinceSync.map((c) => `${c.locale}:${c.key}`));
  const diffByKey = new Map(state.diff?.keys.map((k) => [k.key, k]) ?? []);

  return (
    <Shell>
      <header className="topbar">
        <h1>LocalizeLab</h1>
        <span className="muted">{state.root}</span>
        <nav>
          {(['grid', 'diff', 'health'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <button onClick={undo} disabled={undoStack.length === 0 || saving !== null} title="Undo last edit (Ctrl+Z)">↶ undo{undoStack.length ? ` (${undoStack.length})` : ''}</button>
        <button onClick={load}>↻ refresh</button>
      </header>
      {error && <div className="err">{error}</div>}
      {lastEdit && <div className="toast">Saved <code>{lastEdit}</code> <button onClick={undo} disabled={undoStack.length === 0}>Undo</button></div>}
      <div className="layout">
        <aside className="sidebar">
          <input className="filter" placeholder="Filter keys…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <ul>
            {filtered.map((k) => {
              const badges: string[] = [];
              if (unused.has(k)) badges.push('unused');
              if (missing.has(k)) badges.push('missing');
              if (diffByKey.get(k)?.placeholderMismatch && Object.keys(diffByKey.get(k)!.placeholderMismatch).length) badges.push('placeholder');
              if (diffByKey.get(k)?.expansionRisk?.length) badges.push('expand');
              return (
                <li key={k} className={selectedKey === k ? 'sel' : ''} onClick={() => setSelectedKey(k)}>
                  <div className="key">{k}</div>
                  {badges.length > 0 && <div className="badges">{badges.map((b) => <span key={b} className={`badge ${b}`}>{b}</span>)}</div>}
                </li>
              );
            })}
          </ul>
        </aside>
        <main className="content">
          {tab === 'grid' && (
            <>
              {suggestNote && <div className="suggest-note" role="status">{suggestNote}</div>}
              <Grid state={state} keys={filtered} valueOf={valueOf} save={save} saving={saving} changed={changed} suggest={suggest} suggesting={suggesting} />
            </>
          )}
          {tab === 'diff' && <DiffView state={state} keys={filtered} />}
          {tab === 'health' && <HealthView state={state} />}
        </main>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="app">{children}</div>;
}

function Grid({ state, keys, valueOf, save, saving, changed, suggest, suggesting }: {
  state: ProjectState; keys: string[];
  valueOf: (l: string, k: string) => string | undefined;
  save: (l: string, k: string, v: string) => void;
  saving: string | null;
  changed: Set<string>;
  suggest: (l: string, k: string) => void;
  suggesting: string | null;
}) {
  return (
    <table className="grid">
      <thead>
        <tr><th>Key</th>{state.locales.map((l) => <th key={l.name}>{l.name}</th>)}</tr>
      </thead>
      <tbody>
        {keys.map((k) => (
          <tr key={k}>
            <td className="keycell">{k}</td>
            {state.locales.map((l) => {
              const v = valueOf(l.name, k);
              const id = `${l.name}:${k}`;
              return (
                <td key={l.name} className={v === undefined ? 'missing' : changed.has(id) ? 'changed' : ''}>
                  <div className="cellwrap">
                    <Cell value={v} placeholder="— missing —" onSave={(nv) => save(l.name, k, nv)} saving={saving === id} />
                    <button className="suggest" title="Suggest translation" disabled={suggesting === id} onClick={() => suggest(l.name, k)}>{suggesting === id ? '…' : '✨'}</button>
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Cell({ value, placeholder, onSave, saving }: { value: string | undefined; placeholder: string; onSave: (v: string) => void; saving: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => { setDraft(value ?? ''); }, [value]);
  if (!editing) {
    return <button className="cell" onClick={() => setEditing(true)} title="Click to edit">{value ?? <span className="muted">{placeholder}</span>}</button>;
  }
  return (
    <input
      className="cell-input"
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { setEditing(false); if (draft !== (value ?? '')) onSave(draft); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') { setDraft(value ?? ''); setEditing(false); }
      }}
    />
  );
}

function DiffView({ state, keys }: { state: ProjectState; keys: string[] }) {
  if (!state.diff) return <div className="muted">No locales found.</div>;
  return (
    <div className="diff">
      <div className="muted">Source: <strong>{state.diff.sourceLocale}</strong> · {state.diff.summary.totalKeys} keys · {state.diff.summary.missingKeys} missing · {state.diff.summary.placeholderMismatchKeys} placeholder mismatch · {state.diff.summary.expansionRiskKeys} expansion risk</div>
      {keys.map((k) => {
        const d = state.diff!.keys.find((x) => x.key === k);
        if (!d) return null;
        return (
          <div key={k} className="diff-row">
            <div className="diff-key">{k}</div>
            <div className="diff-values">
              {state.locales.map((l) => (
                <div key={l.name} className={`diff-val ${d.missing.includes(l.name) ? 'missing' : ''}`}>
                  <span className="diff-locale">{l.name}</span>
                  <span>{d.values[l.name] ?? '—'}</span>
                  {d.placeholderMismatch[l.name] && <span className="warn">⚠ placeholder: {[...d.placeholderMismatch[l.name].missing.map((p) => `missing ${p}`), ...d.placeholderMismatch[l.name].extra.map((p) => `extra ${p}`)].join(', ')}</span>}
                  {d.expansionRisk.includes(l.name) && <span className="warn">⚠ expansion {d.expansionRatio[l.name]}×</span>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function HealthView({ state }: { state: ProjectState }) {
  const s = state.stale;
  return (
    <div className="health">
      <section>
        <h2>Summary</h2>
        <div className="cards">
          <div className="card"><div className="num">{state.scan.keys.length}</div><div className="lbl">keys in code</div></div>
          <div className="card"><div className="num">{state.locales.length}</div><div className="lbl">locales</div></div>
          <div className="card warn"><div className="num">{s.summary.unused}</div><div className="lbl">unused keys</div></div>
          <div className="card warn"><div className="num">{s.summary.missing}</div><div className="lbl">missing keys</div></div>
          <div className="card"><div className="num">{s.summary.changed}</div><div className="lbl">changed since HEAD</div></div>
        </div>
      </section>
      <section>
        <h2>Per-locale coverage</h2>
        <table className="grid">
          <thead><tr><th>Locale</th><th>Entries</th><th>Missing</th><th>Coverage</th></tr></thead>
          <tbody>
            {state.locales.map((l) => {
              const missing = state.stale.missingKeys.filter((m) => m.missingIn.includes(l.name)).length;
              const total = state.diff?.summary.totalKeys ?? 0;
              const cov = total ? Math.round(((total - missing) / total) * 100) : 100;
              return <tr key={l.name}><td>{l.name}</td><td>{l.entries.length}</td><td>{missing}</td><td>{cov}%</td></tr>;
            })}
          </tbody>
        </table>
      </section>
      <section>
        <h2>Unused keys</h2>
        {s.unusedKeys.length === 0 ? <div className="muted">None 🎉</div> : (
          <ul>{s.unusedKeys.map((u) => <li key={u.key}><code>{u.key}</code> <span className="muted">({u.locales.join(', ')})</span></li>)}</ul>
        )}
      </section>
      <section>
        <h2>Missing keys</h2>
        {s.missingKeys.length === 0 ? <div className="muted">None 🎉</div> : (
          <ul>{s.missingKeys.map((m) => <li key={m.key}><code>{m.key}</code> <span className="muted">missing in {m.missingIn.join(', ')}</span></li>)}</ul>
        )}
      </section>
      <section>
        <h2>Changed since last sync {s.gitAvailable ? '' : <span className="muted">(git unavailable)</span>}</h2>
        {s.changedSinceSync.length === 0 ? <div className="muted">None</div> : (
          <ul>{s.changedSinceSync.map((c) => <li key={`${c.locale}:${c.key}`}><code>{c.key}</code> <span className="muted">[{c.locale}]</span> <s>{c.oldValue ?? '—'}</s> → <strong>{c.newValue ?? '—'}</strong></li>)}</ul>
        )}
      </section>
    </div>
  );
}
