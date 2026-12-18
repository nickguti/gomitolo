import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('"1 <st> in the next N stitches" must make N stitches', () => {
  it.each([
    ['G4: 1 mb nei successivi 6 punti', '6 sc'],
    ['G4: 1 mb nei prossimi 6 punti', '6 sc'],
    ['V4: 1 pb en los siguientes 6 puntos', '6 sc'],
    ['R4: 1 sc in next 6 st', '6 sc'],
    ['R4: 1 sc in each of next 6 st', '6 sc'],
  ])('%s', (t, want) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    // actual: "sc" (1 stitch) - the leading 1 wins over the "next N" count, silent miscount
    expect(formatInstrs(p.ir!, 'en')).toBe(want);
  });
  it('also with 1 aum', () => {
    expect(formatInstrs(parseRound('G4: 1 aum nei prossimi 3 punti').ir!, 'en')).toBe('inc x3');
  });
});
