import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('Italian infinitive "ripetere" (rules only know "ripeti"/"ripetire")', () => {
  it.each([
    ['G3: (mb, aum) ripetere 6 volte', '(sc, inc) x6'],
    ['G7: (3 mb, 1 dim) ripetere 4 volte', '(3 sc, dec) x4'],
    ['G3: *1 mb, 1 aum*, ripetere 6 volte', '(sc, inc) x6'],
  ])('%s', (t, want) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toBe(want);
  });
});
