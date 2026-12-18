import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { canRedo, canUndo, initHistory, push, redo, undo } from '../history';
import {
  addJoinPart, addNote, addPiece, addRound, commitRound, createProject, deleteLine, deletePiece, dropEmptyRounds,
  renamePiece, setLang, setSpan, toggleVisible,
} from '../project';
import type { Project, RoundLine } from '../../core/types';

const names = { project: 'Prova', piece: 'Pezzo 1' };
const counts = (p: Project, i = 0) => evaluatePiece(p.pieces[i]).rounds.map((r) => r.count);

/** Scrive i giri uno dopo l'altro come con la tastiera: ↵ dopo ogni giro. */
function typeRounds(p: Project, texts: string[]): Project {
  const pid = p.pieces[0].id;
  let line = (p.pieces[0].lines.find((l) => l.type === 'round') as RoundLine).id;
  texts.forEach((t, k) => {
    p = commitRound(p, pid, line, t).project;
    if (k < texts.length - 1) { const r = addRound(p, pid, line); p = r.project; line = r.lineId; }
  });
  return p;
}

describe('progetto', () => {
  it('nuovo progetto ad anello: una parte e un primo giro vuoto, senza problemi', () => {
    const p = createProject({ kind: 'ring' }, 'it', names);
    expect(p.pieces).toHaveLength(1);
    expect(p.pieces[0].lines.map((l) => l.type)).toEqual(['part', 'round']);
    expect(evaluatePiece(p.pieces[0]).problems).toEqual([]);
  });

  it('il giro vuoto mostra il numero successivo ma non conta', () => {
    const p = createProject({ kind: 'ring' }, 'it', names);
    const ev = evaluatePiece(p.pieces[0]);
    const line = p.pieces[0].lines[1];
    expect(ev.lines[line.id].from).toBe(1);
    expect(ev.rounds).toHaveLength(0);
  });

  it('scrivere giro per giro: 6, 12, 18, 18×3', () => {
    let p = createProject({ kind: 'ring' }, 'it', names);
    p = typeRounds(p, ['6 mb', 'aum x6', '(mb, aum) x6', '18 mb']);
    const last = p.pieces[0].lines[p.pieces[0].lines.length - 1];
    p = setSpan(p, p.pieces[0].id, last.id, 3);
    expect(counts(p)).toEqual([6, 12, 18, 18, 18, 18]);
    expect((p.pieces[0].lines[1] as RoundLine).raw).toBe("6 mb nell'anello");
  });

  it('modelli e inizi a catenella / ovale', () => {
    expect(counts(createProject({ kind: 'template', template: 'sphere', size: 'M' }, 'it', names))).toEqual([6, 12, 18, 24, 24, 24, 18, 12, 6]);
    const ch = createProject({ kind: 'chain', count: 11, joined: false }, 'it', names);
    expect(counts(typeRounds(ch, ['10 mb', '10 mb']))).toEqual([10, 10]);
    const ov = createProject({ kind: 'oval', count: 6 }, 'it', names);
    expect(counts(typeRounds(ov, ['mb, 3 mb, 3 mb nello stesso punto, 3 mb, 2 mb nello stesso punto']))).toEqual([12]);
  });

  it('+ parte da unire, + nota, + nuovo pezzo, rinomina, mostra/nascondi, elimina', () => {
    let p = createProject({ kind: 'ring' }, 'it', names);
    const pid = p.pieces[0].id;
    p = addJoinPart(p, pid).project;
    expect(p.pieces[0].lines.map((l) => l.type)).toEqual(['part', 'round', 'part', 'round']);
    p = addNote(p, pid, null).project;
    expect(p.pieces[0].lines[4].type).toBe('note');
    const r = addPiece(p, 'Braccio', { kind: 'ring' });
    p = r.project;
    expect(p.pieces.map((x) => x.name)).toEqual(['Pezzo 1', 'Braccio']);
    p = renamePiece(p, r.pieceId, 'Braccio sinistro');
    p = toggleVisible(p, r.pieceId);
    expect(p.pieces[1]).toMatchObject({ name: 'Braccio sinistro', visible: false });
    p = deletePiece(p, r.pieceId);
    expect(p.pieces).toHaveLength(1);
    expect(deletePiece(p, pid).pieces).toHaveLength(1); // l'ultimo pezzo non si elimina
  });

  it('la prima intestazione non si elimina; i giri vuoti si tolgono alla chiusura', () => {
    let p = createProject({ kind: 'ring' }, 'it', names);
    const pid = p.pieces[0].id;
    expect(deleteLine(p, pid, p.pieces[0].lines[0].id).pieces[0].lines).toHaveLength(2);
    p = addRound(p, pid, null).project;
    expect(p.pieces[0].lines).toHaveLength(3);
    p = dropEmptyRounds(p, pid);
    expect(p.pieces[0].lines).toHaveLength(1);
  });

  it('cambiare lingua non cambia lo schema, solo come si legge', () => {
    let p = typeRounds(createProject({ kind: 'ring' }, 'it', names), ['6 mb', 'aum x6']);
    p = setLang(p, 'es');
    expect(p.lang).toBe('es');
    expect(counts(p)).toEqual([6, 12]);
  });
});

describe('annulla e ripeti', () => {
  it('annulla, ripeti, e un nuovo passo cancella il ripeti', () => {
    let h = initHistory(1);
    h = push(h, 2);
    h = push(h, 3);
    expect(canUndo(h)).toBe(true);
    h = undo(h);
    expect(h.present).toBe(2);
    h = redo(h);
    expect(h.present).toBe(3);
    h = undo(undo(h));
    expect(h.present).toBe(1);
    expect(canUndo(h)).toBe(false);
    h = push(h, 9);
    expect(canRedo(h)).toBe(false);
    expect(h.past).toEqual([1]);
  });
  it('lo stesso stato non crea un passo', () => {
    const h = initHistory({ a: 1 });
    expect(push(h, h.present)).toBe(h);
  });
});
