import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';

describe('closing/joining the round with "una/1 mbss"/"pd"', () => {
  it.each([
    'G6: chiudi con 1 mbss',
    'G6: chiudi con una mbss nel primo punto',
    'G6: unisci con una mbss',
    'G6: unire con una mbss',
    'G6: unire con 1 mbss',
    'G6: chiudere con 1 mbss nella prima maglia',
    'G6: 1 mbss nel primo punto',
    'V6: cerrar con 1 pd',
    'V6: cerrar con una pd',
    'V6: cierra con un pd',
    'V6: terminar con 1 pd',
    'V6: cerrar la vuelta con 1 pd',
    'V6: unir con 1 pd en el primer punto',
    'V6: 1 pd en el primer punto',
  ])('%s', (t) => {
    // actual: parse error ("chiudi con 1 slst", "1 #join", ...)
    expect(parseRound(t).errors).toEqual([]);
  });
});
