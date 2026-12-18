import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';

describe('range labels phrased with the verb/preposition first', () => {
  it.each([
    ['Dal giro 4 al 6: 18 mb', 4, 6],
    ['Dal giro 4 al giro 6: 18 mb', 4, 6],
    ['Dal 4° al 6° giro: 18 mb', 4, 6],
    ['De la vuelta 4 a la 6: 18 pb', 4, 6],
    ['Giri 4 e 5: 18 mb', 4, 5],
    ['Vueltas 4 y 5: 18 pb', 4, 5],
  ])('%s', (t, a, b) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(p.label).toEqual({ from: a, to: b });
  });
});
