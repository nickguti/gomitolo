// Dal grafo dei punti (valutazione dello schema) al grafo di simulazione:
// nodi, vincoli di distanza e vicini per orientare le "V".

import type { Base, PieceEval, Stitch } from '../core/types';

/** Larghezza di un punto: l'unità di misura della simulazione. */
export const W = 1;

/** Altezza del punto in base al tipo (mb 1, mma 1,5, ma 2 — scalate sulla larghezza). */
export const HEIGHT: Record<Base | 'ch', number> = { sc: 0.96, hdc: 1.44, dc: 1.92, slst: 0.5, ch: 0.62 };

export const KIND_CODE: Record<Base | 'ch' | 'virtual', number> = { virtual: 0, sc: 1, hdc: 2, dc: 3, slst: 4, ch: 5 };

/** Tipi di vincolo (servono per i test e per pesarli). */
export const C_ROUND = 0, C_PARENT = 1, C_DIAG = 2, C_BEND_ROUND = 3, C_BEND_UP = 4, C_RING = 5, C_HOOP = 6;

export interface SimGraph {
  n: number;
  /** nodo → id del punto (-1 per i nodi virtuali, es. centro dell'anello) */
  stitchOf: Int32Array;
  /** chiave stabile per ripartire dalle posizioni precedenti */
  keys: string[];
  kind: Uint8Array;
  height: Float32Array;
  /** vincoli di distanza */
  ca: Int32Array;
  cb: Int32Array;
  rest: Float32Array;
  stiff: Float32Array;
  ctype: Uint8Array;
  /** vicini lungo il filo (per la tangente), -1 se assenti */
  prev: Int32Array;
  next: Int32Array;
  /** primo e ultimo genitore (giro sotto), -1 se assenti */
  parentA: Int32Array;
  parentB: Int32Array;
  /** un figlio (giro sopra), -1 se assente */
  child: Int32Array;
  /** triangoli della superficie (terne di nodi) */
  tris: Int32Array;
  /** pressione dell'imbottitura, 0..1 */
  pressure: number;
  /** per l'impaginazione iniziale */
  partOf: string[];
  roundOf: Int32Array;
  roundIdx: Int32Array; // indice del giro in PieceEval.rounds, -1 se fuori (catenella di base, centro)
}

