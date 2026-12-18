// Gomitolo: schermata iniziale → editor (schema a sinistra, 3D a destra; in verticale 3D sopra).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPdf } from './export/pdf';
import { dataUrlToBlob, shareFile } from './platform/share';
import { deleteProject, duplicateProject, listProjects, loadProject, saveProject, saveThumb, type ProjectSummary } from './storage/db';
import { exportJson, fileBaseName, importJson } from './storage/file';
import { ProjectsScreen } from './ui/ProjectsScreen';
import type { SceneViewer } from './view/viewer';
import { commitRoundText, roundBodyText } from './core/canonical';
import { evaluatePiece } from './core/evaluate';
import { problemWithRound } from './core/messages';
import { parsePatternText } from './core/patternText';
import { newId } from './core/ids';
import type { Lang, Piece, PieceEval, Problem, Project, RoundLine, StartSpec } from './core/types';
import { LANG_NAMES, UI } from './i18n/ui';
import { canRedo, canUndo, initHistory, push, redo, replace, undo, type History } from './state/history';
import {
  addJoinPart, addJoinRound, addNote, addPiece, addRound, commitRound, copyPreviousPartRounds, createProject, unjoinedParts, deleteLine, deletePiece, dropEmptyRounds,
  mapPiece, renamePiece, renameProject, setLang, setNote, setPart, setSpan, toggleVisible, type StartChoice,
} from './state/project';
import { Dialog } from './ui/Dialog';
import { ColorPanel } from './ui/ColorPanel';
import { applyColor, keyIndex, lineKeys, pushRecent, stitchColors, unitKeys, type SelectMode } from './state/colors';
import { formatLabel } from './core/format';
import { IconFile, IconGear, IconHome, IconImage, IconPalette, IconPanel, IconPdf, IconRedo, IconShare, IconUndo, Logo } from './ui/icons';
import { PatternPanel, type FocusedProblem } from './ui/PatternPanel';
import { StartScreen } from './ui/StartScreen';
import { Stepper } from './ui/Stepper';
import { ProjectView, type ViewPiece } from './view/ProjectView';
import { canSelfUpdate, REPO_URL } from './platform/update';
import { UpdateDialog } from './ui/UpdateDialog';
import { useUpdater } from './ui/useUpdater';

const evalCache = new WeakMap<Piece, PieceEval>();
const evalPiece = (pc: Piece): PieceEval => {
  let e = evalCache.get(pc);
  if (!e) { e = evaluatePiece(pc); evalCache.set(pc, e); }
  return e;
};

const colorCache = new WeakMap<Piece, (string | null)[]>();
const keyCache = new WeakMap<Piece, Map<string, number>>();
const colorsOf = (pc: Piece) => { let c = colorCache.get(pc); if (!c) { c = stitchColors(pc, evalPiece(pc)); colorCache.set(pc, c); } return c; };
const keysOf = (pc: Piece) => { let k = keyCache.get(pc); if (!k) { k = keyIndex(pc, evalPiece(pc)); keyCache.set(pc, k); } return k; };

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const h = setTimeout(() => setV(value), ms); return () => clearTimeout(h); }, [value, ms]);
  return v;
}

const committedText = (l: RoundLine, lang: Lang) => (l.ir ? roundBodyText(l, lang) : l.raw);
const isEmptyRound = (l: { type: string; raw?: string; ir?: unknown[] | null }) => l.type === 'round' && !l.raw && (!l.ir || !l.ir.length);

type DialogState =
  | null
  | { kind: 'newPiece' }
  | { kind: 'piece'; id: string; name: string; confirmDelete?: boolean }
  | { kind: 'part'; lineId: string; name: string; start: StartSpec }
  | { kind: 'settings' }
  | { kind: 'export' }
  | { kind: 'project'; name: string };

