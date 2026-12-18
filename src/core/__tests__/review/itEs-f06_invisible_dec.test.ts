import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('invisible decrease phrasing', () => {
  it.each([
    ['G5: 6 dim invisibili', 'dec x6'],
    ['G5: dim invisibile x6', 'dec x6'],
    ['G5: (2 mb, dim invisibile) x 6', '(2 sc, dec) x6'],
    ['G5: 1 dim invisibile', 'dec'],
    ['G5: dim. invisibile', 'dec'],
    ['V5: 1 dism invisible', 'dec'],
    ['V5: dism. invisible x6', 'dec x6'],
  ])('%s', (t, want) => {
    const p = parseRound(t);
    // actual: "dim inv" matched leaving "isibile" -> parse error "invisibile"
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toBe(want);
  });
});
