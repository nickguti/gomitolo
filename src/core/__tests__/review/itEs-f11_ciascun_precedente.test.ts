import { describe, expect, it } from 'vitest';
import { parseRound } from '../../parseRound';
import { formatInstrs } from '../../format';

describe('"ciascun"/"ognuno"/"del giro precedente"/"fino a fine giro"', () => {
  it.each([
    'G4: 1 mb in ciascun punto',
    'G4: 1 mb in ciascuna maglia',
    'G4: mb in ogni punto del giro precedente',
    'G4: mb nel giro precedente',
    'G4: (1 mb, aum) fino a fine giro',
    'V4: (1 pb, aum) hasta terminar la vuelta',
    'V4: (1 pb, aum) hasta final',
    'V4: aumentar en cada punto',
  ])('%s', (t) => {
    const p = parseRound(t);
    expect(p.errors).toEqual([]);
    expect(formatInstrs(p.ir!, 'en')).toMatch(/around/);
  });
});
