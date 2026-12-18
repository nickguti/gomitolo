import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { roundBodyText } from '../../core/canonical';
import type { PartLine, Project, RoundLine } from '../../core/types';
import { addJoinPart, addJoinRound, addRound, commitRound, copyPreviousPartRounds, createProject, setSpan, unjoinedParts } from '../project';

const names = { project: 'Gambe', piece: 'Corpo' };

/** Scrive un giro nella riga indicata e ne aggiunge una nuova dopo; restituisce l'id della nuova. */
function write(p: Project, line: string, text: string, span = 1): { p: Project; next: string } {
  const pid = p.pieces[0].id;
  p = commitRound(p, pid, line, text).project;
  if (span > 1) p = setSpan(p, pid, line, span);
  const r = addRound(p, pid, line);
  return { p: r.project, next: r.lineId };
}

describe('parti unite dall\'editor', () => {
  it('Parte 1 → copia nella Parte 2 → giro di unione → corpo: conteggi del test di accettazione', () => {
    let p = createProject({ kind: 'ring' }, 'en', names);
    const pid = p.pieces[0].id;
    let line = (p.pieces[0].lines[1] as RoundLine).id;
    for (const [t, span] of [['6 sc', 1], ['inc x6', 1], ['(sc, inc) x6', 1], ['18 sc', 3]] as const) ({ p, next: line } = write(p, line, t, span));
    // "+ parte da unire" e copia dei giri della Parte 1
    const jp = addJoinPart(p, pid);
    p = jp.project;
    const part2 = p.pieces[0].lines.filter((l): l is PartLine => l.type === 'part')[1];
    p = copyPreviousPartRounds(p, pid, part2.id);
    let ev = evaluatePiece(p.pieces[0]);
    expect(unjoinedParts(p.pieces[0], ev)).toEqual([1, 2]);
    // giro di unione pronto
    const jr = addJoinRound(p, pid, 1, 2);
    p = jr.project;
    expect(roundBodyText(p.pieces[0].lines.find((l) => l.id === jr.lineId) as RoundLine, 'en'))
      .toBe('ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch');
    line = addRound(p, pid, jr.lineId).lineId;
    p = addRound(p, pid, jr.lineId).project;
    line = p.pieces[0].lines[p.pieces[0].lines.length - 1].id;
    for (const [t, span] of [['sc around', 3], ['(9 sc, dec) x4', 1], ['(8 sc, dec) x4', 1]] as const) ({ p, next: line } = write(p, line, t, span));
    ev = evaluatePiece(p.pieces[0]);
    expect(ev.problems).toEqual([]);
    expect(ev.rounds.map((r) => r.count)).toEqual([6, 12, 18, 18, 18, 18, 6, 12, 18, 18, 18, 18, 44, 44, 44, 44, 40, 36]);
    expect(ev.rounds.map((r) => r.round)).toEqual([1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(unjoinedParts(p.pieces[0], ev)).toEqual([]);
  });

  it('la copia mantiene i giri già scritti nella Parte 2 e non tocca la Parte 1', () => {
    let p = createProject({ kind: 'ring' }, 'it', names);
    const pid = p.pieces[0].id;
    let line = (p.pieces[0].lines[1] as RoundLine).id;
    ({ p, next: line } = write(p, line, '6 mb'));
    ({ p } = write(p, line, 'aum x6'));
    p = addJoinPart(p, pid).project;
    const part2 = p.pieces[0].lines.filter((l) => l.type === 'part')[1];
    const before = p.pieces[0].lines.slice(0, 3).map((l) => l.id);
    p = copyPreviousPartRounds(p, pid, part2.id);
    expect(p.pieces[0].lines.slice(0, 3).map((l) => l.id)).toEqual(before);
    const ev = evaluatePiece(p.pieces[0]);
    expect(ev.rounds.map((r) => r.count)).toEqual([6, 12, 6, 12]);
    // id nuovi per le copie
    const ids = p.pieces[0].lines.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
