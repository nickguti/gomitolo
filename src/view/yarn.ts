// Aspetto della lana: ogni maglia è una "V" fatta di due fili (tubi lungo una curva) uniti in basso,
// con i capi ritorti resi da una normal map generata, e un materiale opaco.

import * as THREE from 'three';

/** Raggio del filo, in larghezze di maglia. */
export const YARN_RADIUS = 0.29;

/**
 * Una gamba della V: un filo in coordinate locali x = di lato (larghezza della maglia 1),
 * y = dal piede (-0,5, sul punto del giro sotto) alla cima (+0,5, l'angolo in alto della maglia),
 * z = fuori dal lavoro. Ogni maglia ne usa due: partono dal punto sotto (o dai due punti sotto, in una
 * diminuzione) e arrivano agli angoli in alto che condivide con le maglie vicine. Così le V seguono
 * le distanze reali: si aprono a ventaglio dove il lavoro si allarga e si stringono dove cala.
 * Il filo si gonfia verso l'esterno a metà e rientra nel tessuto alle estremità.
 * Il colore dei vertici fa da ombra di contatto: più scuro dietro il filo e ai piedi della V.
 */
export function makeLegGeometry(): THREE.BufferGeometry {
  const SEG = 18, RAD = 10;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, -0.08),
    new THREE.Vector3(0, -0.26, 0.08),
    new THREE.Vector3(0, 0.0, 0.14),
    new THREE.Vector3(0, 0.26, 0.09),
    new THREE.Vector3(0, 0.5, -0.06),
  ], false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, SEG, YARN_RADIUS, RAD, false);
  // filo più pieno a metà e più sottile alle estremità (dove entra sotto le altre maglie)
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    curve.getPointAt(t, c);
    // estremità arrotondate e chiuse (niente tubo aperto in vista sul bordo)
    const f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 3)), 0.33) * (0.86 + 0.16 * Math.sin(Math.PI * t));
    for (let j = 0; j <= RAD; j++) {
      const k = i * (RAD + 1) + j;
      // sezione un po' schiacciata contro il lavoro (il filo è morbido)
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(f);
      v.z *= 0.8;
      v.add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  // ombra di contatto nei colori dei vertici (moltiplicata per il colore della maglia)
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    const nz = nrm.getZ(k), y = pos.getY(k), z = pos.getZ(k);
    const back = THREE.MathUtils.smoothstep(nz, -0.25, 1.0); // 0 = rivolto verso il lavoro (nei solchi)
    const low = THREE.MathUtils.clamp((y + 0.5) / 0.35, 0, 1); // 0 = al piede della V
    const deep = THREE.MathUtils.smoothstep(z, -0.12, 0.16); // 0 = dentro il tessuto
    const ao = (0.4 + 0.6 * back) * (0.8 + 0.2 * low) * (0.7 + 0.3 * deep);
    col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * Capi ritorti del filato: altezza generata (3 capi che girano attorno al filo, più fibre sottili),
 * da cui si ricavano una normal map e una leggera variazione di colore nei solchi tra i capi.
 * u = lungo il filo, v = attorno al filo (le coordinate della TubeGeometry).
 */
export function makeYarnTextures(): { map: THREE.DataTexture; normal: THREE.DataTexture } {
  const NU = 256, NV = 64;
  const PLIES = 4, TWISTS = 7; // giri dei capi lungo una gamba della V
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // rumore di fibra: valori casuali ripetibili, interpolati (si ripete come la trama)
  const FX = 72, FY = 30;
  const fib = Array.from({ length: FX * FY }, () => rnd());
  const at = (i: number, j: number) => fib[(((j % FY) + FY) % FY) * FX + (((i % FX) + FX) % FX)];
  const fiber = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
    const bot = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
    return top * (1 - fy) + bot * fy;
  };
  const height = new Float32Array(NU * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const u = i / NU, v = j / NV;
    // posizione attraverso i capi (elica) e lungo il capo
    const across = PLIES * v + TWISTS * u;
    const s = across - Math.floor(across);
    const ply = Math.pow(Math.sin(Math.PI * s), 0.4); // capo tondo, solco stretto tra due capi
    // fibre: righe sottili quasi parallele al capo, con piccole irregolarità
    const f = fiber(across * 24, (u * FY) % FY);
    height[j * NU + i] = ply * 0.85 + 0.15 * f;
  }
  const H = (i: number, j: number) => height[(((j % NV) + NV) % NV) * NU + (((i % NU) + NU) % NU)];
  const normal = new Uint8Array(NU * NV * 4);
  const color = new Uint8Array(NU * NV * 4);
  const STRENGTH = 1.6;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const du = (H(i + 1, j) - H(i - 1, j)) * 0.5 * STRENGTH * 2;
    const dv = (H(i, j + 1) - H(i, j - 1)) * 0.5 * STRENGTH;
    const nx = -du, ny = -dv, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const k = (j * NU + i) * 4;
    normal[k] = Math.round(((nx / l) * 0.5 + 0.5) * 255);
    normal[k + 1] = Math.round(((ny / l) * 0.5 + 0.5) * 255);
    normal[k + 2] = Math.round(((nz / l) * 0.5 + 0.5) * 255);
    normal[k + 3] = 255;
    // nei solchi tra i capi il colore è un po' più scuro
    const g = Math.round(255 * (0.86 + 0.14 * H(i, j)));
    color[k] = color[k + 1] = color[k + 2] = g;
    color[k + 3] = 255;
  }
  const tex = (data: Uint8Array) => {
    const t = new THREE.DataTexture(data, NU, NV, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  const map = tex(color);
  map.colorSpace = THREE.SRGBColorSpace;
  const nmap = tex(normal);
  nmap.colorSpace = THREE.NoColorSpace;
  return { map, normal: nmap };
}

/** Materiale della lana: opaco (ruvidezza 0,9), capi ritorti dalla normal map, un filo di peluria. */
export function makeYarnMaterial(): THREE.MeshPhysicalMaterial {
  const { map, normal } = makeYarnTextures();
  return new THREE.MeshPhysicalMaterial({
    map,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
    sheen: 0.35,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(0xffffff),
  });
}
