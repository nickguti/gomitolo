// Pannello dello schema: pezzi, giri (con il numero di punti a destra), note, parti,
// pulsanti per aggiungere, indicatore dei problemi e tastiera dedicata.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { problemMessage } from '../core/messages';
import type { StartSpec } from '../core/types';
import { suggestRounds } from '../editor/suggest';
import { lineColorList } from '../state/colors';
import { roundBodyText } from '../core/canonical';
import { formatLabel, formatStart } from '../core/format';
import type { Lang, Line, PieceEval, Project } from '../core/types';
import { Keyboard } from '../editor/Keyboard';
import type { Key } from '../editor/keys';
import { RoundField, type RoundFieldHandle } from '../editor/RoundField';
import { UI } from '../i18n/ui';
import { IconEye, IconTrash } from './icons';
import { Stepper } from './Stepper';

export interface FocusedProblem { pieceId: string; lineId: string; text: string }

interface Props {
  project: Project;
  lang: Lang;
  pieceId: string;
  evals: Map<string, PieceEval>;
  problemCount: number;
  focus: FocusedProblem | null;
  activeLineId: string | null;
  pickedLineId: string | null;
  draft: string;
  systemKeyboard: boolean;
  onDraft: (v: string) => void;
  onSelectPiece: (id: string) => void;
  onTogglePiece: (id: string) => void;
  onPieceMenu: (id: string) => void;
  onActivate: (lineId: string) => void;
  onEnter: () => void;
  onDone: () => void;
  onSystemKeyboard: () => void;
  onAddRound: () => void;
  onAddNote: () => void;
  onAddJoinPart: () => void;
  onAddPiece: () => void;
  /** null = non serve (meno di due parti da unire) */
  onAddJoinRound: (() => void) | null;
  onDeleteLine: (lineId: string) => void;
  onSpan: (lineId: string, span: number) => void;
  onNote: (lineId: string, text: string) => void;
  onEditPart: (lineId: string) => void;
  onProblems: () => void;
  /** modalità Colora: le righe si selezionano (tocco) o si tolgono (pressione lunga) */
  colorMode?: boolean;
  onRowColor?: (lineId: string, long: boolean) => void;
  /** pannello dei colori, al posto dei pulsanti e della tastiera */
  colorPanel?: ReactNode;
}

