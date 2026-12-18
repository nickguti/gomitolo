import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { pieceFromText } from '../../core/__tests__/helpers';
import { buildSimGraph, C_PARENT, KIND_CODE } from '../graph';
import { calibrateRest, initialPositions, positionsByKey, warmStart } from '../layout';
import { relaxToRest } from '../relax';
import { shapeMetrics } from '../metrics';

const DISC = 'R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4: (2 sc, inc) x6\nR5: (3 sc, inc) x6\nR6: (4 sc, inc) x6';
const BALL = 'R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4: (2 sc, inc) x6\nR5-6: 24 sc\nR7: (2 sc, dec) x6\nR8: (sc, dec) x6\nR9: dec x6';
const TUBE = 'R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4: 18 sc in BLO\nR5-14: 18 sc';
const OVAL = 'oval on ch 8\nR1: sc in 2nd ch from hook, 5 sc, 3 sc in last ch, 5 sc, 2 sc in last st\nR2: inc, 5 sc, inc x3, 5 sc, inc x2\nR3-5: sc around';

/** Righe con id stabili (come nell'editor), per poter ripartire dalle posizioni precedenti. */
const stable = (text: string) => ({ lines: pieceFromText(text).lines.map((l, i) => ({ ...l, id: `L${i}` })) });

function simulate(text: string) {
  const ev = evaluatePiece(stable(text));
  expect(ev.problems).toEqual([]);
  const g = buildSimGraph(ev);
  const init = initialPositions(g, ev);
  calibrateRest(g, init);
  const pos = relaxToRest(g, init, 2500);
  return { ev, g, init, pos, m: shapeMetrics(g, pos) };
}

describe('grafo di simulazione', () => {
  it('ogni punto del pezzo è un nodo, più il centro dell\'anello', () => {
    const ev = evaluatePiece(pieceFromText(BALL));
    const g = buildSimGraph(ev);
    expect(g.n).toBe(ev.stitches.length + 1);
    expect(Array.from(g.kind).filter((k) => k === KIND_CODE.virtual)).toHaveLength(1);
  });
  it('ogni punto dal giro 2 in poi è legato al giro sotto; aumento = 2 figli, diminuzione = 2 genitori', () => {
    const ev = evaluatePiece(pieceFromText('R1: 6 sc\nR2: inc x6\nR3: dec x6'));
    const g = buildSimGraph(ev);
    const parentLinks = new Map<number, number>();
    for (let c = 0; c < g.ca.length; c++) if (g.ctype[c] === C_PARENT) parentLinks.set(g.cb[c], (parentLinks.get(g.cb[c]) ?? 0) + 1);
    const r2 = ev.rounds[1].stitchIds, r3 = ev.rounds[2].stitchIds;
    const node = (sid: number) => Array.from(g.stitchOf).indexOf(sid);
    for (const s of r2) expect(parentLinks.get(node(s))).toBe(1);
    for (const s of r3) expect(parentLinks.get(node(s))).toBe(2);
  });
  it('pressione: zero per un disco o un tubo aperto, alta per una palla chiusa', () => {
    expect(buildSimGraph(evaluatePiece(pieceFromText(DISC))).pressure).toBe(0);
    expect(buildSimGraph(evaluatePiece(pieceFromText(TUBE))).pressure).toBe(0);
    expect(buildSimGraph(evaluatePiece(pieceFromText(BALL))).pressure).toBeGreaterThan(0.7);
  });
});

describe('forme', () => {
  it('soli aumenti di 6 a giro → disco piatto', () => {
    const { m } = simulate(DISC);
    const diameter = Math.max(m.size[0], m.size[2]);
    expect(diameter).toBeGreaterThan(10);
    expect(m.size[1] / diameter).toBeLessThan(0.15);
    expect(m.flatness).toBeLessThan(0.12);
  });

  it('6, 12, 18, 24, 24, 24, 18, 12, 6 → palla', () => {
    const { m } = simulate(BALL);
    // assi principali: il più corto almeno l'80% del più lungo (non un disco, non un uovo)
    expect(m.flatness).toBeGreaterThan(0.8);
    expect(m.midRatio).toBeGreaterThan(0.85);
    expect(m.sphereDev).toBeLessThan(0.1);
  });

  it('cilindro: alto e stretto, largo quanto 18 punti', () => {
    const { m } = simulate(TUBE);
    expect(m.size[1]).toBeGreaterThan(1.6 * Math.max(m.size[0], m.size[2]));
    expect(Math.max(m.size[0], m.size[2])).toBeGreaterThan(18 / Math.PI - 0.5);
  });

  it('ovale: più lungo che largo', () => {
    const { m } = simulate(OVAL);
    expect(m.size[0] / m.size[2]).toBeGreaterThan(1.3);
  });

  it('i vincoli restano quasi rispettati e nessun punto si compenetra', () => {
    for (const t of [DISC, BALL, TUBE, OVAL]) {
      const { m, pos } = simulate(t);
      expect(pos.every(Number.isFinite)).toBe(true);
      expect(m.strain).toBeLessThan(0.08);
      expect(m.minGap).toBeGreaterThan(0.6);
    }
  });
});

describe('ripartenza dalle posizioni precedenti', () => {
  it('aggiungendo un giro, i giri già esistenti restano dov\'erano', () => {
    const a = simulate(TUBE);
    const ev2 = evaluatePiece(stable(TUBE + '\nR15: 18 sc'));
    const g2 = buildSimGraph(ev2);
    const init2 = initialPositions(g2, ev2);
    const warm = warmStart(g2, init2, positionsByKey(a.g, a.pos));
    const old = positionsByKey(a.g, a.pos);
    let same = 0;
    for (let i = 0; i < g2.n; i++) {
      const p = old.get(g2.keys[i]);
      if (p && Math.hypot(p[0] - warm[i * 3], p[1] - warm[i * 3 + 1], p[2] - warm[i * 3 + 2]) < 1e-6) same++;
    }
    expect(same).toBe(a.g.n);
    // il giro nuovo nasce vicino al vecchio bordo, non nel vuoto
    const newIdx = g2.keys.map((k, i) => (old.has(k) ? -1 : i)).filter((i) => i >= 0);
    expect(newIdx).toHaveLength(18);
    const top = Math.max(...Array.from({ length: a.g.n }, (_, i) => a.pos[i * 3 + 1]));
    for (const i of newIdx) expect(Math.abs(warm[i * 3 + 1] - top)).toBeLessThan(2.5);
  });
});
