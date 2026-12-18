import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('"* ... *" followed by a comma then the repeat count', () => {
  it.each([
    ['G3: * 1 mb, 1 aum *, per 6 volte'],
    ['G3: * 1 mb, 1 aum *, 6 volte'],
    ['G3: *1 mb, 1 aum*, ripeti 6 volte'],
    ['V3: * 1 pb, 1 aum *, repetir 6 veces'],
    ['V3: *1 pb, 1 aum*, repetir 6 veces (18)'],
    ['G3: *1 mb, 1 aum*; ripeti da * per 6 volte'],
    ['G3: *1 mb, 1 aum*, ripeti da * 5 volte'],
  ])('%s', (t) => {
    const p = parseRound(t);
    // actual: error "x 6" (comma between closing * and the count) or "#repfrom"
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toMatch(/^\(sc, inc\) x[56]$/);
  });
});
