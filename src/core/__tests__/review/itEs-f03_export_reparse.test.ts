import { describe, expect, it } from 'vitest';
import { formatPieceText } from '../../patternText';
import { countList, pieceFromText } from '../helpers';

const SRC = `Giro 1: 6 mb nell'anello magico (6)
Giro 2: 6 aum (12)
Giro 3: (1 mb, 1 aum) x 6 volte (18)`;

describe('formatPieceText output must reparse to the same counts', () => {
  for (const lang of ['it', 'es', 'en'] as const) {
    it(lang, () => {
      const out = formatPieceText(pieceFromText(SRC), lang);
      // actual: lines look like "G1: 6 mb nell'anello (6) — 6"; the doubled count makes every round fail to parse -> nulls
      expect(countList(out)).toEqual([6, 12, 18]);
    });
  }
});
