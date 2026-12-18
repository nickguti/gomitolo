import { describe, it, expect } from 'vitest';
import { parseRound } from '../../parseRound';
import { commitRoundText } from '../../canonical';
import { formatPieceText } from '../../patternText';
import { pieceFromText } from '../helpers';

describe('(BLO)/(FLO) written in parentheses', () => {
  it('parseRound keeps the loop of "12 sc (BLO)"', () => {
    const p = parseRound('R5: 12 sc (BLO)');
    const w: any = p.ir?.[0];
    expect(w?.loop).toBe('blo');
  });
  it('commit does not merge a BLO group away: "6 sc (BLO), 6 sc"', () => {
    const piece = pieceFromText('R1: 6 sc\nR2: inc x6');
    const r = commitRoundText(piece, piece.lines[1].id, 'R2: 6 sc (blo), 6 sc', 'en');
    const text = formatPieceText(r.piece, 'en');
    expect(text).toMatch(/BLO/);
  });
});
