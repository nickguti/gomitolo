import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';

describe('label without colon, followed by "- 6 aum"', () => {
  it('"Giro 2 - 6 aum (12)" is round 2 with 6 increases, not rounds 2..6', () => {
    const p = parseRound('Giro 2 - 6 aum (12)');
    // actual: label {2,6}, body "aum" (1 inc)
    expect(p.label).toEqual({ from: 2, to: 2 });
  });
});
