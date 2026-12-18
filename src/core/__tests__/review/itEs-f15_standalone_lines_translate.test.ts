import { describe, expect, it } from 'vitest';
import { formatPieceText } from '../../patternText';
import { pieceFromText } from '../helpers';

describe('switching language re-renders unlabeled finishing lines', () => {
  it('Italian "Chiudere e tagliare il filo" -> Spanish', () => {
    const p = pieceFromText("Giro 1: 6 mb nell'anello magico\nChiudere e tagliare il filo");
    const out = formatPieceText(p, 'es');
    // actual: line is kept as a verbatim note in Italian
    expect(out).not.toMatch(/Chiudere/i);
  });
  it('Spanish "Rematar" -> Italian', () => {
    const p = pieceFromText('Vuelta 1: 6 pb en anillo mágico\nRematar');
    expect(formatPieceText(p, 'it')).not.toMatch(/Rematar/i);
  });
  it('"2 catenelle di salita" / "2 cadenetas de elevación" parse', async () => {
    const { parseRound } = await import('../../parseRound');
    for (const t of ['G14: 2 catenelle di salita, 12 mb', 'G14: 1 cat di salita', 'V14: 2 cadenetas de elevación', 'V14: 1 cad de subida, 12 pb']) {
      expect(parseRound(t).errors, t).toEqual([]);
    }
  });
});
