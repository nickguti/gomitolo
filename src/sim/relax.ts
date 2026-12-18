// Rilassamento fisico (position-based dynamics): vincoli di distanza lungo il giro,
// tra i giri e in diagonale, pressione dell'imbottitura e repulsione tra punti lontani nel grafo.

import { KIND_CODE, type SimGraph } from './graph';

export interface RelaxOptions {
  /** inerzia tra un'iterazione e l'altra (accelera la convergenza) */
  momentum: number;
  /** spinta verso l'esterno per iterazione, moltiplicata per g.pressure */
  pressureStep: number;
  /** distanza minima tra punti non vicini */
  minDist: number;
}

export const DEFAULT_RELAX: RelaxOptions = { momentum: 0.55, pressureStep: 0.07, minDist: 0.78 };

export class Relaxer {
  readonly g: SimGraph;
  pos: Float32Array;
  private old: Float32Array;
  private normals: Float32Array;
  private opts: RelaxOptions;
  private neighbors: Set<number>[];
  private before: Float32Array;
  private cellHead: Int32Array;
  private cellNext: Int32Array;
  private cellKey: Int32Array;
  iterations = 0;

  constructor(g: SimGraph, pos: Float32Array, opts: Partial<RelaxOptions> = {}) {
    this.g = g;
    this.pos = new Float32Array(pos);
    this.old = new Float32Array(pos);
    this.normals = new Float32Array(g.n * 3);
    this.before = new Float32Array(g.n * 3);
    this.cellHead = new Int32Array(HASH_SIZE);
    this.cellNext = new Int32Array(g.n);
    this.cellKey = new Int32Array(g.n);
    this.opts = { ...DEFAULT_RELAX, ...opts };
    // coppie collegate da un vincolo: non si respingono
    this.neighbors = Array.from({ length: g.n }, () => new Set<number>());
    for (let c = 0; c < g.ca.length; c++) { this.neighbors[g.ca[c]].add(g.cb[c]); this.neighbors[g.cb[c]].add(g.ca[c]); }
  }

  /** Esegue `iters` iterazioni; restituisce lo spostamento massimo dell'ultima. */
  step(iters: number): number {
    let maxMove = 0;
    for (let it = 0; it < iters; it++) {
      maxMove = this.iteration();
      this.iterations++;
    }
    return maxMove;
  }

  private iteration(): number {
    const { g, pos, old } = this;
    const n = g.n;
    // inerzia
    const before = this.before;
    before.set(pos);
    const mom = this.opts.momentum;
    for (let k = 0; k < n * 3; k++) {
      const v = pos[k] - old[k];
      pos[k] += v * mom;
    }
    // vincoli di distanza (Gauss-Seidel), più passate
    for (let pass = 0; pass < 2; pass++) {
      for (let c = 0; c < g.ca.length; c++) {
        const a = g.ca[c] * 3, b = g.cb[c] * 3;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (len < 1e-9) continue;
        const k = ((len - g.rest[c]) / len) * 0.5 * g.stiff[c];
        pos[a] += dx * k; pos[a + 1] += dy * k; pos[a + 2] += dz * k;
        pos[b] -= dx * k; pos[b + 1] -= dy * k; pos[b + 2] -= dz * k;
      }
    }
    // pressione dell'imbottitura
    if (g.pressure > 0) {
      this.computeNormals();
      const s = g.pressure * this.opts.pressureStep;
      const nm = this.normals;
      for (let k = 0; k < n * 3; k++) pos[k] += nm[k] * s;
    }
    this.repel();
    // lo stato "precedente" per l'inerzia è quello di inizio iterazione
    old.set(before);
    let maxMove = 0;
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 3] - before[i * 3], dy = pos[i * 3 + 1] - before[i * 3 + 1], dz = pos[i * 3 + 2] - before[i * 3 + 2];
      const m = dx * dx + dy * dy + dz * dz;
      if (m > maxMove) maxMove = m;
    }
    return Math.sqrt(maxMove);
  }

  /** Normale verso l'esterno (lato diritto): su × tangente. */
  computeNormals(): Float32Array {
    const { g, pos, normals } = this;
    normals.fill(0);
    for (let i = 0; i < g.n; i++) {
      if (g.kind[i] === KIND_CODE.virtual) continue;
      const fr = frame(g, pos, i);
      if (!fr) continue;
      normals[i * 3] = fr[6]; normals[i * 3 + 1] = fr[7]; normals[i * 3 + 2] = fr[8];
    }
    return normals;
  }

  /** Repulsione tra punti troppo vicini che non sono collegati (griglia spaziale con hash). */
  private repel() {
    const { g, pos, cellHead, cellNext, cellKey } = this;
    const d = this.opts.minDist;
    const inv = 1 / d;
    cellHead.fill(-1);
    const hash = (x: number, y: number, z: number) => (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) % HASH_SIZE;
    for (let i = 0; i < g.n; i++) {
      if (g.kind[i] === KIND_CODE.virtual) { cellKey[i] = -1; continue; }
      const h = hash(Math.floor(pos[i * 3] * inv), Math.floor(pos[i * 3 + 1] * inv), Math.floor(pos[i * 3 + 2] * inv));
      cellKey[i] = h;
      cellNext[i] = cellHead[h];
      cellHead[h] = i;
    }
    const d2 = d * d;
    for (let i = 0; i < g.n; i++) {
      if (cellKey[i] < 0) continue;
      const cx = Math.floor(pos[i * 3] * inv), cy = Math.floor(pos[i * 3 + 1] * inv), cz = Math.floor(pos[i * 3 + 2] * inv);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
        for (let j = cellHead[hash(cx + ox, cy + oy, cz + oz)]; j >= 0; j = cellNext[j]) {
          if (j <= i) continue;
          const dx = pos[j * 3] - pos[i * 3], dy = pos[j * 3 + 1] - pos[i * 3 + 1], dz = pos[j * 3 + 2] - pos[i * 3 + 2];
          const l2 = dx * dx + dy * dy + dz * dz;
          if (l2 >= d2 || l2 < 1e-12 || this.neighbors[i].has(j)) continue;
          const l = Math.sqrt(l2);
          const k = ((d - l) / l) * 0.5;
          pos[i * 3] -= dx * k; pos[i * 3 + 1] -= dy * k; pos[i * 3 + 2] -= dz * k;
          pos[j * 3] += dx * k; pos[j * 3 + 1] += dy * k; pos[j * 3 + 2] += dz * k;
        }
      }
    }
  }
}

