import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../evaluate';
import { problemMessage } from '../../messages';
import { countList, pieceFromText, problems } from '../helpers';

const L = (n: number, last = 6) => `Part ${n}\nR1: 6 sc in ring\nR2: inc x6\nR3: (sc, inc) x6\nR4-${last}: 18 sc\n`;
const JOIN = 'ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch';

describe('eval defects', () => {
  it('F1: "sc in each ch across" on a foundation chain must not raise chainMissing', () => {
    const t = 'ch 11\nRow 1: sc in 2nd ch from hook, sc in each ch across\nRow 2: ch 1, turn, sc across';
    expect(problems(t)).toEqual([]);
    expect(countList(t)).toEqual([10, 10]);
  });

  it('F1b: joined chain "sc in each ch around" must work', () => {
    const t = 'ch 20, join with slst\nR1: sc in each ch around\nR2: sc around';
    expect(problems(t)).toEqual([]);
    expect(countList(t)).toEqual([20, 20]);
  });

  it('F2: trailing "ch 1, turn" at the end of a row is a turning chain, not a counted stitch', () => {
    const t = 'ch 11\nRow 1: sc in 2nd ch from hook, sc across, ch 1, turn\nRow 2: sc across, ch 1, turn\nRow 3: sc across';
    expect(countList(t)).toEqual([10, 10, 10]);
    expect(problems(t)).toEqual([]);
  });

  it('F3: leading "ch 3, skip 3" (chain replacing skipped sts) keeps the round at 12', () => {
    const t = 'R1: 6 sc in ring\nR2: inc x6\nR3: ch 3, skip 3, sc around';
    expect(countList(t)).toEqual([6, 12, 12]);
  });

  it('F4: join round number = max(parts)+1 and next round follows with no gap', () => {
    const t = L(1, 6) + L(2, 4) + `R7: ${JOIN}\nR8: sc around`;
    const ev = evaluatePiece(pieceFromText(t));
    const merged = ev.rounds.filter((r) => r.partKey === '1+2').map((r) => r.round);
    expect(merged).toEqual([7, 8]);
  });

  it('F5: Italian messages use correct elided prepositions ("Sulla", not "Su la")', () => {
    const t = L(1) + L(2) + 'R7: ch 4, sc around part 1, sc in each ch, sc around part 2';
    const ps = problems(t);
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) {
      const m = problemMessage(p, 'it');
      expect(m).not.toMatch(/\bSu la\b|\bSu l'/);
    }
    const p1 = problems(L(1) + L(2) + 'R7: ch 4, 9 sc in part 1, sc in each ch, sc around part 2, sc in the other side of the ch');
    expect(problemMessage(p1[0], 'it')).toMatch(/^Sulla parte 1/);
  });

  it('F6: Italian singular "1 resta non lavorato"', () => {
    const ps = problems('R1: 6 sc in ring\nR2: inc x6\nR3: 11 sc');
    const m = problemMessage(ps[0], 'it');
    expect(m).not.toMatch(/1 restano/);
  });

  it('F7: "dec around" on an odd count reports a single problem, not two for the same cause', () => {
    const ps = problems('R1: 6 sc in ring\nR2: inc x6\nR3: 11 sc, inc\nR4: dec around');
    expect(ps.filter((p) => p.round === 4)).toHaveLength(1);
  });

  it('F8: unused current part in a join names the part in the message', () => {
    const t = L(1) + L(2) + 'R7: ch 4, sc around part 1, sc in each ch, sc in the other side of the ch';
    const ps = problems(t).filter((p) => p.code === 'underflow');
    expect(ps.length).toBeGreaterThan(0);
    expect(ps.map((p) => problemMessage(p, 'it')).join('|')).toMatch(/parte 2/);
  });

  it('F9: "sc around to last 2 st, dec" is accepted (rest minus trailing stitches)', () => {
    const t = 'R1: 6 sc in ring\nR2: inc x6\nR3: sc around to last 2 st, dec';
    expect(problems(t)).toEqual([]);
    expect(countList(t)).toEqual([6, 12, 11]);
  });
});
