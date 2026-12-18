// Misure della forma, usate dai test (e utili per il debug).

import { C_PARENT, C_ROUND, KIND_CODE, type SimGraph } from './graph';

export interface ShapeMetrics {
  /** estensione lungo x, y, z */
  size: [number, number, number];
  /** spessore lungo l'asse più corto / estensione più grande (0 = piatto) */
  flatness: number;
  /** asse principale medio / asse principale maggiore (1 = tondo in quella sezione) */
  midRatio: number;
  /** errore relativo medio dei vincoli lungo il giro e tra i giri */
  strain: number;
  /** distanza minima tra punti non collegati */
  minGap: number;
  /** quanto i punti sono vicini a una sfera: deviazione standard del raggio / raggio medio */
  sphereDev: number;
}

export function shapeMetrics(g: SimGraph, pos: Float32Array): ShapeMetrics {
  const real: number[] = [];
  for (let i = 0; i < g.n; i++) if (g.kind[i] !== KIND_CODE.virtual) real.push(i);
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const c = [0, 0, 0];
  for (const i of real) for (let a = 0; a < 3; a++) {
    const v = pos[i * 3 + a];
    mn[a] = Math.min(mn[a], v); mx[a] = Math.max(mx[a], v); c[a] += v / real.length;
  }
  const size: [number, number, number] = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
  // spessore: autovalori della covarianza (metodo semplice: estensione minima su 3 assi + diagonali)
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of real) {
    const d = [pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cov[a][b] += (d[a] * d[b]) / real.length;
  }
  const ev = eigenvaluesSym3(cov).sort((a, b) => a - b);
  const flatness = Math.sqrt(Math.max(0, ev[0])) / Math.sqrt(Math.max(1e-12, ev[2]));
  const midRatio = Math.sqrt(Math.max(0, ev[1])) / Math.sqrt(Math.max(1e-12, ev[2]));

  let se = 0, sn = 0;
  for (let k = 0; k < g.ca.length; k++) {
    if (g.ctype[k] !== C_ROUND && g.ctype[k] !== C_PARENT) continue;
    const a = g.ca[k] * 3, b = g.cb[k] * 3;
    const l = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
    se += Math.abs(l - g.rest[k]) / g.rest[k];
    sn++;
  }
  const linked = new Set<string>();
  for (let k = 0; k < g.ca.length; k++) linked.add(`${Math.min(g.ca[k], g.cb[k])}-${Math.max(g.ca[k], g.cb[k])}`);
  let minGap = Infinity;
  for (let x = 0; x < real.length; x++) for (let y = x + 1; y < real.length; y++) {
    const i = real[x], j = real[y];
    if (linked.has(`${i}-${j}`)) continue;
    const l = Math.hypot(pos[j * 3] - pos[i * 3], pos[j * 3 + 1] - pos[i * 3 + 1], pos[j * 3 + 2] - pos[i * 3 + 2]);
    if (l < minGap) minGap = l;
  }
  const radii = real.map((i) => Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]));
  const mr = radii.reduce((a, b) => a + b, 0) / radii.length;
  const sd = Math.sqrt(radii.reduce((a, r) => a + (r - mr) ** 2, 0) / radii.length);
  return { size, flatness, midRatio, strain: sn ? se / sn : 0, minGap, sphereDev: sd / mr };
}

/** Autovalori di una matrice simmetrica 3×3 (formula chiusa). */
function eigenvaluesSym3(m: number[][]): number[] {
  const p1 = m[0][1] ** 2 + m[0][2] ** 2 + m[1][2] ** 2;
  const q = (m[0][0] + m[1][1] + m[2][2]) / 3;
  if (p1 < 1e-15) return [m[0][0], m[1][1], m[2][2]];
  const p2 = (m[0][0] - q) ** 2 + (m[1][1] - q) ** 2 + (m[2][2] - q) ** 2 + 2 * p1;
  const p = Math.sqrt(p2 / 6);
  const B = m.map((row, i) => row.map((v, j) => (v - (i === j ? q : 0)) / p));
  const detB = B[0][0] * (B[1][1] * B[2][2] - B[1][2] * B[2][1]) - B[0][1] * (B[1][0] * B[2][2] - B[1][2] * B[2][0]) + B[0][2] * (B[1][0] * B[2][1] - B[1][1] * B[2][0]);
  const r = Math.max(-1, Math.min(1, detB / 2));
  const phi = Math.acos(r) / 3;
  const e1 = q + 2 * p * Math.cos(phi);
  const e3 = q + 2 * p * Math.cos(phi + (2 * Math.PI) / 3);
  return [e1, 3 * q - e1 - e3, e3];
}
