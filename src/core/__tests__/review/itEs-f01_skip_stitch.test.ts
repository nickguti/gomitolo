import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';
import { countList } from '../helpers';

describe('skip N <stitch> must skip N stitches', () => {
  it.each(['G4: salta 2 mb, 3 mb', 'G4: saltare 2 mb, 3 mb', 'V4: saltar 2 pb, 3 pb', 'R4: sk 2 sc, 3 sc'])('%s', (t) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    // expected: skip 2 then 3 stitches; actual: "skip 1, 2 sc, 3 sc"
    expect(formatInstrs(p.ir!, 'en')).toBe('sk 2, 3 sc');
  });
  it('count in a full round: 12 sts, skip 2 sc, 10 sc -> 10 stitches made', () => {
    expect(countList('R1: 6 sc in ring\nR2: inc x6\nR3: sk 2 sc, 10 sc')).toEqual([6, 12, 10]);
  });
  it('"salta le prossime 2 maglie" / "saltar los siguientes 2 puntos"', () => {
    expect(parseRound('G9: salta le prossime 2 maglie, 3 mb').errors).toEqual([]);
    expect(parseRound('V9: saltar los siguientes 2 puntos, 3 pb').errors).toEqual([]);
  });
});
