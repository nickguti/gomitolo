import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('"(x6)" after a sequence is a repeat, not a comment', () => {
  it.each([
    ['G3: 1 mb, 1 aum (x6)', '(sc, inc) x6'],
    ['V3: 1 pb, 1 aum (x6)', '(sc, inc) x6'],
    ['G3: 1 mb, 1 aum (6 volte)', '(sc, inc) x6'],
  ])('%s', (t, want) => {
    const p = parseRound(t);
    // actual: no error, comment "x6" is dropped and result is "sc, inc" (2 sts instead of 18) silently
    expect(p.comment).toBeNull();
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toBe(want);
  });
});
