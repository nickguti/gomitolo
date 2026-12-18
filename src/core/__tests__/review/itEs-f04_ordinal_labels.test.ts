import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { countList } from '../helpers';

describe('ordinal / "n." labels', () => {
  it.each([
    ['1° giro: 6 mb nell\'anello magico', 1],
    ['2° giro: 6 aum', 2],
    ['1ª vuelta: 6 pb en anillo mágico', 1],
    ['2.ª vuelta: 6 aum', 2],
    ['Vuelta nº 2: 6 aum', 2],
    ['Vuelta n.º 2: 6 aum', 2],
    ['Giro n. 2: 6 aum', 2],
    ['Giro n°2: 6 aum', 2],
  ])('%s', (t, n) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(p.label).toEqual({ from: n, to: n });
  });
  it('a pasted pattern with "2° giro" must not silently become a note', () => {
    // actual: line 2 becomes a note, round 3 is then evaluated against 6 sts (overflow error) and counts are [6,18]
    expect(countList("Giro 1: 6 mb nell'anello magico\n2° giro: 6 aum\nGiro 3: (1 mb, 1 aum) x 6")).toEqual([6, 12, 18]);
  });
});
