import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('spelled-out numbers (un/una already work; due/tre/dos/tres do not)', () => {
  it.each([
    ['G4: due mb, una dim', '2 sc, dec'],
    ['G4: tre mb, un aum', '3 sc, inc'],
    ['G4: quattro mb', '4 sc'],
    ['V4: dos pb, un aum', '2 sc, inc'],
    ['V4: tres pb', '3 sc'],
    ['V4: dos aum', 'inc x2'],
    ['V4: cuatro pb', '4 sc'],
    ['G4: sei aum', 'inc x6'],
  ])('%s', (t, want) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toBe(want);
  });
});
