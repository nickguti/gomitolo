// Test di accettazione 3D: due gambe tondeggianti separate, unite in alto in un unico corpo,
// senza pezzi che si compenetrano.

import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { pieceFromText } from '../../core/__tests__/helpers';
import { buildSimGraph, C_PARENT, C_ROUND, KIND_CODE } from '../graph';
import { calibrateRest, initialPositions } from '../layout';
import { relaxToRest } from '../relax';
import { upDirection } from '../orient';
import { shapeMetrics } from '../metrics';

const LEGS = `Part 1
R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4-6: 18 sc
Part 2
R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4-6: 18 sc
R7: ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch
R8-10: sc around
R11: (9 sc, dec) x4
R12: (8 sc, dec) x4`;

describe('gambe unite in 3D', () => {
  const ev = evaluatePiece(pieceFromText(LEGS));
  const g = buildSimGraph(ev);
  const init = initialPositions(g, ev);
  calibrateRest(g, init);
  const pos = relaxToRest(g, init, 4000);
  const up = upDirection(g, pos)!;
  const real = (pred: (i: number) => boolean) => Array.from({ length: g.n }, (_, i) => i).filter((i) => g.kind[i] !== KIND_CODE.virtual && pred(i));
  const at = (i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const centroid = (ids: number[]) => [0, 1, 2].map((k) => ids.reduce((a, i) => a + pos[i * 3 + k], 0) / ids.length);
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a: number[], b: number[]) => a.map((x, k) => x - b[k]);
  const unit = (a: number[]) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const leg1 = real((i) => g.partOf[i] === '1');
  const leg2 = real((i) => g.partOf[i] === '2');
  const body = real((i) => g.partOf[i] === '1+2');

  it('ha un verso chiaro: dalle gambe al corpo', () => {
    expect(up).not.toBeNull();
  });

  it('le gambe sono sotto il corpo e verticali (non spalancate)', () => {
    const hb = dot(centroid(body), up);
    expect(dot(centroid(leg1), up)).toBeLessThan(hb);
    expect(dot(centroid(leg2), up)).toBeLessThan(hb);
    for (const part of ['1', '2']) {
      const a = centroid(real((i) => g.partOf[i] === part && g.roundOf[i] === 1));
      const b = centroid(real((i) => g.partOf[i] === part && g.roundOf[i] === 6));
      expect(dot(unit(sub(b, a)), up)).toBeGreaterThan(0.75);
    }
  });

  it('le gambe sono separate: nessun punto di una gamba tocca l\'altra', () => {
    let gap = Infinity;
    for (const i of leg1) for (const j of leg2) gap = Math.min(gap, Math.hypot(...sub(at(i), at(j))));
    expect(gap).toBeGreaterThan(1);
    const d = Math.hypot(...sub(centroid(leg1), centroid(leg2)));
    expect(d).toBeGreaterThan(18 / Math.PI); // più di un diametro di gamba
  });

  it('gambe tondeggianti: la sezione del giro 5 è quasi un cerchio', () => {
    for (const part of ['1', '2']) {
      const ids = real((i) => g.partOf[i] === part && g.roundOf[i] === 5);
      const c = centroid(ids);
      const r = ids.map((i) => Math.hypot(...sub(at(i), c)));
      const mean = r.reduce((a, b) => a + b, 0) / r.length;
      const sd = Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / r.length);
      expect(sd / mean).toBeLessThan(0.2);
    }
  });

  it('un unico corpo: il giro di unione è legato a entrambe le gambe, vincoli rispettati', () => {
    let worst = 0;
    for (let c = 0; c < g.ca.length; c++) {
      if (g.ctype[c] !== C_PARENT && g.ctype[c] !== C_ROUND) continue;
      const a = g.ca[c], b = g.cb[c];
      const l = Math.hypot(...sub(at(a), at(b)));
      worst = Math.max(worst, Math.abs(l - g.rest[c]) / g.rest[c]);
    }
    expect(worst).toBeLessThan(0.35);
    expect(shapeMetrics(g, pos).strain).toBeLessThan(0.06);
  });

  it('nessuna compenetrazione: punti non collegati mai troppo vicini', () => {
    expect(shapeMetrics(g, pos).minGap).toBeGreaterThan(0.6);
  });
});
