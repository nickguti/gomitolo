import { describe, it, expect } from 'vitest';
import { parsePatternText } from '../../patternText';
import { evaluatePiece } from '../../evaluate';
import { pieceFromText } from '../helpers';

describe('start/section headers after the first piece', () => {
  it('"Ear: magic ring" after rounds starts a new part', () => {
    const t = 'R1: 6 sc\nR2: inc x6\nEar: magic ring\nR1: 6 sc\nR2: inc x6';
    expect(parsePatternText(t).filter((l) => l.type === 'part').length).toBeGreaterThanOrEqual(1);
    expect(evaluatePiece(pieceFromText(t)).problems).toEqual([]);
  });
  it('bare "Magic ring" line after rounds starts a new part', () => {
    const t = 'R1: 6 sc\nR2: inc x6\nMagic ring\nR1: 6 sc';
    expect(evaluatePiece(pieceFromText(t)).problems).toEqual([]);
  });
});
