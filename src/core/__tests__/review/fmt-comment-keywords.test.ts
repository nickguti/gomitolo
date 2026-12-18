import { describe, it, expect } from 'vitest';
import { parseRound } from '../../parseRound';
import { commitRoundText, roundLineText } from '../../canonical';
import { pieceFromText } from '../helpers';

describe('parenthesised remarks that contain crochet words', () => {
  it('"12 sc (do not join)" stays a parsed round with a comment', () => {
    const p = parseRound('R6: 12 sc (do not join)');
    expect(p.ir).not.toBeNull();
    expect(p.comment).toBe('do not join');
  });
  it('"12 sc (use sc marker)" stays a parsed round with a comment', () => {
    const p = parseRound('R6: 12 sc (use sc marker)');
    expect(p.ir).not.toBeNull();
  });
  it('commit translates the round when remark has "join"', () => {
    const piece = pieceFromText('R1: 6 sc\nR2: 12 sc');
    const r = commitRoundText(piece, piece.lines[1].id, 'R2: 12 sc (do not join)', 'it');
    expect(roundLineText(r.piece.lines[1] as any, 2, 'it')).toBe('G2: 12 mb (do not join)');
  });
});