export default function App() {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('gomitolo.lang') as Lang) || 'it');
  const t = UI[lang];
  const updater = useUpdater();
  const [hist, setHist] = useState<History<Project> | null>(null);
  const project = hist?.present ?? null;
  const [pieceId, setPieceId] = useState<string>('');
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sysKb, setSysKb] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<(FocusedProblem & { index: number }) | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  // modalità Colora
  const [colorMode, setColorMode] = useState(false);
  const [selMode, setSelMode] = useState<SelectMode>('round');
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [recent, setRecent] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('gomitolo.recent') ?? '[]'); } catch { return []; } });
  // progetti salvati e schermata (elenco o nuovo progetto, quando non c'è un progetto aperto)
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | null>(null);
  const viewerRef = useRef<SceneViewer | null>(null);
  const refreshList = useCallback(() => { listProjects().then(setProjects).catch(() => setProjects([])); }, []);
  useEffect(() => { refreshList(); }, [refreshList]);
  // all'avvio riapre l'ultimo progetto lasciato aperto
  const reopened = useRef(false);
  useEffect(() => {
    if (reopened.current) return;
    reopened.current = true;
    const last = localStorage.getItem('gomitolo.last');
    if (last) loadProject(last).then((p) => { if (p) openProjectRef.current?.(p); }).catch(() => undefined);
  }, []);
  const openProjectRef = useRef<((p: Project) => void) | null>(null);

  // solo in sviluppo: carica uno schema scritto come testo (per provare forme e test)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __gomitoloLoad: (text: string) => void }).__gomitoloLoad = (text: string) => {
      const pc: Piece = { id: newId(), name: `${t.piece} 1`, visible: true, lines: parsePatternText(text) };
      const now = Date.now();
      setHist(initHistory({ version: 1, id: newId(), name: t.untitled, lang, pieces: [pc], createdAt: now, updatedAt: now }));
      setPieceId(pc.id);
      setActive(null);
      setResetKey((k) => k + 1);
    };
  });

  const lastThumb = useRef(0);
  useEffect(() => {
    if (!project) return;
    setSaveState('saving');
    const h = setTimeout(() => {
      saveProject(project).then(() => setSaveState('saved')).catch(() => setSaveState(null));
      // anteprima per l'elenco, al massimo ogni 4 secondi
      if (Date.now() - lastThumb.current > 4000 && viewerRef.current) {
        const url = viewerRef.current.snapshot({ width: 400, height: 300, type: 'image/jpeg', quality: 0.82 });
        if (url) { lastThumb.current = Date.now(); saveThumb(project.id, url).catch(() => undefined); }
      }
    }, 700);
    return () => clearTimeout(h);
  }, [project]);

  const piece = project?.pieces.find((p) => p.id === pieceId) ?? project?.pieces[0] ?? null;
  const activeLine = piece?.lines.find((l) => l.id === active) ?? null;

  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

  // anteprima: il giro che stai scrivendo è già interpretato (conteggi e 3D si aggiornano mentre scrivi)
  const preview = useMemo(() => {
    if (!project || !piece || !activeLine || activeLine.type !== 'round') return project;
    if (draft === committedText(activeLine, lang)) return project;
    return mapPiece(project, piece.id, (pc) => commitRoundText(pc, activeLine.id, draft, lang).piece);
  }, [project, piece, activeLine, draft, lang]);

  const evals = useMemo(() => new Map((preview?.pieces ?? []).map((pc) => [pc.id, evalPiece(pc)])), [preview]);
  const problems = useMemo(() => {
    const out: { pieceId: string; problem: Problem }[] = [];
    for (const pc of preview?.pieces ?? []) for (const pr of evals.get(pc.id)?.problems ?? []) out.push({ pieceId: pc.id, problem: pr });
    return out;
  }, [preview, evals]);

  const preview3d = useDebounced(preview, 300);
  // punti selezionati per pezzo (id dei punti), dalla selezione per chiavi
  const selectedByPiece = useMemo(() => {
    const m = new Map<string, Set<number>>();
    for (const pc of preview3d?.pieces ?? []) {
      const idx = keysOf(pc);
      const ids = new Set<number>();
      for (const k of selection) if (k.startsWith(pc.id + '|')) { const id = idx.get(k); if (id !== undefined) ids.add(id); }
      m.set(pc.id, ids);
    }
    return m;
  }, [preview3d, selection]);
  const viewPieces: ViewPiece[] = useMemo(
    () => (preview3d?.pieces ?? []).filter((pc) => pc.visible).map((pc) => ({ id: pc.id, ev: evalPiece(pc), colors: colorsOf(pc), selected: selectedByPiece.get(pc.id) })),
    [preview3d, selectedByPiece],
  );

  // ---- azioni ----
  /** Applica il testo in corso al progetto (senza toccare la cronologia). */
  const withDraft = useCallback((p: Project): Project => {
    if (!piece || !activeLine) return p;
    if (activeLine.type === 'round') {
      if (draft === committedText(activeLine, lang)) return p;
      const r = commitRound(p, piece.id, activeLine.id, draft);
      if (r.notice) setToast(t.renumbered(r.notice.typed, r.notice.actual));
      return r.project;
    }
    if (activeLine.type === 'note' && draft !== activeLine.text) return setNote(p, piece.id, activeLine.id, draft);
    return p;
  }, [piece, activeLine, draft, lang, t]);

  /** Salva il testo in corso e poi applica `fn`, in un solo passo della cronologia. */
  const commitAnd = (fn: (p: Project) => Project) => {
    if (!hist) return;
    setHist(push(hist, fn(withDraft(hist.present))));
  };
  const flush = () => {
    if (!hist) return;
    const n = withDraft(hist.present);
    if (n !== hist.present) setHist(push(hist, n));
  };

  const textOf = (p: Project, pid: string, lineId: string): string => {
    const l = p.pieces.find((x) => x.id === pid)?.lines.find((x) => x.id === lineId);
    if (!l) return '';
    return l.type === 'round' ? committedText(l, lang) : l.type === 'note' ? l.text : '';
  };

  const stopEditing = () => { setActive(null); setSysKb(false); };

  const activate = (lineId: string) => {
    if (!hist || !piece) return;
    const next = withDraft(hist.present);
    if (next !== hist.present) setHist(push(hist, next));
    setActive(lineId);
    setDraft(textOf(next, piece.id, lineId));
    setSysKb(false);
    setFocus(null);
    setPicked(null);
  };

  const done = () => {
    if (!hist || !piece) return;
    setHist(push(hist, dropEmptyRounds(withDraft(hist.present), piece.id)));
    stopEditing();
  };

  /** ↵: salva e passa al giro successivo (o ne crea uno nuovo). */
  const enter = () => {
    if (!hist || !piece || !active) return;
    let next = withDraft(hist.present);
    const pc = next.pieces.find((x) => x.id === piece.id)!;
    const idx = pc.lines.findIndex((l) => l.id === active);
    const after = pc.lines[idx + 1];
    let target: string;
    if (after && after.type === 'round') target = after.id;
    else { const r = addRound(next, piece.id, active); next = r.project; target = r.lineId; }
    setHist(push(hist, next));
    setActive(target);
    setDraft(textOf(next, piece.id, target));
  };

  const addAndEdit = (fn: (p: Project) => { project: Project; lineId: string }) => {
    if (!hist || !piece) return;
    const r = fn(withDraft(hist.present));
    setHist(push(hist, r.project));
    setActive(r.lineId);
    setDraft('');
    setSysKb(false);
    setFocus(null);
  };

  const doUndo = () => { if (hist && canUndo(hist)) { stopEditing(); setFocus(null); setHist(undo(hist)); } };
  const doRedo = () => { if (hist && canRedo(hist)) { stopEditing(); setFocus(null); setHist(redo(hist)); } };

  // Ctrl+Z / Ctrl+Y sul PC
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const changeLang = (l: Lang) => {
    localStorage.setItem('gomitolo.lang', l);
    setLangState(l);
    if (!hist) return;
    const next = withDraft(hist.present);
    const base = next === hist.present ? hist : push(hist, next);
    setHist(replace(base, setLang(next, l)));
    if (active && piece) {
      const line = next.pieces.find((x) => x.id === piece.id)?.lines.find((x) => x.id === active);
      if (line?.type === 'round') setDraft(committedText(line, l));
    }
  };

  /** Indicatore dei problemi: porta alla riga sbagliata, poi alla successiva. */
  const nextProblem = () => {
    if (!problems.length) { setFocus(null); return; }
    const i = focus ? (focus.index + 1) % problems.length : 0;
    const { pieceId: pid, problem } = problems[i];
    flush();
    stopEditing();
    setPieceId(pid);
    setPanelOpen(true);
    setFocus({ index: i, pieceId: pid, lineId: problem.lineId, text: problemWithRound(problem, lang) });
  };

  const openProject = (p: Project) => {
    setHist(initHistory(p));
    setPieceId(p.pieces[0]?.id ?? '');
    setActive(null);
    setDraft('');
    setFocus(null);
    setColorMode(false);
    setSelection(new Set());
    setResetKey((k) => k + 1);
    lastThumb.current = 0;
    localStorage.setItem('gomitolo.last', p.id);
    if (p.lang !== lang) { setLangState(p.lang); localStorage.setItem('gomitolo.lang', p.lang); }
  };
  useEffect(() => { openProjectRef.current = openProject; });
  /** Torna all'elenco dei progetti (salvando subito, con un'anteprima aggiornata). */
  const goHome = async () => {
    if (hist) {
      const p = withDraft(hist.present);
      await saveProject(p);
      const url = viewerRef.current?.snapshot({ width: 400, height: 300, type: 'image/jpeg', quality: 0.82 });
      if (url) await saveThumb(p.id, url);
    }
    stopEditing();
    setColorMode(false);
    setHist(null);
    setCreating(false);
    localStorage.removeItem('gomitolo.last');
    refreshList();
  };
  const doExport = async (kind: 'pdf' | 'png' | 'json') => {
    if (!hist) return;
    const p = withDraft(hist.present);
    if (p !== hist.present) setHist(push(hist, p));
    setDialog(null);
    setToast(t.exporting);
    try {
      const base = fileBaseName(p.name);
      let blob: Blob, name: string;
      if (kind === 'json') { blob = new Blob([exportJson(p)], { type: 'application/json' }); name = `${base}.json`; }
      else {
        if (kind === 'png') {
          const img = viewerRef.current?.snapshot({ width: 1600, height: 1200, type: 'image/png' }) ?? null;
          if (!img) return;
          blob = dataUrlToBlob(img); name = `${base}.png`;
        } else {
          // nel PDF basta un JPEG: il file resta leggero
          const img = viewerRef.current?.snapshot({ width: 1400, height: 1050, type: 'image/jpeg', quality: 0.9 }) ?? null;
          blob = await buildPdf(p, lang, img); name = `${base}.pdf`;
        }
      }
      const r = await shareFile(blob, name, p.name);
      setToast(r === 'downloaded' ? t.downloaded(name) : null);
    } catch {
      setToast(null);
    }
  };

  const startProject = (c: StartChoice) => {
    const p = createProject(c, lang, { project: t.untitled, piece: `${t.piece} 1` });
    setCreating(false);
    localStorage.setItem('gomitolo.last', p.id);
    saveProject(p).catch(() => undefined);
    setHist(initHistory(p));
    setPieceId(p.pieces[0].id);
    setActive(p.pieces[0].lines.find(isEmptyRound)?.id ?? null);
    setDraft('');
    setFocus(null);
    setResetKey((k) => k + 1);
  };

  // ---- colori ----
  const toggleSelection = (keys: string[], remove: boolean) => {
    setSelection((sel) => {
      const next = new Set(sel);
      for (const k of keys) { if (remove) next.delete(k); else next.add(k); }
      return next;
    });
  };
  const enterColorMode = () => { flush(); stopEditing(); setFocus(null); setColorMode(true); setPanelOpen(true); };
  const exitColorMode = () => { setColorMode(false); setSelection(new Set()); };
  const colorRow = (lineId: string, long: boolean) => {
    if (!piece) return;
    const ev = evalPiece(piece);
    let keys = lineKeys(piece, ev, lineId);
    if (!keys.length) {
      // intestazione di parte: la sua catenella di base
      keys = ev.stitches.filter((x) => x.foundation).map((x) => [...keysOf(piece).entries()].find(([, id]) => id === x.id)?.[0]).filter((k): k is string => !!k && k.includes(`|P|${lineId}|`));
    }
    if ((selMode === 'part' || selMode === 'all') && keys.length) {
      const first = keysOf(piece).get(keys[0]);
      if (first !== undefined) keys = unitKeys(piece, ev, first, selMode);
    }
    toggleSelection(keys, long);
  };
  const applySelectedColor = (color: string | null) => {
    if (!hist || !preview) return;
    if (!selection.size) { setToast(t.selectFirst); return; }
    const evs = new Map(hist.present.pieces.map((pc) => [pc.id, evalPiece(pc)]));
    const r = applyColor(hist.present, selection, color, evs);
    setHist(push(hist, r.project));
    if (color) {
      const rec = pushRecent(recent, color);
      setRecent(rec);
      localStorage.setItem('gomitolo.recent', JSON.stringify(rec));
    }
    if (r.splits.length) {
      const sp = r.splits[0];
      const parts = sp.groups.map(([a, b]) => formatLabel(a, b, lang));
      setToast(t.splitNotice(formatLabel(sp.from, sp.to, lang), parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${t.and} ${parts[parts.length - 1]}` : parts[0]));
      setSelection(new Set()); // le righe divise hanno chiavi nuove
    }
  };
  const selectAll = () => {
    if (!project) return;
    const keys: string[] = [];
    for (const pc of project.pieces) if (pc.visible) keys.push(...keysOf(pc).keys());
    setSelection(new Set(keys));
  };

  // ---- schermata iniziale ----
  if (!project || !piece || !hist) {
    const showStart = creating || (projects !== null && projects.length === 0);
    return (
      <div className="app app--start">
        <header className="topbar">
          <div className="brand">
            {creating && projects && projects.length > 0 && (
              <button type="button" className="icon-btn" aria-label={t.home} onClick={() => setCreating(false)}><IconHome /></button>
            )}
            <Logo /> {t.appName}
          </div>
          <div className="topbar__tools">
            {(['it', 'es', 'en'] as Lang[]).map((l) => (
              <button key={l} type="button" className={`chip ${lang === l ? 'chip--on' : ''}`} onClick={() => changeLang(l)}>{l.toUpperCase()}</button>
            ))}
          </div>
        </header>
        {showStart ? <StartScreen lang={lang} onStart={startProject} /> : projects === null ? null : (
          <ProjectsScreen lang={lang} projects={projects}
            onOpen={(id) => loadProject(id).then((p) => p && openProject(p))}
            onNew={() => setCreating(true)}
            onDuplicate={(id) => duplicateProject(id, t.copySuffix).then(refreshList)}
            onDelete={(id) => deleteProject(id).then(refreshList)}
            onImport={async (file) => {
              const r = importJson(await file.text());
              if (!r.ok) { setToast(t.importError[r.error]); return; }
              await saveProject(r.project);
              setToast(t.imported(r.project.name));
              refreshList();
            }} />
        )}
        <footer className="about about--home">
          <span>Gomitolo · {t.aboutVersion(updater.version)}</span>
          {canSelfUpdate() && (
            <button type="button" className="chip" disabled={updater.state.kind === 'checking'} onClick={() => updater.check(true)}>
              {updater.state.kind === 'checking' ? t.updChecking : t.updCheck}
            </button>
          )}
        </footer>
        {toast && <div className="toast" role="status">{toast}</div>}
        <UpdateDialog state={updater.state} t={t} onStart={updater.start} onClose={updater.dismiss} />
      </div>
    );
  }

  const editing = !!activeLine && activeLine.type === 'round';

  return (
    <div className={`app ${panelOpen ? '' : 'is-panel-closed'} ${editing ? 'is-editing' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <button type="button" className="icon-btn" aria-label={t.home} title={t.home} onClick={goHome}><IconHome /></button>
          <button type="button" className="brand__name" onClick={() => setDialog({ kind: 'project', name: project.name })}>{project.name}</button>
        </div>
        <div className="topbar__tools">
          {saveState === 'saved' && <span className="save-dot" aria-live="polite">✓ {t.saved}</span>}
          <button type="button" className="icon-btn" aria-label={t.export} title={t.export} onClick={() => { flush(); stopEditing(); setDialog({ kind: 'export' }); }}><IconShare /></button>
          <button type="button" className={`icon-btn ${colorMode ? 'is-on' : ''}`} aria-label={t.color} aria-pressed={colorMode} title={t.color} onClick={() => (colorMode ? exitColorMode() : enterColorMode())}><IconPalette /></button>
          <button type="button" className="icon-btn" aria-label={t.undo} title={t.undo} disabled={!canUndo(hist)} onClick={doUndo}><IconUndo /></button>
          <button type="button" className="icon-btn" aria-label={t.redo} title={t.redo} disabled={!canRedo(hist)} onClick={doRedo}><IconRedo /></button>
          <button type="button" className="icon-btn" aria-label={panelOpen ? t.panelHide : t.panelShow} onClick={() => setPanelOpen((o) => !o)}><IconPanel open={panelOpen} /></button>
          <button type="button" className="icon-btn" aria-label={t.settings} onClick={() => setDialog({ kind: 'settings' })}><IconGear /></button>
        </div>
      </header>

      <main className="layout">
        {panelOpen && (
          <section className="panel">
            <PatternPanel
              project={preview!}
              lang={lang}
              pieceId={piece.id}
              evals={evals}
              problemCount={problems.length}
              focus={focus}
              activeLineId={active}
              pickedLineId={picked}
              draft={draft}
              systemKeyboard={sysKb}
              onDraft={setDraft}
              onSelectPiece={(id) => { flush(); stopEditing(); setPieceId(id); setFocus(null); }}
              onTogglePiece={(id) => commitAnd((p) => toggleVisible(p, id))}
              onPieceMenu={(id) => setDialog({ kind: 'piece', id, name: project.pieces.find((x) => x.id === id)?.name ?? '' })}
              onActivate={activate}
              onEnter={enter}
              onDone={done}
              onSystemKeyboard={() => setSysKb((s) => !s)}
              onAddRound={() => addAndEdit((p) => addRound(p, piece.id, active))}
              onAddNote={() => addAndEdit((p) => addNote(p, piece.id, active))}
              onAddJoinPart={() => addAndEdit((p) => addJoinPart(p, piece.id))}
              onAddPiece={() => { flush(); stopEditing(); setDialog({ kind: 'newPiece' }); }}
              onAddJoinRound={(() => {
                const unj = unjoinedParts(piece, evals.get(piece.id) ?? { rounds: [] });
                if (unj.length < 2) return null;
                return () => {
                  const r = addJoinRound(withDraft(hist.present), piece.id, unj[0], unj[1]);
                  setHist(push(hist, r.project));
                  setActive(r.lineId);
                  setDraft(textOf(r.project, piece.id, r.lineId));
                  setSysKb(false);
                  setFocus(null);
                };
              })()}
              onDeleteLine={(id) => { setHist(push(hist, deleteLine(hist.present, piece.id, id))); stopEditing(); }}
              onSpan={(id, s) => commitAnd((p) => setSpan(p, piece.id, id, s))}
              onNote={(_id, text) => setDraft(text)}
              onEditPart={(id) => {
                const l = piece.lines.find((x) => x.id === id);
                if (l?.type === 'part') { flush(); stopEditing(); setDialog({ kind: 'part', lineId: id, name: l.name ?? '', start: l.start }); }
              }}
              onProblems={nextProblem}
              colorMode={colorMode}
              onRowColor={colorRow}
              colorPanel={
                <ColorPanel lang={lang} mode={selMode} onMode={setSelMode} count={selectedByPiece.size ? [...selectedByPiece.values()].reduce((a, s) => a + s.size, 0) : 0}
                  recent={recent} onApply={applySelectedColor} onClear={() => setSelection(new Set())} onSelectAll={selectAll} onClose={exitColorMode} />
              }
            />
          </section>
        )}
        <section className="view">
          <ProjectView pieces={viewPieces} lang={lang} resetKey={resetKey} tipResetKey={active ?? ''} colorMode={colorMode} onViewer={(v) => { viewerRef.current = v; }}
            onPick={(pk) => {
              if (!pk) { setPicked(null); return; }
              if (colorMode) {
                const pc = project.pieces.find((x) => x.id === pk.pieceId);
                if (!pc) return;
                if (pk.pieceId !== piece.id) setPieceId(pk.pieceId);
                toggleSelection(unitKeys(pc, evalPiece(pc), pk.stitchId, selMode), pk.long);
                return;
              }
              if (pk.pieceId !== piece.id) { flush(); stopEditing(); setPieceId(pk.pieceId); }
              setPicked(pk.lineId);
              setPanelOpen(true);
            }}>
            <button type="button" className="chip view__reset" onClick={() => setResetKey((x) => x + 1)}>{t.recalc}</button>
          </ProjectView>
        </section>
      </main>

      {toast && <div className="toast" role="status">{toast}</div>}

      {dialog?.kind === 'newPiece' && (
        <div className="dialog-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) setDialog(null); }}>
          <div className="dialog dialog--wide" role="dialog" aria-modal="true">
            <StartScreen compact lang={lang} onCancel={() => setDialog(null)} onStart={(c) => {
              const r = addPiece(hist.present, `${t.piece} ${project.pieces.length + 1}`, c);
              setHist(push(hist, r.project));
              setPieceId(r.pieceId);
              const pc = r.project.pieces.find((x) => x.id === r.pieceId)!;
              setActive(pc.lines.find(isEmptyRound)?.id ?? null);
              setDraft('');
              setDialog(null);
            }} />
          </div>
        </div>
      )}

      {dialog?.kind === 'piece' && (
        <Dialog title={t.pieceName} onClose={() => setDialog(null)} actions={
          dialog.confirmDelete ? (
            <>
              <button type="button" className="btn" onClick={() => setDialog({ ...dialog, confirmDelete: false })}>{t.cancel}</button>
              <button type="button" className="btn btn--danger" onClick={() => {
                setHist(push(hist, deletePiece(hist.present, dialog.id)));
                setPieceId(project.pieces.find((x) => x.id !== dialog.id)?.id ?? '');
                stopEditing();
                setDialog(null);
              }}>{t.deletePiece}</button>
            </>
          ) : (
            <>
              {project.pieces.length > 1 && <button type="button" className="btn btn--danger-outline" onClick={() => setDialog({ ...dialog, confirmDelete: true })}>{t.deletePiece}</button>}
              <button type="button" className="btn btn--primary" onClick={() => { commitAnd((p) => renamePiece(p, dialog.id, dialog.name)); setDialog(null); }}>{t.ok}</button>
            </>
          )}>
          {dialog.confirmDelete
            ? <p>{t.confirmDeletePiece(project.pieces.find((x) => x.id === dialog.id)?.name ?? '')}</p>
            : <input className="text-field" autoFocus value={dialog.name} onChange={(e) => setDialog({ ...dialog, name: e.target.value })} />}
        </Dialog>
      )}

      {dialog?.kind === 'project' && (
        <Dialog title={t.project} onClose={() => setDialog(null)} actions={
          <button type="button" className="btn btn--primary" onClick={() => { commitAnd((p) => renameProject(p, dialog.name)); setDialog(null); }}>{t.ok}</button>
        }>
          <input className="text-field" autoFocus value={dialog.name} onChange={(e) => setDialog({ ...dialog, name: e.target.value })} />
        </Dialog>
      )}

      {dialog?.kind === 'part' && (
        <Dialog title={t.part} onClose={() => setDialog(null)} actions={
          <button type="button" className="btn btn--primary" onClick={() => {
            commitAnd((p) => setPart(p, piece.id, dialog.lineId, { name: dialog.name, start: dialog.start }));
            setDialog(null);
          }}>{t.ok}</button>
        }>
          <label className="field-label">{t.partName}</label>
          <input className="text-field" value={dialog.name} onChange={(e) => setDialog({ ...dialog, name: e.target.value })} />
          {(() => {
            const parts = piece.lines.filter((l) => l.type === 'part');
            const idx = parts.findIndex((l) => l.id === dialog.lineId);
            if (idx < 1) return null;
            const prev = parts[idx - 1];
            const prevName = (prev.type === 'part' && prev.name) || `${t.part} ${idx}`;
            return (
              <button type="button" className="btn btn--add" onClick={() => {
                commitAnd((p) => copyPreviousPartRounds(p, piece.id, dialog.lineId));
                setDialog(null);
              }}>{t.copyRounds(prevName)}</button>
            );
          })()}
          <label className="field-label">{t.startOf}</label>
          <div className="seg">
            {(['ring', 'chain', 'oval'] as const).map((k) => (
              <button key={k} type="button" className={`seg__btn ${dialog.start.type === k ? 'is-on' : ''}`}
                onClick={() => setDialog({ ...dialog, start: k === 'ring' ? { type: 'ring' } : k === 'chain' ? { type: 'chain', count: 15, joined: false } : { type: 'oval', count: 8 } })}>
                {k === 'ring' ? t.startRing : k === 'chain' ? t.startChain : t.startOval}
              </button>
            ))}
          </div>
          {dialog.start.type !== 'ring' && (
            <>
              <label className="field-label">{t.chainCount}</label>
              <Stepper value={dialog.start.count} min={2} max={300} label={t.chainCount}
                onChange={(v) => setDialog({ ...dialog, start: { ...(dialog.start as Exclude<StartSpec, { type: 'ring' }>), count: v } })} />
            </>
          )}
          {dialog.start.type === 'chain' && (
            <div className="seg">
              <button type="button" className={`seg__btn ${!dialog.start.joined ? 'is-on' : ''}`} onClick={() => setDialog({ ...dialog, start: { type: 'chain', count: (dialog.start as { count: number }).count, joined: false } })}>{t.rows}</button>
              <button type="button" className={`seg__btn ${dialog.start.joined ? 'is-on' : ''}`} onClick={() => setDialog({ ...dialog, start: { type: 'chain', count: (dialog.start as { count: number }).count, joined: true } })}>{t.joinedRound}</button>
            </div>
          )}
        </Dialog>
      )}

      {dialog?.kind === 'settings' && (
        <Dialog title={t.settings} onClose={() => setDialog(null)} actions={
          <button type="button" className="btn btn--primary" onClick={() => setDialog(null)}>{t.close}</button>
        }>
          <label className="field-label">{t.language}</label>
          <div className="seg seg--column">
            {(['it', 'es', 'en'] as Lang[]).map((l) => (
              <button key={l} type="button" className={`seg__btn ${lang === l ? 'is-on' : ''}`} onClick={() => changeLang(l)}>{LANG_NAMES[l]}</button>
            ))}
          </div>
          <label className="field-label">{t.aboutTitle}</label>
          <div className="about">
            <strong>Gomitolo · {t.aboutVersion(updater.version)}</strong>
            {canSelfUpdate() && (
              <button type="button" className="btn" disabled={updater.state.kind === 'checking'} onClick={() => { setDialog(null); void updater.check(true); }}>
                {updater.state.kind === 'checking' ? t.updChecking : t.updCheck}
              </button>
            )}
            <span>{t.aboutBy}</span>
            <span>{t.aboutLicense}</span>
            <a href={REPO_URL} target="_blank" rel="noreferrer">{t.aboutSource}</a>
          </div>
        </Dialog>
      )}

      {dialog?.kind === 'export' && (
        <Dialog title={t.export} onClose={() => setDialog(null)} actions={
          <button type="button" className="btn" onClick={() => setDialog(null)}>{t.cancel}</button>
        }>
          <div className="export-list">
            <button type="button" className="export-item" onClick={() => doExport('pdf')}><IconPdf /><strong>{t.exportPdf}</strong><span>{t.exportPdfHint}</span></button>
            <button type="button" className="export-item" onClick={() => doExport('png')}><IconImage /><strong>{t.exportPng}</strong><span>{t.exportPngHint}</span></button>
            <button type="button" className="export-item" onClick={() => doExport('json')}><IconFile /><strong>{t.exportJson}</strong><span>{t.exportJsonHint}</span></button>
          </div>
        </Dialog>
      )}
        <UpdateDialog state={updater.state} t={t} onStart={updater.start} onClose={updater.dismiss} />
    </div>
  );
}
