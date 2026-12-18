// Posizioni iniziali calcolate dallo schema, e ripartenza dalle posizioni precedenti.
// Raggio del giro = punti × larghezza / 2π; l'altezza dipende dalla differenza di raggio
// (6 aumenti a giro → disco piatto).

import type { PieceEval } from '../core/types';
import { C_BEND_UP, C_DIAG, C_HOOP, C_PARENT, C_RING, C_ROUND, KIND_CODE, W, type SimGraph } from './graph';

type V3 = [number, number, number];

export function initialPositions(g: SimGraph, ev: PieceEval): Float32Array {
  const pos = new Float32Array(g.n * 3);
  const done = new Uint8Array(g.n);
  const set = (i: number, v: V3) => { pos[i * 3] = v[0]; pos[i * 3 + 1] = v[1]; pos[i * 3 + 2] = v[2]; done[i] = 1; };
  const get = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  // posizione lungo il giro come angolo 0..2π (per allineare i giri ai genitori);
  // per la catenella di base dell'ovale serve anche il lato B
  const theta = new Float64Array(g.n).fill(NaN);
  const thetaB = new Float64Array(g.n).fill(NaN);
  const nodeOfStitch = new Map<number, number>();
  for (let i = 0; i < g.n; i++) if (g.stitchOf[i] >= 0) nodeOfStitch.set(g.stitchOf[i], i);

  // origine di ogni parte di base, affiancate lungo x
  const baseParts = [...new Set(g.partOf.flatMap((k) => k.split('+')))].sort((a, b) => +a - +b);
  const maxR = new Map<string, number>();
  // raggio massimo di ogni parte, solo dai suoi giri (non da quelli del pezzo già unito)
  for (const r of ev.rounds) {
    if (r.partKey.includes('+')) continue;
    const R = ((r.count ?? 0) * W) / (2 * Math.PI);
    maxR.set(r.partKey, Math.max(maxR.get(r.partKey) ?? 0, R));
  }
  const origin = new Map<string, V3>();
  let x = 0;
  // parti unite: la distanza tra i bordi è quella della catenella a ponte
  const bridgeCount = ev.stitches.filter((st) => st.bridge).length;
  const joins = Math.max(1, new Set(ev.rounds.filter((r) => r.partKey.includes('+')).map((r) => r.partKey)).size);
  const halfGap = bridgeCount ? Math.max(0.3, ((bridgeCount / joins) * 0.85 * 0.9) / 2) : 0.6;
  baseParts.forEach((k, idx) => {
    const R = maxR.get(k) ?? 1;
    if (idx > 0) x += R + halfGap;
    origin.set(k, [x, 0, 0]);
    x += R + halfGap;
  });
  // centra l'insieme: metà strada tra la prima e l'ultima parte
  const firstX = origin.get(baseParts[0])?.[0] ?? 0;
  const lastX = origin.get(baseParts[baseParts.length - 1])?.[0] ?? 0;
  const shift = (firstX + lastX) / 2;
  for (const [k, o] of origin) origin.set(k, [o[0] - shift, 0, 0]);
  const originOf = (key: string): V3 => {
    const ks = key.split('+').map((k) => origin.get(k) ?? [0, 0, 0]);
    return [ks.reduce((a, o) => a + o[0], 0) / ks.length, 0, 0];
  };

  // catenella di base e centro dell'anello
  for (let i = 0; i < g.n; i++) {
    if (g.kind[i] === KIND_CODE.virtual) { set(i, originOf(g.partOf[i])); continue; }
    if (!g.keys[i].includes(':f:')) continue;
  }
  const foundation = new Map<string, number[]>();
  for (let i = 0; i < g.n; i++) if (g.keys[i].includes(':f:')) {
    const k = g.partOf[i];
    if (!foundation.has(k)) foundation.set(k, []);
    foundation.get(k)!.push(i);
  }
  const startOf = new Map<string, string>();
  for (const r of ev.rounds) if (!startOf.has(r.partKey)) startOf.set(r.partKey, r.start);
  // tratto dritto dello "stadio" di ogni parte (0 = cerchio; ovale = lunghezza della catenella)
  const straight = new Map<string, number>();
  const ringState = new Map<string, { y: number; r: number }>();
  for (const [k, ids] of foundation) {
    const o = originOf(k);
    const N = ids.length;
    const start = startOf.get(k);
    const joinedRound = ev.rounds.some((r) => r.partKey === k && r.start === 'chain' && !r.rows);
    if (start === 'oval') {
      const L = Math.max(0, N - 2) * 0.85 * W;
      straight.set(k, L);
      ringState.set(k, { y: 0, r: 0 });
      ids.forEach((id, j) => {
        const x = -L / 2 + j * 0.85 * W;
        set(id, [o[0] + x, 0, o[2]]);
        const P = Math.max(2 * L, 1e-6);
        theta[id] = (2 * Math.PI * Math.max(0, L / 2 - x)) / P;
        thetaB[id] = (2 * Math.PI * (L + x + L / 2)) / P;
      });
      continue;
    }
    ids.forEach((id, j) => {
      if (joinedRound) {
        const R = (N * W) / (2 * Math.PI);
        theta[id] = (2 * Math.PI * j) / N + Math.PI / 2;
        set(id, [o[0] + R * Math.cos(theta[id]), 0, o[2] + R * Math.sin(theta[id])]);
      } else set(id, [o[0] + (j - (N - 1) / 2) * 0.85 * W, 0, o[2]]);
    });
    if (joinedRound) ringState.set(k, { y: 0, r: (N * W) / (2 * Math.PI) });
  }
  /** Punto sul perimetro di uno stadio (tratto dritto L, raggio r) all'angolo-parametro t. */
  const stadium = (L: number, r: number, t: number): [number, number] => {
    const P = 2 * L + 2 * Math.PI * r;
    let sg = (((t / (2 * Math.PI)) % 1) + 1) % 1 * P;
    if (sg < L) return [L / 2 - sg, r];
    sg -= L;
    if (sg < Math.PI * r) { const f = Math.PI / 2 + sg / r; return [-L / 2 + r * Math.cos(f), r * Math.sin(f)]; }
    sg -= Math.PI * r;
    if (sg < L) return [-L / 2 + sg, -r];
    sg -= L;
    const f = -Math.PI / 2 + sg / r;
    return [L / 2 + r * Math.cos(f), r * Math.sin(f)];
  };
  const parentTheta = (i: number): number[] => {
    const s = ev.stitches[g.stitchOf[i]];
    const out: number[] = [];
    for (const sl of s.parents) {
      const q = nodeOfStitch.get(sl.id);
      if (q === undefined) continue;
      const t = sl.side === 'b' && !Number.isNaN(thetaB[q]) ? thetaB[q] : theta[q];
      if (!Number.isNaN(t)) out.push(t);
    }
    if (s.inRing) return [];
    return out;
  };
  const avgHeight = (ids: number[]) => ids.reduce((a, i) => a + g.height[i], 0) / Math.max(1, ids.length);
  const circMean = (angles: number[]) => {
    let sx = 0, sy = 0;
    for (const a of angles) { sx += Math.cos(a); sy += Math.sin(a); }
    return Math.atan2(sy, sx);
  };

  /**
   * Prima del giro di unione: ruota ogni parte attorno al suo asse in modo che il punto da cui
   * parte il lavoro sulla parte (il primo punto del suo ultimo giro) guardi verso le altre parti.
   * Così la catenella a ponte nasce corta e non attraversa una gamba.
   */
  const joinedDone = new Set<string>();
  const faceEachOther = (mergedKey: string) => {
    const keys = mergedKey.split('+');
    const centers = keys.map((k) => origin.get(k) ?? [0, 0, 0]);
    keys.forEach((k, idx) => {
      const own = ev.rounds.filter((r) => r.partKey === k);
      const last = own[own.length - 1];
      const anchor = last?.stitchIds.map((id) => nodeOfStitch.get(id)).find((i) => i !== undefined && ev.stitches[g.stitchOf[i]].index >= 0);
      if (anchor === undefined) return;
      const o = centers[idx];
      const others = centers.filter((_, j) => j !== idx);
      const tx = others.reduce((a, c) => a + c[0], 0) / others.length - o[0];
      const tz = others.reduce((a, c) => a + c[2], 0) / others.length - o[2];
      const want = Math.atan2(tz, tx);
      const have = Math.atan2(pos[anchor * 3 + 2] - o[2], pos[anchor * 3] - o[0]);
      const d = want - have;
      const c = Math.cos(d), sn = Math.sin(d);
      for (let i = 0; i < g.n; i++) {
        if (g.partOf[i] !== k || !done[i]) continue;
        const px = pos[i * 3] - o[0], pz = pos[i * 3 + 2] - o[2];
        pos[i * 3] = o[0] + px * c - pz * sn;
        pos[i * 3 + 2] = o[2] + px * sn + pz * c;
        if (!Number.isNaN(theta[i])) theta[i] += d;
        if (!Number.isNaN(thetaB[i])) thetaB[i] += d;
      }
    });
  };

  for (const r of ev.rounds) {
    if (r.partKey.includes('+') && !joinedDone.has(r.partKey)) { joinedDone.add(r.partKey); faceEachOther(r.partKey); }
    const nodes = r.stitchIds.map((id) => nodeOfStitch.get(id)).filter((i): i is number => i !== undefined);
    if (!nodes.length) continue;
    const stitches = ev.stitches;
    const counted = nodes.filter((i) => stitches[g.stitchOf[i]].index >= 0);
    const circular = !r.rows && !r.partKey.includes('+') && (r.start === 'ring' || r.start === 'chain' || r.start === 'oval');
    const o = originOf(r.partKey);

    if (circular && counted.length >= 3) {
      const st = ringState.get(r.partKey) ?? { y: 0, r: 0 };
      const n = counted.length;
      const L = Math.min(straight.get(r.partKey) ?? 0, Math.max(0, (n * W - 2 * Math.PI * 0.3) / 2));
      const R = Math.max(0.3, (n * W - 2 * L) / (2 * Math.PI));
      const h = avgHeight(counted);
      const dR = R - st.r;
      const dy = Math.sqrt(Math.max(h * h - dR * dR, 0));
      const y = st.r === 0 && r.start === 'ring' ? 0 : st.y + dy;
      const diffs: number[] = [];
      counted.forEach((i, k) => {
        const pa = parentTheta(i);
        if (pa.length) diffs.push(circMean(pa) - (2 * Math.PI * k) / n);
      });
      const offset = diffs.length ? circMean(diffs) : 0;
      counted.forEach((i, k) => {
        const t = (2 * Math.PI * k) / n + offset;
        theta[i] = t;
        const [px, pz] = stadium(L, R, t);
        set(i, [o[0] + px, y, o[2] + pz]);
      });
      ringState.set(r.partKey, { y, r: R });
    } else {
      // in base ai genitori: sopra (righe) o verso l'esterno e in alto
      const withParents = nodes.filter((i) => g.parentA[i] >= 0 && done[g.parentA[i]]);
      const cen: V3 = [0, 0, 0];
      for (const i of withParents) { const a = get(g.parentA[i]); cen[0] += a[0]; cen[1] += a[1]; cen[2] += a[2]; }
      if (withParents.length) { cen[0] /= withParents.length; cen[1] /= withParents.length; cen[2] /= withParents.length; }
      const prevCount = new Set(withParents.map((i) => g.parentA[i])).size || 1;
      const grow = Math.max(0, (counted.length - prevCount) / prevCount) * 2;
      for (const i of withParents) {
        const a = get(g.parentA[i]);
        const b = get(g.parentB[i]);
        const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        const h = g.height[i];
        const s = stitches[g.stitchOf[i]];
        let dir: V3;
        const side = s.parents[0]?.side;
        if (r.rows) dir = [0, 1, 0];
        else if (side) dir = [0, 0.35, side === 'a' ? 1 : -1];
        else {
          let rx = m[0] - cen[0], rz = m[2] - cen[2];
          const rl = Math.hypot(rx, rz) || 1;
          rx /= rl; rz /= rl;
          dir = [rx * grow, 1, rz * grow];
        }
        const dl = Math.hypot(...dir) || 1;
        set(i, [m[0] + (dir[0] / dl) * h, m[1] + (dir[1] / dl) * h, m[2] + (dir[2] / dl) * h]);
        if (!Number.isNaN(theta[g.parentA[i]])) theta[i] = theta[g.parentA[i]];
      }
      // ripartisci i fratelli (aumenti) che finirebbero nello stesso punto
      const byParent = new Map<number, number[]>();
      for (const i of withParents) {
        const q = g.parentA[i];
        if (!byParent.has(q)) byParent.set(q, []);
        byParent.get(q)!.push(i);
      }
      for (const sib of byParent.values()) {
        if (sib.length < 2) continue;
        sib.forEach((i, k) => {
          const t = g.prev[i] >= 0 && g.next[i] >= 0 ? [get(g.next[i]), get(g.prev[i])] : null;
          let tx = 1, tz = 0;
          if (t && done[g.next[i]] && done[g.prev[i]]) { tx = t[0][0] - t[1][0]; tz = t[0][2] - t[1][2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; }
          const off = (k - (sib.length - 1) / 2) * 0.5 * W;
          const p = get(i);
          set(i, [p[0] + tx * off, p[1], p[2] + tz * off]);
        });
      }
    }
  }

  // punti senza genitori (catenelle a ponte, asole): in fila tra il punto precedente e il prossimo lavorato
  for (let i = 0; i < g.n; i++) {
    if (done[i]) continue;
    let run = [i];
    let j = i + 1;
    while (j < g.n && !done[j] && g.kind[j] !== KIND_CODE.virtual) { run.push(j); j++; }
    const start: V3 = g.prev[i] >= 0 && done[g.prev[i]] ? get(g.prev[i]) : [0, 0, 0];
    let end: V3 = [start[0] + run.length * W, start[1], start[2]];
    for (let k = j; k < g.n; k++) {
      if (g.parentA[k] >= 0 && done[g.parentA[k]] && g.kind[g.parentA[k]] !== KIND_CODE.ch) { end = get(g.parentA[k]); break; }
    }
    run.forEach((id, k) => {
      const t = (k + 1) / (run.length + 1);
      set(id, [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t + 0.3, start[2] + (end[2] - start[2]) * t]);
    });
    run = [];
    i = j - 1;
  }
  // figli delle catenelle a ponte ancora da piazzare (ripasso semplice)
  return pos;
}

/**
 * Calibra le lunghezze a riposo verso il giro sotto: un punto non sta esattamente sopra il suo
 * genitore ma spostato di lato (nei giri con aumenti, o nella spirale). Lo spostamento laterale
 * ideale si legge dall'impaginazione iniziale lungo la tangente del giro; quello in altezza resta
 * l'altezza del punto. Modifica g.rest.
 */
export function calibrateRest(g: SimGraph, init: Float32Array): void {
  const tangent = (i: number): V3 | null => {
    const a = g.prev[i] >= 0 ? g.prev[i] : i;
    const b = g.next[i] >= 0 ? g.next[i] : i;
    if (a === b) return null;
    const t: V3 = [init[b * 3] - init[a * 3], init[b * 3 + 1] - init[a * 3 + 1], init[b * 3 + 2] - init[a * 3 + 2]];
    const l = Math.hypot(...t);
    return l > 1e-9 ? [t[0] / l, t[1] / l, t[2] / l] : null;
  };
  const lateral = (i: number, j: number): number => {
    const t = tangent(i);
    if (!t) return 0;
    const d = (init[j * 3] - init[i * 3]) * t[0] + (init[j * 3 + 1] - init[i * 3 + 1]) * t[1] + (init[j * 3 + 2] - init[i * 3 + 2]) * t[2];
    return Math.abs(d);
  };
  const dist = (a: number, b: number) => Math.hypot(init[b * 3] - init[a * 3], init[b * 3 + 1] - init[a * 3 + 1], init[b * 3 + 2] - init[a * 3 + 2]);
  for (let c = 0; c < g.ca.length; c++) {
    const type = g.ctype[c];
    const a0 = g.ca[c], b0 = g.cb[c];
    const virtual = g.kind[a0] === KIND_CODE.virtual || g.kind[b0] === KIND_CODE.virtual;
    // cerchi e centro dell'anello: la distanza dell'impaginazione ideale (il giro 1 ha il raggio
    // dei suoi punti: con 8 o 10 punti l'anello è più largo dell'altezza di un punto)
    if (type === C_HOOP || (virtual && (type === C_RING || type === C_BEND_UP))) {
      g.rest[c] = Math.max(0.3 * W, dist(a0, b0));
      continue;
    }
    if (type !== C_PARENT && type !== C_DIAG && type !== C_BEND_UP) continue;
    const a = g.ca[c], b = g.cb[c];
    // il figlio è quello più in alto nel grafo (creato dopo)
    const child = a > b ? a : b, other = a > b ? b : a;
    const lat = Math.min(lateral(child, other), type === C_DIAG ? 1.6 * W : 0.75 * W);
    if (type === C_PARENT) {
      // se il giro si allarga più dell'altezza del punto (es. 8 aumenti su 8), il tessuto resta
      // piatto e il punto si allunga: la distanza ideale è quella dell'impaginazione (fino a 1,5 h)
      g.rest[c] = Math.max(Math.hypot(g.height[child], lat), Math.min(dist(a, b), 1.5 * g.height[child]));
    }
    else if (type === C_DIAG) {
      // diagonale: la distanza nell'impaginazione ideale (le diagonali tengono la forma, non la creano)
      const d = Math.hypot(init[b * 3] - init[a * 3], init[b * 3 + 1] - init[a * 3 + 1], init[b * 3 + 2] - init[a * 3 + 2]);
      g.rest[c] = Math.min(Math.max(d, 0.8 * W), Math.hypot(g.height[child], 1.6 * W));
    }
    else g.rest[c] = Math.hypot(g.rest[c], lat);
  }
  // imbottitura: le maglie si allungano in verticale (i "pali" si aprono), non in larghezza
  const stretch = 1 + STUFFING_STRETCH * g.pressure;
  if (stretch !== 1) for (let c = 0; c < g.ca.length; c++) {
    const t = g.ctype[c];
    if (t === C_PARENT || t === C_BEND_UP || t === C_RING) g.rest[c] *= stretch;
  }
}

/** Allungamento verticale delle maglie con imbottitura piena (pressione 1). */
export const STUFFING_STRETCH = 0.3;

/** Riparte dalle posizioni precedenti (per chiave); i punti nuovi seguono i vicini già noti. */
export function warmStart(g: SimGraph, init: Float32Array, old: Map<string, V3> | null): Float32Array {
  if (!old || old.size === 0) return init;
  const pos = new Float32Array(init);
  const known = new Uint8Array(g.n);
  let matched = 0;
  for (let i = 0; i < g.n; i++) {
    const p = old.get(g.keys[i]);
    if (p) { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; known[i] = 1; matched++; }
  }
  // se si riconosce meno di metà dei punti, meglio ripartire dall'impaginazione pulita
  if (matched < g.n * 0.5) return init;
  const adj: number[][] = Array.from({ length: g.n }, () => []);
  for (let c = 0; c < g.ca.length; c++) {
    const t = g.ctype[c];
    if (t !== C_ROUND && t !== C_PARENT && t !== C_RING) continue;
    adj[g.ca[c]].push(g.cb[c]);
    adj[g.cb[c]].push(g.ca[c]);
  }
  // spostamento medio tra posizioni note e impaginazione nuova
  const offset = (i: number): V3 | null => {
    let ox = 0, oy = 0, oz = 0, k = 0;
    for (const j of adj[i]) if (known[j]) {
      ox += pos[j * 3] - init[j * 3]; oy += pos[j * 3 + 1] - init[j * 3 + 1]; oz += pos[j * 3 + 2] - init[j * 3 + 2]; k++;
    }
    return k ? [ox / k, oy / k, oz / k] : null;
  };
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < g.n; i++) {
      if (known[i]) continue;
      const o = offset(i);
      if (!o) continue;
      pos[i * 3] = init[i * 3] + o[0]; pos[i * 3 + 1] = init[i * 3 + 1] + o[1]; pos[i * 3 + 2] = init[i * 3 + 2] + o[2];
      known[i] = 2;
      changed = true;
    }
  }
  return pos;
}

/** Posizioni per chiave, da passare a warmStart al prossimo aggiornamento. */
export function positionsByKey(g: SimGraph, pos: Float32Array): Map<string, V3> {
  const m = new Map<string, V3>();
  for (let i = 0; i < g.n; i++) m.set(g.keys[i], [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
  return m;
}
