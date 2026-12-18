import { describe, it, expect } from 'vitest';
import { parsePatternText, formatPieceText } from '../../patternText';
import { pieceFromText } from '../helpers';

const part = (t: string): any => parsePatternText(t).find((l) => l.type === 'part');

describe('part names are not lost', () => {
  it('"Body: magic ring" keeps name Body', () => {
    expect(part('Body: magic ring\nR1: 6 sc').name).toBe('Body');
  });
  it('"Part 1 - Head: magic ring" keeps name Head', () => {
    expect(part('Part 1 - Head: magic ring\nR1: 6 sc')?.name ?? '').toMatch(/Head/);
  });
  it('"Part 3 (magic ring)" does not duplicate the start in the title', () => {
    const txt = formatPieceText(pieceFromText('Part 3 (magic ring)\nR1: 6 sc'), 'en').split('\n')[0];
    expect((txt.match(/magic ring/g) ?? []).length).toBe(1);
  });
});