export function buildSimGraph(ev: PieceEval): SimGraph {
  const { stitches, rounds } = ev;
  const nodeOf = new Int32Array(stitches.length).fill(-1);
  const stitchOf: number[] = [];
  const keys: string[] = [];
  const partOf: string[] = [];
  const roundOf: number[] = [];
  const roundIdx: number[] = [];
  const kind: number[] = [];
  const height: number[] = [];

  // posizione del punto nel suo giro (per le chiavi) e giro di appartenenza
  const ordinal = new Map<number, number>();
  const roundIndexOf = new Map<number, number>();
  rounds.forEach((r, ri) => r.stitchIds.forEach((id, k) => { ordinal.set(id, k); roundIndexOf.set(id, ri); }));

  const addNode = (s: Stitch | null, key: string, part: string, round: number, ri: number, k: number, h: number) => {
    const i = stitchOf.length;
    stitchOf.push(s ? s.id : -1);
    keys.push(key);
    partOf.push(part);
    roundOf.push(round);
    roundIdx.push(ri);
    kind.push(k);
    height.push(h);
    if (s) nodeOf[s.id] = i;
    return i;
  };

  for (const s of stitches) {
    if (s.turning) continue; // catenella per girare: non fa parte del tessuto
    // chiave stabile: riga dello schema + giro dentro la riga + posizione nel giro
    const info = s.lineId ? ev.lines[s.lineId] : undefined;
    const key = s.foundation
      ? `${s.partKey}:f:${s.index}`
      : `${info?.keyId ?? s.lineId ?? s.partKey}:${info ? s.round - info.from + info.keyOffset : s.round}:${ordinal.get(s.id) ?? s.id}`;
    addNode(s, key, s.partKey, s.round, roundIndexOf.get(s.id) ?? -1, KIND_CODE[s.kind], HEIGHT[s.kind]);
  }
  // centro dell'anello magico: uno per parte
  const ringCenter = new Map<string, number>();
  for (const s of stitches) {
    if (s.inRing && !ringCenter.has(s.partKey)) {
      ringCenter.set(s.partKey, addNode(null, `${s.partKey}:ringc`, s.partKey, 0, -1, KIND_CODE.virtual, 0));
    }
  }
  const n = stitchOf.length;

  const ca: number[] = [], cb: number[] = [], rest: number[] = [], stiff: number[] = [], ctype: number[] = [];
  const seen = new Set<string>();
  const C = (a: number, b: number, r: number, k: number, t: number) => {
    if (a < 0 || b < 0 || a === b) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    ca.push(a); cb.push(b); rest.push(r); stiff.push(k); ctype.push(t);
  };

  // vicini lungo il filo (saltando le catenelle per girare)
  const yarnPrev = (s: Stitch): number => {
    let p = s.prev;
    while (p !== null && stitches[p].turning) p = stitches[p].prev;
    return p === null ? -1 : nodeOf[p];
  };
  const prev = new Int32Array(n).fill(-1);
  const next = new Int32Array(n).fill(-1);
  const parentA = new Int32Array(n).fill(-1);
  const parentB = new Int32Array(n).fill(-1);
  const child = new Int32Array(n).fill(-1);
  const childrenCount = new Int32Array(n);

  for (const s of stitches) {
    const i = nodeOf[s.id];
    if (i < 0) continue;
    const p = yarnPrev(s);
    if (p >= 0) { prev[i] = p; next[p] = i; }
    const parents = s.parents.map((sl) => nodeOf[sl.id]).filter((x) => x >= 0);
    if (s.inRing) parents.push(ringCenter.get(s.partKey)!);
    if (parents.length) {
      parentA[i] = parents[0];
      parentB[i] = parents[parents.length - 1];
      for (const q of parents) { childrenCount[q]++; if (child[q] < 0) child[q] = i; }
    }
  }

  const roundCount = (i: number): number => {
    const ri = roundIdx[i];
    return ri >= 0 ? (rounds[ri].count ?? rounds[ri].stitchIds.length) : 0;
  };
  /** Corda tra due punti a distanza k lungo un giro chiuso di `cnt` punti. */
  const chord = (cnt: number, k: number, isRows: boolean) => {
    if (isRows || cnt < 3) return k * W;
    const R = (cnt * W) / (2 * Math.PI);
    return Math.min(k * W, 2 * R * Math.sin((Math.PI * k) / cnt));
  };

  for (let i = 0; i < n; i++) {
    const sid = stitchOf[i];
    if (sid < 0) continue;
    const s = stitches[sid];
    const h = height[i];
    const isRows = roundIdx[i] >= 0 ? rounds[roundIdx[i]].rows : false;
    // 1. lungo il giro: punto precedente sul filo
    const p = prev[i];
    if (p >= 0) {
      const sameRound = roundOf[p] === roundOf[i] && partOf[p] === partOf[i];
      // passaggio da un giro al successivo: in tondo è uno scalino in diagonale, in righe si sale
      const r = sameRound || s.foundation ? (kind[i] === KIND_CODE.ch || kind[p] === KIND_CODE.ch ? 0.85 * W : W) : isRows ? h : Math.hypot(W, h);
      C(p, i, r, sameRound || s.foundation ? 1 : 0.5, C_ROUND);
      // rigidità lungo il giro: il punto due posti prima
      const pp = prev[p];
      if (pp >= 0 && sameRound && roundOf[pp] === roundOf[i]) {
        // nel giro di unione i punti seguono ancora la curva della parte sottostante
        // (altrimenti il giro unito vorrebbe essere un unico grande cerchio e le gambe si spalancano)
        const q = parentA[i];
        const curveCount = q >= 0 && partOf[q] !== partOf[i] && roundIdx[q] >= 0 ? roundCount(q) : roundCount(i);
        C(pp, i, chord(curveCount, 2, isRows), 0.3, C_BEND_ROUND);
      }
    }
    // 2. verso il giro sotto
    const parents = s.parents.map((sl) => nodeOf[sl.id]).filter((x) => x >= 0);
    if (s.inRing) {
      const c = ringCenter.get(s.partKey)!;
      C(c, i, h, 1, C_RING);
    }
    for (const q of parents) {
      const lateral = parents.length > 1 || childrenCount[q] > 1 ? 0.5 * W : 0;
      C(q, i, Math.hypot(h, lateral), 1, C_PARENT);
    }
    // 3. diagonali con il punto precedente nello stesso giro
    if (p >= 0 && roundOf[p] === roundOf[i] && parents.length && parentB[p] >= 0) {
      const myFirst = parentA[i];
      const prevLast = parentB[p];
      if (myFirst !== prevLast && myFirst >= 0) {
        const d = Math.hypot(h, W);
        C(i, prevLast, d, 0.4, C_DIAG);
        C(p, myFirst, d, 0.4, C_DIAG);
      }
    }
    // 4. rigidità verticale: il nonno
    const q = parentA[i];
    if (q >= 0 && parentA[q] >= 0) {
      const g = parentA[q];
      C(g, i, h + height[q], 0.15, C_BEND_UP);
    }
  }

  // 5. cerchi: corde attraverso il giro (un quarto e metà giro). Tengono ogni giro chiuso un anello
  // regolare, così nessun punto può attraversare l'apertura. La lunghezza a riposo arriva da
  // calibrateRest (impaginazione ideale: cerchio, o stadio per l'ovale).
  rounds.forEach((r) => {
    if (r.rows || r.partKey.includes('+')) return;
    const ids = r.stitchIds.map((sid) => nodeOf[sid]).filter((x) => x >= 0 && stitches[stitchOf[x]].index >= 0 && !stitches[stitchOf[x]].bridge);
    const m = ids.length;
    if (m < 5) return;
    const steps = new Set([Math.floor(m / 2), Math.max(2, Math.round(m / 4))]);
    if (m >= 12) steps.add(Math.max(3, Math.round(m / 8)));
    for (const st of steps) for (let k = 0; k < m; k++) {
      const j = (k + st) % m;
      if (st * 2 === m && j < k) continue;
      C(ids[k], ids[j], chord(m, st, false), 0.25, C_HOOP);
    }
  });

  // triangoli della superficie: ogni punto con il suo vicino a sinistra nel giro (il giro è chiuso,
  // tranne nelle righe) e i loro genitori. Verso coerente: alto-sx, alto-dx, basso-dx / alto-sx, basso-dx, basso-sx.
  const tris: number[] = [];
  const roundPrev = new Int32Array(n).fill(-1);
  rounds.forEach((r) => {
    const ids = r.stitchIds.map((sid) => nodeOf[sid]).filter((x) => x >= 0 && stitches[stitchOf[x]].index >= 0 && parentA[x] >= 0);
    for (let k = 1; k < ids.length; k++) roundPrev[ids[k]] = ids[k - 1];
    if (!r.rows && ids.length > 2) roundPrev[ids[0]] = ids[ids.length - 1];
  });
  for (let i = 0; i < n; i++) {
    const a = parentA[i], z = parentB[i];
    if (a < 0) continue;
    // nelle righe il verso si inverte a ogni riga: si inverte anche il triangolo
    const ri = roundIdx[i];
    const flip = ri >= 0 && rounds[ri].rows && roundOf[i] % 2 === 0;
    const T = (x: number, y: number, w: number) => (flip ? tris.push(x, w, y) : tris.push(x, y, w));
    if (a !== z) T(i, z, a); // diminuzione: il punto copre più genitori
    const p = roundPrev[i];
    if (p < 0) continue;
    const b = parentB[p];
    T(p, i, a);
    if (a !== b) T(p, a, b);
  }

  // pressione dell'imbottitura: alta se il pezzo si richiude, zero se resta aperto (disco, tubo)
  let pressure = 0;
  const keysAll = [...new Set(rounds.map((r) => r.partKey))];
  const numsOf = (k: string) => k.split('+');
  // una parte è finale se nessun'altra la contiene (non è stata unita)
  const finals = keysAll.filter((k) => !keysAll.some((K) => K !== k && numsOf(k).every((x) => numsOf(K).includes(x))));
  for (const pk of finals) {
    const mine = rounds.filter((r) => numsOf(pk).length > 1 ? numsOf(r.partKey).every((x) => numsOf(pk).includes(x)) : r.partKey === pk);
    const own = rounds.filter((r) => r.partKey === pk);
    const last = own[own.length - 1];
    if (!last || last.rows || last.count == null) continue;
    const max = Math.max(...mine.map((r) => r.count ?? 0));
    if (max > 0) pressure = Math.max(pressure, Math.min(1, Math.max(0, 1 - last.count / max)));
  }

  return {
    n,
    stitchOf: Int32Array.from(stitchOf),
    keys,
    kind: Uint8Array.from(kind),
    height: Float32Array.from(height),
    ca: Int32Array.from(ca),
    cb: Int32Array.from(cb),
    rest: Float32Array.from(rest),
    stiff: Float32Array.from(stiff),
    ctype: Uint8Array.from(ctype),
    prev, next, parentA, parentB, child,
    tris: Int32Array.from(tris),
    pressure,
    partOf,
    roundOf: Int32Array.from(roundOf),
    roundIdx: Int32Array.from(roundIdx),
  };
}