/** Barretta colorata accanto alla riga: i colori usati, a strisce. */
function ColorBar({ colors }: { colors: string[] }) {
  if (!colors.length) return null;
  const step = 100 / colors.length;
  const bg = colors.length === 1 ? colors[0] : `linear-gradient(${colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
  return <span className="row__bar" style={{ background: bg }} aria-hidden />;
}

export function PatternPanel(p: Props) {
  const t = UI[p.lang];
  const piece = p.project.pieces.find((x) => x.id === p.pieceId) ?? p.project.pieces[0];
  const ev = p.evals.get(piece.id);
  const field = useRef<RoundFieldHandle>(null);
  const list = useRef<HTMLOListElement>(null);
  const active = piece.lines.find((l) => l.id === p.activeLineId) ?? null;
  const editingRound = active?.type === 'round';
  // tastiera abbassabile: torna su quando si passa a un altro giro
  const [kbHidden, setKbHidden] = useState(false);
  useEffect(() => { setKbHidden(false); }, [p.activeLineId]);
  // riquadro di aiuto per chi inizia
  const [helpOpen, setHelpOpen] = useState(() => localStorage.getItem('gomitolo.help') !== 'seen');
  const closeHelp = () => { localStorage.setItem('gomitolo.help', 'seen'); setHelpOpen(false); };

  // giro precedente nella stessa parte (per i giri pronti) e inizio della parte
  let prevCount: number | null = null;
  let partStart: StartSpec = { type: 'ring' };
  if (active) {
    const idx = piece.lines.findIndex((l) => l.id === active.id);
    for (let i = idx - 1; i >= 0; i--) {
      const l = piece.lines[i];
      if (l.type === 'part') { partStart = l.start; break; }
      if (l.type === 'round' && prevCount === null) {
        const c = ev?.lines[l.id]?.counts;
        const last = c?.[c.length - 1];
        if (last != null) prevCount = last;
      }
    }
    // dopo un giro di unione la parte è già unita: si continua dal giro precedente
  }
  const suggestions = editingRound ? suggestRounds(prevCount, partStart, p.lang) : [];
  let status: { text: string; bad: boolean } | null = null;
  if (editingRound && active && p.draft.trim()) {
    const bad = ev?.problems.find((x) => x.lineId === active.id);
    const c = ev?.lines[active.id]?.counts;
    const last = c?.[c.length - 1];
    status = bad ? { text: problemMessage(bad, p.lang), bad: true } : last != null ? { text: t.statusCount(last), bad: false } : null;
  }
  const writtenRounds = piece.lines.filter((l) => l.type === 'round' && (l.raw.trim() || l.ir?.length)).length;

  // tiene in vista la riga attiva, toccata nel 3D o con un problema
  const target = p.activeLineId ?? p.focus?.lineId ?? p.pickedLineId;
  useEffect(() => {
    if (!target) return;
    const el = list.current?.querySelector(`[data-line="${target}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [target, piece.id]);

  const bad = new Set(ev?.problems.map((x) => x.lineId));
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressFired = useRef(false);
  /** In modalità Colora: tocco = aggiungi, pressione lunga = togli. Altrimenti: tocco normale. */
  const press = (lineId: string, onTap: () => void) => {
    if (!p.colorMode) return { onClick: onTap };
    return {
      onPointerDown: () => {
        pressFired.current = false;
        if (pressTimer.current) clearTimeout(pressTimer.current);
        pressTimer.current = setTimeout(() => { pressFired.current = true; p.onRowColor?.(lineId, true); }, 520);
      },
      onPointerUp: () => {
        if (pressTimer.current) clearTimeout(pressTimer.current);
        if (!pressFired.current) p.onRowColor?.(lineId, false);
      },
      onPointerLeave: () => { if (pressTimer.current) clearTimeout(pressTimer.current); },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    };
  };
  const isBadLine = (id: string) => bad.has(id);
  // numero di ogni parte (Parte 1, Parte 2, ...)
  const partNumber = new Map<string, number>();
  piece.lines.filter((l) => l.type === 'part').forEach((l, i) => partNumber.set(l.id, i + 1));

  const row = (l: Line) => {
    if (l.type === 'part') {
      const title = l.name ?? `${t.part} ${partNumber.get(l.id)}`;
      return (
        <li key={l.id} data-line={l.id}>
          <button type="button" className="row row--part" {...press(l.id, () => p.onEditPart(l.id))}>
            <ColorBar colors={lineColorList(l)} />
            <span className="row__part-title">{title}</span>
            <span className="row__part-start">{formatStart(l.start, p.lang)}</span>
          </button>
        </li>
      );
    }
    if (l.type === 'note') {
      const on = l.id === p.activeLineId;
      return (
        <li key={l.id} data-line={l.id} className={on ? 'is-active' : ''}>
          {on ? (
            <div className="row row--note row--editing">
              <input className="note-field" autoFocus value={p.draft} placeholder={t.notePlaceholder}
                onChange={(e) => p.onNote(l.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') p.onDone(); }} />
              <button type="button" className="icon-btn" aria-label={t.delete} onClick={() => p.onDeleteLine(l.id)}><IconTrash /></button>
              <button type="button" className="btn btn--small" onClick={p.onDone}>{t.done}</button>
            </div>
          ) : (
            <button type="button" className="row row--note" onClick={() => p.onActivate(l.id)}>{l.text || t.notePlaceholder}</button>
          )}
        </li>
      );
    }
    const info = ev?.lines[l.id];
    const label = info ? formatLabel(info.from, info.to, p.lang) : '';
    const counts = (info?.counts ?? []).filter((c): c is number => c !== null);
    const first = counts[0], last = counts[counts.length - 1];
    const countText = info && info.counts.length === 0 ? '' : counts.length === 0 ? '?' : first !== last ? `${first}→${last}` : String(last);
    const on = l.id === p.activeLineId;
    const isBad = bad.has(l.id);
    const focused = p.focus?.lineId === l.id && isBadLine(l.id);
    const empty = !l.raw.trim() && (!l.ir || l.ir.length === 0);
    return (
      <li key={l.id} data-line={l.id} className={`${on ? 'is-active' : ''} ${l.id === p.pickedLineId ? 'is-picked' : ''}`}>
        {on ? (
          <div className={`row row--round row--editing ${isBad ? 'is-bad' : ''}`}>
            <span className="row__label">{label}</span>
            <RoundField ref={field} value={p.draft} onChange={p.onDraft} onEnter={p.onEnter} systemKeyboard={p.systemKeyboard} placeholder={t.roundPlaceholder} />
            <span className="row__count">{countText}</span>
          </div>
        ) : (
          <button type="button" className={`row row--round ${isBad ? 'is-bad' : ''}`} {...press(l.id, () => p.onActivate(l.id))}>
            <ColorBar colors={lineColorList(l)} />
            <span className="row__label">{label}</span>
            <span className={`row__text ${empty ? 'is-empty' : ''}`}>{empty ? t.emptyRound : roundBodyText(l, p.lang)}</span>
            <span className="row__count">{countText}</span>
          </button>
        )}
        {on && (
          <div className="row-tools">
            <span className="row-tools__label">{t.rounds}</span>
            <Stepper value={l.span} min={1} max={99} onChange={(v) => p.onSpan(l.id, v)} label={t.rounds} />
            <button type="button" className="icon-btn" aria-label={t.delete} onClick={() => p.onDeleteLine(l.id)}><IconTrash /></button>
          </div>
        )}
        {focused && <div className="row-problem" role="alert">{p.focus!.text}</div>}
      </li>
    );
  };

  return (
    <div className="pattern">
      <div className="pieces" role="tablist">
        {p.project.pieces.map((pc) => (
          <div key={pc.id} className={`piece-tab ${pc.id === piece.id ? 'is-on' : ''} ${pc.visible ? '' : 'is-hidden'}`}>
            <button type="button" role="tab" aria-selected={pc.id === piece.id} className="piece-tab__name"
              onClick={() => (pc.id === piece.id ? p.onPieceMenu(pc.id) : p.onSelectPiece(pc.id))}>
              {pc.name}
            </button>
            <button type="button" className="piece-tab__eye" aria-label={pc.visible ? t.hide : t.show} onClick={() => p.onTogglePiece(pc.id)}>
              <IconEye off={!pc.visible} />
            </button>
          </div>
        ))}
      </div>

      {helpOpen && writtenRounds < 3 && !p.colorMode && (
        <div className="help-card" role="note">
          <strong>{t.helpTitle}</strong>
          <ol>{t.helpSteps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <button type="button" className="btn btn--small" onClick={closeHelp}>{t.helpOk}</button>
        </div>
      )}
      <ol className="lines" ref={list}>
        {piece.lines.map(row)}
      </ol>

      {p.colorMode ? p.colorPanel : (<>
      {!(editingRound && !kbHidden) && (<>
      <div className="add-row">
        <button type="button" className="btn btn--add" onClick={p.onAddRound}>{t.addRound}</button>
        <button type="button" className="btn btn--add" onClick={p.onAddNote}>{t.addNote}</button>
        <button type="button" className="btn btn--add" onClick={p.onAddJoinPart}>{t.addJoinPart}</button>
        {p.onAddJoinRound && <button type="button" className="btn btn--add btn--join" onClick={p.onAddJoinRound}>{t.addJoinRound}</button>}
        <button type="button" className="btn btn--add" onClick={p.onAddPiece}>{t.addPiece}</button>
      </div>

      <button type="button" className={`problems-bar ${p.problemCount ? 'is-bad' : 'is-ok'}`} onClick={p.onProblems}>
        <span className="problems-bar__dot" aria-hidden />
        {p.problemCount ? t.problems(p.problemCount) : t.noProblems}
      </button>
      </>)}

      {editingRound && (
        <Keyboard lang={p.lang} joinKeys={partNumber.size > 1} onKey={(k: Key) => field.current?.key(k)} onEnter={p.onEnter} onDone={p.onDone} onSystemKeyboard={p.onSystemKeyboard}
          status={status} suggestions={suggestions} onSuggest={(text) => p.onDraft(text)}
          hidden={kbHidden} onHide={() => setKbHidden(true)} onShow={() => setKbHidden(false)} />
      )}
      </>)}
    </div>
  );
}
