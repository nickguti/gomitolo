import { describe, it, expect } from 'vitest';
import { formatPieceText } from '../../patternText';
import { pieceFromText } from '../helpers';

describe('unparseable round keeps raw text but not a stale label', () => {
  it('label follows language after switching', () => {
    const p = pieceFromText('R1: 6 sc\nR2: do something weird\nR3: 12 sc');
    const lines = formatPieceText(p, 'it').split('\n');
    expect(lines[1]).toMatch(/^G2:/);
  });
});
