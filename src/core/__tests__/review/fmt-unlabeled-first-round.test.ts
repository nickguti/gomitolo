import { describe, it, expect } from 'vitest';
import { parsePatternText } from '../../patternText';
import { evaluatePiece } from '../../evaluate';
import { pieceFromText } from '../helpers';

const roundCounts = (t: string) => evaluatePiece(pieceFromText(t)).rounds.map((r) => r.count);

describe('unlabeled first round is not a start line', () => {
  it('"6 hdc in magic ring" is round 1 (not swallowed as a ring start)', () => {
    expect(roundCounts('6 hdc in magic ring\n12 hdc')).toEqual([6, 12]);
  });
  it('Italian "6 ma nell\'anello" is round 1', () => {
    expect(roundCounts("6 ma nell'anello\naum x6")).toEqual([6, 12]);
  });
  it('"ch 2, 8 hdc in ring" is a round, not a chain-of-2 start', () => {
    const lines = parsePatternText('ch 2, 8 hdc in ring\nR2: 2 hdc in each st around');
    expect(lines.filter((l) => l.type === 'part')).toHaveLength(0);
  });
});
