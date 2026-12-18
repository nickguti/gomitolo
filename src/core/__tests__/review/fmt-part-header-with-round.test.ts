import { describe, it, expect } from 'vitest';
import { parsePatternText } from '../../patternText';
import { evaluatePiece } from '../../evaluate';
import { pieceFromText } from '../helpers';

describe('part header followed by a round on the same line', () => {
  it('"Gamba 1: 6 mb nell\'anello" keeps the round', () => {
    const lines = parsePatternText("Gamba 1: 6 mb nell'anello\nG2: aum x6");
    expect(lines.filter((l) => l.type === 'round')).toHaveLength(2);
  });
  it('"Part 1: magic ring, 6 sc" then R2: counts are 6 then 12', () => {
    const ev = evaluatePiece(pieceFromText('Part 1: magic ring, 6 sc\nR2: inc x6'));
    expect(ev.rounds.map((r) => r.count)).toEqual([6, 12]);
    expect(ev.problems).toEqual([]);
  });
});
