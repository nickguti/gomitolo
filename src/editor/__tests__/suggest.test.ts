import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { parseRound } from '../../core/parseRound';
import type { Line, StartSpec } from '../../core/types';
import { suggestRounds } from '../suggest';

/** Prova un suggerimento: giri precedenti + il giro suggerito → conteggio e nessun problema. */
function check(start: StartSpec, before: string[], text: string) {
  const lines: Line[] = [{ id: 'p', type: 'part', start }, ...[...before, text].map((t, i): Line => ({ id: `l${i}`, type: 'round', span: 1, ir: parseRound(t).ir, raw: t }))];
  const ev = evaluatePiece({ lines });
  return { count: ev.rounds[ev.rounds.length - 1].count, problems: ev.problems };
}

describe('suggerimenti del giro', () => {
  it('primo giro: anello magico', () => {
    expect(suggestRounds(null, { type: 'ring' }, 'it').map((s) => s.text)).toEqual(["6 mb nell'anello", "8 mb nell'anello", "5 mb nell'anello"]);
  });
  it('dopo 12: aumenti (18), dritto (12), diminuzioni (6), raddoppio (24)', () => {
    expect(suggestRounds(12, { type: 'ring' }, 'it')).toEqual([
      { text: '(mb, aum) x6', count: 18 },
      { text: 'mb in ogni punto', count: 12 },
      { text: 'dim x6', count: 6 },
      { text: 'aum in ogni punto', count: 24 },
    ]);
  });
  it('ogni suggerimento dà davvero il conteggio annunciato, senza problemi', () => {
    const ring: StartSpec = { type: 'ring' };
    let before = ['6 sc in ring'];
    let prev = 6;
    for (let r = 0; r < 6; r++) {
      for (const s of suggestRounds(prev, ring, 'en')) expect(check(ring, before, s.text), `${prev} → ${s.text}`).toEqual({ count: s.count, problems: [] });
      const grow = suggestRounds(prev, ring, 'en')[0];
      before = [...before, grow.text];
      prev = grow.count;
    }
    for (const start of [{ type: 'chain', count: 15, joined: false }, { type: 'chain', count: 20, joined: true }, { type: 'oval', count: 8 }, { type: 'oval', count: 6 }] as StartSpec[]) {
      for (const s of suggestRounds(null, start, 'en')) expect(check(start, [], s.text), JSON.stringify(start)).toEqual({ count: s.count, problems: [] });
    }
  });
});
