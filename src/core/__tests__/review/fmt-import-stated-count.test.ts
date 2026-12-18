import { describe, it, expect } from 'vitest';
import { parsePatternText, formatPieceText } from '../../patternText';
import { pieceFromText } from '../helpers';

describe('stated count is kept only when wrong (same as editor commit)', () => {
  it('pasted "(12)" that matches is dropped on import', () => {
    const lines = parsePatternText('R1: 6 sc (6)\nR2: inc x6 (12)\nR3: (sc, inc) x6 (18)');
    const stated = lines.filter((l) => l.type === 'round').map((l: any) => l.stated);
    expect(stated).toEqual([undefined, undefined, undefined]);
  });
  it('formatted text shows each count once, in a re-importable form', () => {
    const txt = formatPieceText(pieceFromText('R1: 6 sc (6)\nR2: inc x6 (12)'), 'en');
    expect(txt).toBe('R1: 6 sc in ring (6)\nR2: inc x6 (12)');
  });
});
