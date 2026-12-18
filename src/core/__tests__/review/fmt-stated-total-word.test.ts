import { describe, it, expect } from 'vitest';
import { parseRound } from '../../parseRound';

describe('"(12 sts total)" / "(total 12)" are stated counts', () => {
  it('(12 sts total)', () => { expect(parseRound('R2: inc x6 (12 sts total)').stated).toBe(12); });
  it('(total: 12)', () => { expect(parseRound('R2: inc x6 (total: 12)').stated).toBe(12); });
});
