import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('back-loop phrasing variants', () => {
  it.each([
    'G4: 18 mb nei fili posteriori',
    'G4: 18 mb solo nel filo posteriore',
    'G4: 18 mb negli anelli posteriori',
    'G4: 18 mb nella parte posteriore',
    'G4: 18 mb nelle asole posteriori delle maglie',
    'V4: 18 pb en lazada posterior',
    'V4: 18 pb en los bucles traseros',
    'V4: 18 pb en las lazadas traseras',
    'V4: 18 pb en la parte trasera',
    'V4: 18 pb en el hilo de atras',
  ])('%s', (t) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toBe('18 sc in BLO');
  });
});
