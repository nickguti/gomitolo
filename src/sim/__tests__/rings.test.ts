// Ogni giro dev'essere un anello regolare: punti vicini alla distanza giusta e nessun punto
// che attraversa l'interno di un giro (in particolare l'apertura di una coppa).
import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { pieceFromText } from '../../core/__tests__/helpers';
import { buildSimGraph, C_PARENT, C_ROUND, KIND_CODE, type SimGraph } from '../graph';
import { calibrateRest, initialPositions } from '../layout';
import { relaxToRest } from '../relax';

const SHAPES: Record<string, string> = {
  'coppa 8/16/16': 'R1: 8 sc in ring\nR2: inc x8\nR3: sc around',
  'coppa alta 8/16 ×5': 'R1: 8 sc in ring\nR2: inc x8\nR3-6: sc around',
  'anello da 10': 'R1: 10 sc in ring\nR2: inc x10\nR3-4: sc around',
  palla: 'R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4: (2 sc, inc) x6\nR5-6: 24 sc\nR7: (2 sc, dec) x6\nR8: (sc, dec) x6\nR9: dec x6',
  disco: 'R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4: (2 sc, inc) x6\nR5: (3 sc, inc) x6\nR6: (4 sc, inc) x6',
  tubo: 'R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4-10: 18 sc',
};

function run(text: string) {
  const ev = evaluatePiece(pieceFromText(text));
  expect(ev.problems).toEqual([]);
  const g = buildSimGraph(ev);
  const init = initialPositions(g, ev);
  calibrateRest(g, init);
  return { ev, g, pos: relaxToRest(g, init, 3000) };
}

const P = (pos: Float32Array, i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];

/** Rapporto peggiore tra distanza reale e ideale per i vicini lungo il giro e verso il giro sotto. */
function worstNeighbor(g: SimGraph, pos: Float32Array): number {
  let worst = 0;
  for (let c = 0; c < g.ca.length; c++) {
    if (g.ctype[c] !== C_ROUND && g.ctype[c] !== C_PARENT) continue;
    const a = P(pos, g.ca[c]), b = P(pos, g.cb[c]);
    const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    worst = Math.max(worst, Math.abs(l / g.rest[c] - 1));
  }
  return worst;
}

/**
 * Punti dentro l'apertura (l'ultimo giro di un pezzo aperto): il giro definisce un piano (centro + normale dalla media dei
 * prodotti vettoriali) e un raggio; un punto di un altro giro vicino al piano (entro mezza altezza)
 * e più vicino all'asse del 75% del raggio sta attraversando l'interno.
 */
function pointsInsideOpening(g: SimGraph, pos: Float32Array, ids: number[]): string[] {
  const bad: string[] = [];
  {
    const c = [0, 0, 0];
    for (const i of ids) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / ids.length;
    const nrm = [0, 0, 0];
    ids.forEach((i, k) => {
      const a = P(pos, i), b = P(pos, ids[(k + 1) % ids.length]);
      const u = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], v = [b[0] - c[0], b[1] - c[1], b[2] - c[2]];
      nrm[0] += u[1] * v[2] - u[2] * v[1]; nrm[1] += u[2] * v[0] - u[0] * v[2]; nrm[2] += u[0] * v[1] - u[1] * v[0];
    });
    const nl = Math.hypot(nrm[0], nrm[1], nrm[2]);
    const n = nrm.map((x) => x / nl);
    const R = ids.reduce((a, i) => a + Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]), 0) / ids.length;
    const mine = new Set(ids);
    for (let j = 0; j < g.n; j++) {
      if (mine.has(j) || g.kind[j] === KIND_CODE.virtual) continue;
      const d = [pos[j * 3] - c[0], pos[j * 3 + 1] - c[1], pos[j * 3 + 2] - c[2]];
      const along = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
      const radial = Math.hypot(d[0] - along * n[0], d[1] - along * n[1], d[2] - along * n[2]);
      if (Math.abs(along) < 0.45 && radial < 0.75 * R) bad.push(`${g.keys[j]} (r ${radial.toFixed(2)} di ${R.toFixed(2)})`);
    }
  }
  return bad;
}

describe('ogni giro è un anello regolare', () => {
  for (const [name, text] of Object.entries(SHAPES)) {
    it(name, () => {
      const { ev, g, pos } = run(text);
      expect(pos.every(Number.isFinite)).toBe(true);
      // vicini entro il 25% della distanza ideale
      expect(worstNeighbor(g, pos)).toBeLessThan(0.25);
      const nodeOf = new Map<number, number>();
      for (let i = 0; i < g.n; i++) if (g.stitchOf[i] >= 0) nodeOf.set(g.stitchOf[i], i);
      const rounds = ev.rounds.map((r) => r.stitchIds.map((s) => nodeOf.get(s)).filter((x): x is number => x !== undefined));
      // nessun punto dentro l'apertura in cima (pezzi aperti e non piatti: coppe, tubi)
      if (g.pressure === 0 && !/disco/.test(name)) expect(pointsInsideOpening(g, pos, rounds[rounds.length - 1])).toEqual([]);
      // il giro è un cerchio: raggio quasi costante
      for (const ids of rounds) {
        if (ids.length < 5) continue;
        const c = [0, 0, 0];
        for (const i of ids) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / ids.length;
        const rr = ids.map((i) => Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]));
        const m = rr.reduce((a, b) => a + b, 0) / rr.length;
        const sd = Math.sqrt(rr.reduce((a, b) => a + (b - m) ** 2, 0) / rr.length);
        expect(sd / m).toBeLessThan(0.12);
      }
    });
  }
});
