import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import type { Piece, PieceEval, Project, RoundLine } from '../../core/types';
import { buildSimGraph } from '../../sim/graph';
import { applyColor, keyIndex, lineColorList, normalizeHex, pushRecent, stitchColors, unitKeys } from '../colors';
import { addRound, commitRound, createProject, setSpan } from '../project';

const names = { project: 'P', piece: 'Pezzo 1' };

function ballProject(): Project {
  let p = createProject({ kind: 'ring' }, 'it', names);
  const pid = p.pieces[0].id;
  let line = (p.pieces[0].lines[1] as RoundLine).id;
  for (const [t, span] of [['6 mb', 1], ['aum x6', 1], ['(mb, aum) x6', 1], ['18 mb', 3]] as const) {
    p = commitRound(p, pid, line, t).project;
    if (span > 1) p = setSpan(p, pid, line, span);
    if (t !== '18 mb') { const r = addRound(p, pid, line); p = r.project; line = r.lineId; }
  }
  return p;
}
const evals = (p: Project) => new Map(p.pieces.map((pc) => [pc.id, evaluatePiece(pc)]));
const piece = (p: Project): Piece => p.pieces[0];
const ev = (p: Project): PieceEval => evaluatePiece(piece(p));
const roundStitch = (e: PieceEval, round: number, k = 0) => e.rounds.find((r) => r.round === round)!.stitchIds[k];

describe('colori', () => {
  it('colorare un punto, un giro, una parte, tutto', () => {
    const p = ballProject();
    const e = ev(p);
    const s = roundStitch(e, 2, 3);
    expect(unitKeys(piece(p), e, s, 'point')).toHaveLength(1);
    expect(unitKeys(piece(p), e, s, 'round')).toHaveLength(12);
    expect(unitKeys(piece(p), e, s, 'part')).toHaveLength(6 + 12 + 18 * 4);
    expect(unitKeys(piece(p), e, s, 'all')).toHaveLength(6 + 12 + 18 * 4);
    const r = applyColor(p, unitKeys(piece(p), e, s, 'round'), '#C8553D', evals(p));
    const cols = stitchColors(piece(r.project), ev(r.project));
    expect(cols.filter((c) => c === '#C8553D')).toHaveLength(12);
    expect(r.splits).toEqual([]);
  });

  it('colorare un solo giro dentro G4-6 divide la riga in G4 e G5-6 e lo segnala', () => {
    const p = ballProject();
    const e = ev(p);
    const r = applyColor(p, unitKeys(piece(p), e, roundStitch(e, 4), 'round'), '#4A7BD0', evals(p));
    expect(r.splits).toHaveLength(1);
    expect(r.splits[0]).toMatchObject({ from: 4, to: 6, groups: [[4, 4], [5, 6]] });
    const rounds = piece(r.project).lines.filter((l): l is RoundLine => l.type === 'round');
    expect(rounds.map((l) => l.span)).toEqual([1, 1, 1, 1, 2]);
    const e2 = ev(r.project);
    expect(e2.rounds.map((x) => x.count)).toEqual([6, 12, 18, 18, 18, 18]);
    const cols = stitchColors(piece(r.project), e2);
    const r4 = e2.rounds.find((x) => x.round === 4)!.stitchIds;
    const r5 = e2.rounds.find((x) => x.round === 5)!.stitchIds;
    expect(r4.every((id) => cols[id] === '#4A7BD0')).toBe(true);
    expect(r5.every((id) => cols[id] === null)).toBe(true);
  });

  it('dopo la divisione la forma 3D riconosce gli stessi punti (non riparte da capo)', () => {
    const p = ballProject();
    const e = ev(p);
    const before = new Set(buildSimGraph(e).keys);
    const r = applyColor(p, unitKeys(piece(p), e, roundStitch(e, 5), 'round'), '#4A7BD0', evals(p));
    const after = buildSimGraph(ev(r.project)).keys;
    expect(after.every((k) => before.has(k))).toBe(true);
    expect(after).toHaveLength(before.size);
  });

  it('colorare il giro centrale divide in tre: G4, G5, G6', () => {
    const p = ballProject();
    const e = ev(p);
    const r = applyColor(p, unitKeys(piece(p), e, roundStitch(e, 5), 'round'), '#F2C94C', evals(p));
    expect(r.splits[0].groups).toEqual([[4, 4], [5, 5], [6, 6]]);
  });

  it('i colori restano dopo aver modificato il testo del giro e si tolgono con "rimuovi colore"', () => {
    let p = ballProject();
    const e = ev(p);
    const keys = unitKeys(piece(p), e, roundStitch(e, 2, 0), 'point');
    p = applyColor(p, keys, '#2B2B2B', evals(p)).project;
    const line2 = piece(p).lines.filter((l) => l.type === 'round')[1];
    p = commitRound(p, piece(p).id, line2.id, 'inc x6 (12)').project;
    expect(stitchColors(piece(p), ev(p)).filter(Boolean)).toEqual(['#2B2B2B']);
    p = applyColor(p, keys, null, evals(p)).project;
    expect(stitchColors(piece(p), ev(p)).filter(Boolean)).toEqual([]);
    expect((piece(p).lines.filter((l) => l.type === 'round')[1] as RoundLine).colors).toBeUndefined();
  });

  it('chiavi stabili e barretta dei colori della riga', () => {
    let p = ballProject();
    const e = ev(p);
    expect(keyIndex(piece(p), e).size).toBe(6 + 12 + 18 * 4);
    p = applyColor(p, unitKeys(piece(p), e, roundStitch(e, 1, 0), 'point'), '#D63B3B', evals(p)).project;
    p = applyColor(p, unitKeys(piece(p), ev(p), roundStitch(ev(p), 1, 3), 'point'), '#4A7BD0', evals(p)).project;
    expect(lineColorList(piece(p).lines[1])).toEqual(['#D63B3B', '#4A7BD0']);
  });

  it('HEX e colori recenti', () => {
    expect(normalizeHex('c8553d')).toBe('#C8553D');
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('zzz')).toBeNull();
    expect(pushRecent(['#111111', '#222222'], '#222222')).toEqual(['#222222', '#111111']);
  });
});
