import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { roundLineText } from '../../canonical';
import { evaluatePiece } from '../../evaluate';
import { parsePatternText } from '../../patternText';
import { countList, problems } from '../helpers';

const base = 'Rnd 1: 6 sc in MR\nRnd 2: inc around\n'; // 6 then 12

describe('EN phrasing defects', () => {
  it('1. "Rnd 1 - 6 sc in MR": dash separator after the label is not a range', () => {
    const p = parseRound('Rnd 1 – 6 sc in MR (6)');
    expect(p.label).toEqual({ from: 1, to: 1 });
    expect(p.errors).toEqual([]);
    expect(parseRound('Rnd 2 - 12 sc').label).toEqual({ from: 2, to: 2 });
  });

  it.each([
    ['*sc, inc; rep from * around'],
    ['*sc, inc*, repeat around'],
    ['*sc, inc*, rep to end'],
    ['sc, inc, rep around'],
  ])('2. "%s" (repeat around) parses and counts 18', (body) => {
    expect(problems(base + 'Rnd 3: ' + body).filter((p) => p.code === 'parse')).toEqual([]);
    expect(countList(base + 'Rnd 3: ' + body)).toEqual([6, 12, 18]);
  });

  it.each([["do not join"], ["don't join"], ['(do not join)'], ['(don’t join)']])(
    '3. note "%s" must not break the round',
    (note) => {
      const p = parseRound('Rnd 2: inc around, ' + note);
      expect(p.errors).toEqual([]);
      // and it must never be read as a join mark
      expect(JSON.stringify(p.ir)).not.toContain('"join"');
    },
  );

  it('4. "Round 2 (12 sts): inc around" - count in parentheses after the label', () => {
    const p = parseRound('Round 2 (12 sts): inc around');
    expect(p.errors).toEqual([]);
    expect(p.label).toEqual({ from: 2, to: 2 });
    expect(p.stated).toBe(12);
  });

  it.each([
    ['Rnds 3 through 5: sc around', { from: 3, to: 5 }],
    ['Rnds 3 thru 5: sc around', { from: 3, to: 5 }],
    ['Rnds 3 & 4: sc around', { from: 3, to: 4 }],
  ])('5. range label "%s"', (text, label) => {
    const p = parseRound(text);
    expect(p.errors).toEqual([]);
    expect(p.label).toEqual(label);
  });

  it('6. "6 sc2tog" means 6 decreases (count N before sc2tog)', () => {
    expect(countList(base + 'Rnd 3: 6 sc2tog')).toEqual([6, 12, 6]);
  });

  it.each([['sc into each st around'], ['sc into every stitch'], ['sc into each stitch around']])(
    '7. "%s" works like "sc in each st around"',
    (body) => {
      expect(countList(base + 'Rnd 3: ' + body)).toEqual([6, 12, 12]);
    },
  );

  it('8. trailing "ch 1, turn" (turning chain for next row) is not a counted stitch', () => {
    expect(countList(base + 'Rnd 3: sc around, ch 1, turn')).toEqual([6, 12, 12]);
  });

  it('9. headers like "Head" / "Body" before a new "Rnd 1: 6 sc in MR" start a new part', () => {
    const t = 'Head\nRnd 1: 6 sc in MR (6)\nRnd 2: inc around (12)\nBody\nRnd 1: 6 sc in MR (6)\nRnd 2: inc around (12)';
    expect(problems(t)).toEqual([]);
  });

  it('10. "Rnd 1: ch 2, 6 sc in 2nd ch from hook" becomes a ring start, never "in ring in 2nd ch"', () => {
    const lines = parsePatternText('Rnd 1: Ch 2, 6 sc in 2nd ch from hook (6)');
    const ev = evaluatePiece({ id: 'p', name: 't', visible: true, lines });
    const l = lines.find((x) => x.type === 'round')!;
    if (l.type !== 'round') throw new Error();
    expect(roundLineText(l, 1, 'en')).toBe('R1: 6 sc in ring');
    expect(ev.rounds.map((r) => r.count)).toEqual([6]);
  });

  it('11. "(18 sts total)" / "(total: 18)" is a stated count and mismatches are reported', () => {
    const codes = problems(base + 'Rnd 3: sc around (18 sts total)').map((p) => p.code);
    expect(codes).toContain('statedMismatch');
  });

  it.each([
    ['sc in each st to last st, 2 sc in last st', 13],
    ['sc in each st to last 2 sts, sc2tog', 11],
  ])('12. "to last N sts": "%s"', (body, n) => {
    expect(countList(base + 'Rnd 3: ' + body)).toEqual([6, 12, n]);
  });

  it.each([
    ['sc in next 6 sts, sc in remaining 6 sts'],
    ['sc in next 6 sts, sc in the remaining sts'],
    ['sc in next 6 sts, sc in rem sts'],
  ])('13. "remaining" stitches: "%s"', (body) => {
    expect(countList(base + 'Rnd 3: ' + body)).toEqual([6, 12, 12]);
  });

  it('14. row start: "sc in 2nd ch from hook and in each ch across"', () => {
    const p = parseRound('Row 1: ch 11, sc in 2nd ch from hook and in each ch across (10)');
    expect(p.errors).toEqual([]);
  });

  it.each([['(sc, inc) 6x'], ['(sc, inc) 6X'], ['(sc in next 5 sts, inc) three times'], ['sc, inc (6 times)']])(
    '15. repetition wording "%s"',
    (body) => {
      const p = parseRound('Rnd 3: ' + body);
      expect(p.errors).toEqual([]);
    },
  );
});
