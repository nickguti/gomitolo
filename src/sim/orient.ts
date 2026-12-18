// Orientamento con cui mostrare un pezzo: l'inizio (giro 1) in basso e la fine in alto;
// i pezzi piatti (disco, righe) coricati con il dritto verso l'alto.

import { KIND_CODE, type SimGraph } from './graph';
import { frame } from './relax';

export type Vec3 = [number, number, number];

/** Autovalori e autovettori di una matrice simmetrica 3×3 (metodo di Jacobi). */
export function eigenSym3(m: number[][]): { values: number[]; vectors: Vec3[] } {
  const a = m.map((r) => [...r]);
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += a[p][q] ** 2;
    if (off < 1e-14) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p], akq = a[k][q];
        a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k], aqk = a[q][k];
        a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p], vkq = v[k][q];
        v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  const values = [a[0][0], a[1][1], a[2][2]];
  const vectors: Vec3[] = [0, 1, 2].map((j) => [v[0][j], v[1][j], v[2][j]] as Vec3);
  return { values, vectors };
}

/**
 * Direzione (nelle coordinate della simulazione) che va mostrata verso l'alto, oppure null se il
 * pezzo non ha un verso chiaro. Per i pezzi piatti è la normale dal lato dritto.
 */
export function upDirection(g: SimGraph, pos: Float32Array): Vec3 | null {
  const real: number[] = [];
  for (let i = 0; i < g.n; i++) if (g.kind[i] !== KIND_CODE.virtual) real.push(i);
  if (real.length < 4) return null;
  const c = [0, 0, 0];
  for (const i of real) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / real.length;
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of real) {
    const d = [pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]];
    for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) cov[p][q] += (d[p] * d[q]) / real.length;
  }
  const { values, vectors } = eigenSym3(cov);
  const order = [0, 1, 2].sort((x, y) => values[x] - values[y]);
  const minV = Math.max(0, values[order[0]]), maxV = Math.max(1e-12, values[order[2]]);
  const norm = (v: number[]): Vec3 | null => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null; };

  if (Math.sqrt(minV / maxV) < 0.25) {
    // piatto: la normale del piano, girata dalla parte del dritto
    const n = vectors[order[0]];
    let s = 0;
    for (const i of real) { const fr = frame(g, pos, i); if (fr) s += fr[6] * n[0] + fr[7] * n[1] + fr[8] * n[2]; }
    return s >= 0 ? n : [-n[0], -n[1], -n[2]];
  }
  // dall'inizio (giri più bassi) alla fine (ultimo giro)
  let maxRi = -1;
  for (const i of real) maxRi = Math.max(maxRi, g.roundIdx[i]);
  const first = [0, 0, 0], last = [0, 0, 0];
  let nf = 0, nl = 0;
  for (const i of real) {
    if (g.roundOf[i] <= 1) { for (let k = 0; k < 3; k++) first[k] += pos[i * 3 + k]; nf++; }
    if (g.roundIdx[i] === maxRi) { for (let k = 0; k < 3; k++) last[k] += pos[i * 3 + k]; nl++; }
  }
  if (!nf || !nl) return null;
  const axis = [0, 1, 2].map((k) => last[k] / nl - first[k] / nf);
  if (Math.hypot(axis[0], axis[1], axis[2]) < 0.3 * Math.sqrt(maxV)) return null;
  return norm(axis);
}
