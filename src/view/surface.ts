// Superficie di fondo liscia: la rete dei punti (un vertice per punto) suddivisa due volte con la
// tassellazione di Phong (i nuovi vertici seguono la curvatura data dalle normali), così non si
// vedono facce piatte né spigoli, nemmeno sul bordo o all'interno di una coppa.

interface Level {
  /** vertici in ingresso e numero di spigoli (nuovi vertici = nIn + edges) */
  nIn: number;
  ea: Int32Array;
  eb: Int32Array;
  /** triangoli in ingresso e in uscita */
  trisIn: Int32Array;
  trisOut: Int32Array;
}

function buildLevel(nIn: number, tris: Int32Array): Level {
  const edgeIdx = new Map<number, number>();
  const ea: number[] = [], eb: number[] = [];
  const edge = (a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const key = lo * 1048576 + hi;
    let e = edgeIdx.get(key);
    if (e === undefined) { e = ea.length; edgeIdx.set(key, e); ea.push(lo); eb.push(hi); }
    return nIn + e;
  };
  const out: number[] = [];
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ab = edge(a, b), bc = edge(b, c), ca = edge(c, a);
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { nIn, ea: Int32Array.from(ea), eb: Int32Array.from(eb), trisIn: tris, trisOut: Int32Array.from(out) };
}

/** Normali dei vertici, pesate per area. */
function vertexNormals(n: number, pos: Float32Array, tris: Int32Array, out: Float32Array) {
  out.fill(0, 0, n * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { out[k] += nx; out[k + 1] += ny; out[k + 2] += nz; }
  }
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]);
    if (l > 1e-12) { out[i * 3] /= l; out[i * 3 + 1] /= l; out[i * 3 + 2] /= l; }
  }
}

export class SmoothSurface {
  private levels: Level[] = [];
  readonly vertexCount: number;
  readonly index: Int32Array;
  /** posizioni e colori di tutti i livelli (l'ultimo è quello disegnato) */
  private bufs: { pos: Float32Array; col: Float32Array; nrm: Float32Array }[] = [];

  constructor(n: number, tris: Int32Array, subdivisions = 2) {
    let nIn = n, t = tris;
    this.bufs.push({ pos: new Float32Array(n * 3), col: new Float32Array(n * 3), nrm: new Float32Array(n * 3) });
    for (let s = 0; s < subdivisions; s++) {
      const L = buildLevel(nIn, t);
      this.levels.push(L);
      nIn = L.nIn + L.ea.length;
      t = L.trisOut;
      this.bufs.push({ pos: new Float32Array(nIn * 3), col: new Float32Array(nIn * 3), nrm: new Float32Array(nIn * 3) });
    }
    this.vertexCount = nIn;
    this.index = t;
  }

  /** Posizioni e colori dei punti (livello 0) → posizioni e colori della superficie suddivisa. */
  update(basePos: Float32Array, baseCol: Float32Array): { pos: Float32Array; col: Float32Array } {
    this.bufs[0].pos.set(basePos.subarray(0, this.bufs[0].pos.length));
    this.bufs[0].col.set(baseCol.subarray(0, this.bufs[0].col.length));
    for (let s = 0; s < this.levels.length; s++) {
      const L = this.levels[s];
      const src = this.bufs[s], dst = this.bufs[s + 1];
      vertexNormals(L.nIn, src.pos, L.trisIn, src.nrm);
      dst.pos.set(src.pos.subarray(0, L.nIn * 3));
      dst.col.set(src.col.subarray(0, L.nIn * 3));
      const P = src.pos, N = src.nrm;
      for (let e = 0; e < L.ea.length; e++) {
        const a = L.ea[e] * 3, b = L.eb[e] * 3, o = (L.nIn + e) * 3;
        // tassellazione di Phong: punto medio proiettato sui piani tangenti dei due estremi
        let mx = 0, my = 0, mz = 0;
        const qx = (P[a] + P[b]) / 2, qy = (P[a + 1] + P[b + 1]) / 2, qz = (P[a + 2] + P[b + 2]) / 2;
        for (const v of [a, b]) {
          const d = (qx - P[v]) * N[v] + (qy - P[v + 1]) * N[v + 1] + (qz - P[v + 2]) * N[v + 2];
          mx += qx - d * N[v]; my += qy - d * N[v + 1]; mz += qz - d * N[v + 2];
        }
        const A = 0.75;
        dst.pos[o] = (1 - A) * qx + (A * mx) / 2;
        dst.pos[o + 1] = (1 - A) * qy + (A * my) / 2;
        dst.pos[o + 2] = (1 - A) * qz + (A * mz) / 2;
        for (let k = 0; k < 3; k++) dst.col[o + k] = (src.col[a + k] + src.col[b + k]) / 2;
      }
    }
    const last = this.bufs[this.bufs.length - 1];
    return { pos: last.pos, col: last.col };
  }
}