const HASH_SIZE = 4093;

/**
 * Sistema di riferimento locale di un punto: tangente (lungo il giro), su (dal giro sotto),
 * normale (verso l'esterno). Restituisce [tx,ty,tz, ux,uy,uz, nx,ny,nz] normalizzati, o null.
 */
export function frame(g: SimGraph, pos: Float32Array, i: number): number[] | null {
  const P = (j: number) => [pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]];
  const p = P(i);
  const a = g.prev[i] >= 0 ? P(g.prev[i]) : p;
  const b = g.next[i] >= 0 ? P(g.next[i]) : p;
  let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  let u: number[];
  if (g.parentA[i] >= 0) {
    const qa = P(g.parentA[i]), qb = P(g.parentB[i]);
    u = [p[0] - (qa[0] + qb[0]) / 2, p[1] - (qa[1] + qb[1]) / 2, p[2] - (qa[2] + qb[2]) / 2];
  } else if (g.child[i] >= 0) {
    const c = P(g.child[i]);
    u = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
  } else u = [0, 1, 0];
  const norm = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
  const tn = norm(t);
  const un = norm(u);
  if (!tn || !un) return null;
  // normale = su × tangente (verso l'esterno), poi tangente ortogonale
  const nrm = norm([un[1] * tn[2] - un[2] * tn[1], un[2] * tn[0] - un[0] * tn[2], un[0] * tn[1] - un[1] * tn[0]]);
  if (!nrm) return null;
  t = [nrm[1] * un[2] - nrm[2] * un[1], nrm[2] * un[0] - nrm[0] * un[2], nrm[0] * un[1] - nrm[1] * un[0]];
  // t = n × u è ortogonale a entrambi; il verso coincide con la tangente originale
  return [t[0], t[1], t[2], un[0], un[1], un[2], nrm[0], nrm[1], nrm[2]];
}

/** Rilassa fino a convergenza (per test e per il primo calcolo). */
export function relaxToRest(g: SimGraph, pos: Float32Array, maxIters = 3000, tol = 2e-4, opts: Partial<RelaxOptions> = {}): Float32Array {
  const r = new Relaxer(g, pos, opts);
  let calm = 0;
  while (r.iterations < maxIters) {
    const m = r.step(10);
    calm = m < tol ? calm + 1 : 0;
    if (calm >= 3) break;
  }
  return r.pos;
}
