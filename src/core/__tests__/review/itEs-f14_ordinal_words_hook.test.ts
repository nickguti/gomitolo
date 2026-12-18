import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('"Nth chain from hook" phrasing in it/es', () => {
  it.each([
    "G1: 1 mb nella seconda catenella dall'uncinetto, 3 mb",
    "G1: 1 mb nella 2a catenella a partire dall'uncinetto, 3 mb",
    "G1: 12 mb a partire dalla 2a catenella dall'uncinetto",
    'V1: 12 pb a partir de la 2ª cadeneta desde el ganchillo',
    'V1: 1 pb en la segunda cadeneta desde el ganchillo, 3 pb',
    'V1: 1 pb en la 2.ª cadeneta desde el ganchillo, 3 pb',
  ])('%s', (t) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toMatch(/in 2nd ch from hook/);
  });
});
