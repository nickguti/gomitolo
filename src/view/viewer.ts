// Vista 3D del progetto: ogni pezzo visibile è un gruppo; ogni punto è una maglia di lana
// (InstancedMesh di due anse a "V") orientata secondo i vicini, su una superficie di fondo dello
// stesso colore. I pezzi stanno affiancati a terra. Luce morbida d'ambiente, ombre sfumate.
// Comandi: un dito ruota, due dita spostano/zoom (OrbitControls).
// Tocco breve = seleziona un punto; pressione lunga = "togli" (in modalità Colora).

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { KIND_CODE, type SimGraph } from '../sim/graph';
import { upDirection } from '../sim/orient';
import { frame } from '../sim/relax';
import { THEME } from './theme';
import { makeLegGeometry, makeYarnMaterial } from './yarn';
import { SmoothSurface } from './surface';
import { C_BEND_ROUND, C_BEND_UP, C_DIAG, C_HOOP, C_PARENT, C_RING, C_ROUND } from '../sim/graph';

export interface PickInfo { pieceId: string; stitchId: number; x: number; y: number; long: boolean }

const GAP = 3; // distanza tra i pezzi affiancati
/** Spessore del filo rispetto alla larghezza reale della maglia. */
const STITCH_SCALE_W = 1.0;
/** Ogni gamba si allunga oltre piede e cima: le maglie vicine si sovrappongono del 20-30%. */
const LEG_STRETCH = 1.22;
/** Le gambe arrivano in alto a questa frazione della distanza dal punto vicino (0,5 = si toccano). */
const V_TOP = 0.4;
/** Le gambe stanno sollevate dalla superficie di fondo, così il loro retro non la buca (dentro una coppa). */
const LEG_LIFT = 0.14;
/** Quanto la superficie di fondo sta sotto le maglie, e quanto è più scura del filo. */
const SURFACE_INSET = 0.2;
const SURFACE_SHADE = 0.36; // lineare: a vista è circa il 70% della luminosità del filo
/** Nella vista di debug, anche le rigidità (diagonali, corde dei cerchi…), non solo i collegamenti. */
const DEBUG_ALL_LINKS = false;
/** Colori della vista di debug per tipo di collegamento. */
const DEBUG_COLORS: Record<number, number> = {
  [C_ROUND]: 0x1f6feb, // lungo il giro: blu
  [C_PARENT]: 0xd2452b, // verso il giro sotto: rosso
  [C_DIAG]: 0xb7b7b7, // diagonali: grigio
  [C_BEND_ROUND]: 0x7cc4ff, // rigidità del giro: azzurro
  [C_BEND_UP]: 0xf0a35e, // rigidità verticale: arancio
  [C_RING]: 0x8a3ffc, // centro dell'anello: viola
  [C_HOOP]: 0x37b26c, // corde del cerchio: verde
};
const LONG_PRESS_MS = 520;

interface PieceEntry {
  id: string;
  group: THREE.Group;
  graph: SimGraph;
  pos: Float32Array;
  stitchMesh: THREE.InstancedMesh;
  selMesh: THREE.InstancedMesh;
  surface: THREE.Mesh;
  smooth: SmoothSurface;
  /** ultimi giri chiusi a fine lavoro (pezzi imbottiti): un vertice in più al centro di ognuno */
  caps: number[][];
  /** posizioni (già rientrate) e colori della superficie, un valore per punto */
  surfBase: Float32Array;
  surfCol: Float32Array;
  /** vista di debug: nodi e collegamenti del grafo */
  debug: THREE.Group;
  instNode: number[]; // istanza → nodo
  nodeInst: Int32Array; // nodo → istanza
  baseColors: THREE.Color[];
  highlighted: number;
  box: THREE.Box3; // ingombro nelle coordinate già ruotate
  offset: THREE.Vector3; // posizione attuale del gruppo (interpolata)
  target: THREE.Vector3; // dove deve arrivare il gruppo
  placed: boolean;
  /** rotazione con cui mostrare il pezzo (inizio in basso, o dritto in su se piatto) */
  turn: THREE.Quaternion;
  turnTarget: THREE.Quaternion;
}

export class SceneViewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private world = new THREE.Group();
  private stitchGeo = makeLegGeometry();
  private stitchMat = makeYarnMaterial();
  private surfMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  /** vista di debug del grafo (solo nodi e collegamenti) */
  private debugGraph = false;
  private debugNodeMat = new THREE.PointsMaterial({ color: 0x2a2a2a, size: 7, sizeAttenuation: false });
  private debugLineMat = new THREE.LineBasicMaterial({ vertexColors: true });
  private selGeo = new THREE.SphereGeometry(0.16, 10, 8);
  private selMat = new THREE.MeshStandardMaterial({ color: THEME.accent, emissive: new THREE.Color(THEME.accent), emissiveIntensity: 0.6, roughness: 0.4 });
  private pieces = new Map<string, PieceEntry>();
  /** colori per pezzo (indice = id del punto) e punti selezionati */
  private colors = new Map<string, (string | null)[]>();
  private selection = new Map<string, Set<number>>();
  private order: string[] = [];
  private dirty = true;
  private raf = 0;
  private host: HTMLElement;
  private ro: ResizeObserver;
  private needsFit = true;
  private fitOnSettle = true;
  private onPick: (p: PickInfo | null) => void;
  private down: { x: number; y: number; t: number; n: number; lastX: number; lastY: number } | null = null;
  private longTimer: ReturnType<typeof setTimeout> | null = null;
  private longFired = false;
  private pointers = 0;
  /** in modalità Colora il punto toccato non si colora di terracotta (si vedono i colori veri) */
  pickHighlight = true;
  /** raggio inquadrato l'ultima volta: se il modello cresce o si restringe molto, si reinquadra */
  private fitRadius = 0;
  /** inquadratura verso cui la camera scivola dolcemente */
  private camGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  constructor(host: HTMLElement, onPick: (p: PickInfo | null) => void) {
    this.host = host;
    this.onPick = onPick;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.scene.background = new THREE.Color(THEME.bg);
    // luce d'ambiente morbida (una stanza chiara), più una luce principale per le ombre
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 800);
    this.camera.position.set(14, 12, 18);

    this.scene.add(new THREE.HemisphereLight(0xfff6ea, 0xcdb8a2, 0.6));
    const sun = new THREE.DirectionalLight(0xfff3e6, 2.0);
    sun.position.set(10, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 10;
    sun.shadow.blurSamples = 16;
    sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0xffe9dc, 0.45);
    rim.position.set(-12, 8, -10);
    this.scene.add(rim);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.ShadowMaterial({ opacity: 0.13 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const grid = new THREE.GridHelper(90, 45, new THREE.Color(THEME.line), new THREE.Color(THEME.ground));
    grid.position.y = 0.001;
    this.scene.add(grid);
    this.scene.add(this.world);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.screenSpacePanning = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.maxPolarAngle = Math.PI * 0.95;
    this.controls.addEventListener('change', () => { this.dirty = true; });

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onCancel);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      let moved = this.controls.update();
      if (this.camGoal) {
        this.camera.position.lerp(this.camGoal.pos, 0.12);
        this.controls.target.lerp(this.camGoal.target, 0.12);
        this.controls.update();
        moved = true;
        if (this.camera.position.distanceTo(this.camGoal.pos) < 0.05) this.camGoal = null;
      }
      if (this.animatePieces()) moved = true;
      if (this.dirty || moved) {
        this.renderer.render(this.scene, this.camera);
        this.dirty = false;
      }
    };
    loop();
  }

  /** Avvicina posizione e rotazione di ogni pezzo alla sua meta; true se qualcosa si è mosso. */
  private animatePieces(): boolean {
    let any = false;
    for (const e of this.pieces.values()) {
      if (e.offset.distanceToSquared(e.target) > 1e-6) {
        e.offset.lerp(e.target, 0.2);
        if (e.offset.distanceToSquared(e.target) < 1e-6) e.offset.copy(e.target);
        e.group.position.copy(e.offset);
        any = true;
      }
      if (e.turn.angleTo(e.turnTarget) > 1e-4) {
        e.turn.slerp(e.turnTarget, 0.2);
        e.group.quaternion.copy(e.turn);
        any = true;
      }
    }
    return any;
  }

  // ---- tocchi ----
  private clearLong() { if (this.longTimer) { clearTimeout(this.longTimer); this.longTimer = null; } }
  private onDown = (e: PointerEvent) => {
    this.pointers++;
    this.camGoal = null; // l'utente prende il controllo
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), n: this.pointers, lastX: e.clientX, lastY: e.clientY };
    this.longFired = false;
    this.clearLong();
    if (this.pointers === 1) {
      this.longTimer = setTimeout(() => {
        const d = this.down;
        if (!d || d.n > 1 || this.pointers !== 1) return;
        if (Math.hypot(d.lastX - d.x, d.lastY - d.y) > 8) return;
        this.longFired = true;
        this.pick(d.x, d.y, true);
      }, LONG_PRESS_MS);
    } else this.clearLong();
  };
  private onMove = (e: PointerEvent) => {
    if (!this.down) return;
    this.down.lastX = e.clientX;
    this.down.lastY = e.clientY;
    if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 8) this.clearLong();
  };
  private onCancel = () => { this.pointers = Math.max(0, this.pointers - 1); this.down = null; this.clearLong(); };
  private onUp = (e: PointerEvent) => {
    this.pointers = Math.max(0, this.pointers - 1);
    this.clearLong();
    const d = this.down;
    this.down = null;
    if (!d || d.n > 1 || this.longFired) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > LONG_PRESS_MS) return;
    this.pick(e.clientX, e.clientY, false);
  };

  private pick(cx: number, cy: number, long: boolean) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    // si accetta anche un tocco sulla superficie di fondo: punto più vicino del triangolo toccato
    let best: { e: PieceEntry; node: number; d: number } | null = null;
    for (const e of this.pieces.values()) {
      const hit = ray.intersectObject(e.stitchMesh, false).find((h) => h.instanceId !== undefined);
      if (hit && hit.instanceId !== undefined && (!best || hit.distance < best.d)) best = { e, node: e.instNode[hit.instanceId >> 1], d: hit.distance };
      const sh = ray.intersectObject(e.surface, false)[0];
      if (sh?.face && (!best || sh.distance < best.d - 0.15)) {
        const local = e.group.worldToLocal(sh.point.clone());
        let node = -1, nd = Infinity;
        for (let v = 0; v < e.graph.n; v++) {
          if (e.nodeInst[v] < 0) continue;
          const dd = Math.hypot(e.pos[v * 3] - local.x, e.pos[v * 3 + 1] - local.y, e.pos[v * 3 + 2] - local.z);
          if (dd < nd) { nd = dd; node = v; }
        }
        if (node >= 0) best = { e, node, d: sh.distance };
      }
    }
    if (!best) { if (!long) { this.clearHighlight(); this.onPick(null); } return; }
    this.clearHighlight();
    if (this.pickHighlight) this.setHighlightNode(best.e, best.node);
    this.onPick({ pieceId: best.e.id, stitchId: best.e.graph.stitchOf[best.node], x: cx - rect.left, y: cy - rect.top, long });
  }

  clearHighlight() {
    for (const e of this.pieces.values()) this.setHighlightNode(e, -1);
  }

  private setHighlightNode(e: PieceEntry, node: number) {
    const mesh = e.stitchMesh;
    const paint = (k: number, c: THREE.Color) => { mesh.setColorAt(2 * k, c); mesh.setColorAt(2 * k + 1, c); };
    if (e.highlighted >= 0 && e.highlighted < e.baseColors.length) paint(e.highlighted, e.baseColors[e.highlighted]);
    e.highlighted = node >= 0 ? e.nodeInst[node] : -1;
    if (e.highlighted >= 0) paint(e.highlighted, new THREE.Color(THEME.accent));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.dirty = true;
  }

  // ---- colori e selezione ----
  /** Colori di un pezzo (indice = id del punto; null = filato predefinito). */
  setColors(pieceId: string, colors: (string | null)[]) {
    this.colors.set(pieceId, colors);
    const e = this.pieces.get(pieceId);
    if (e) this.applyColors(e);
  }

  /** Punti selezionati di un pezzo (id dei punti). */
  setSelection(pieceId: string, ids: Set<number>) {
    this.selection.set(pieceId, ids);
    const e = this.pieces.get(pieceId);
    if (e) this.updateSelection(e);
  }

  private applyColors(e: PieceEntry) {
    const g = e.graph;
    const cols = this.colors.get(e.id);
    const base = new THREE.Color(THEME.yarn);
    const surf = e.surfCol;
    const tmp = new THREE.Color();
    for (let i = 0; i < g.n; i++) {
      const sid = g.stitchOf[i];
      const hex = sid >= 0 ? cols?.[sid] : null;
      tmp.copy(hex ? new THREE.Color(hex) : base);
      const k = e.nodeInst[i];
      if (k >= 0) {
        e.baseColors[k] = tmp.clone();
        if (k !== e.highlighted) { e.stitchMesh.setColorAt(2 * k, tmp); e.stitchMesh.setColorAt(2 * k + 1, tmp); }
      }
      // la superficie sotto le maglie: stesso colore, appena più scura
      surf[i * 3] = tmp.r * SURFACE_SHADE; surf[i * 3 + 1] = tmp.g * SURFACE_SHADE; surf[i * 3 + 2] = tmp.b * SURFACE_SHADE;
    }
    // il centro dell'anello prende il colore del primo giro
    for (let i = 0; i < g.n; i++) {
      if (g.kind[i] !== KIND_CODE.virtual) continue;
      const c = g.child[i];
      if (c >= 0) for (let k = 0; k < 3; k++) surf[i * 3 + k] = surf[c * 3 + k];
    }
    e.caps.forEach((ring, c) => this.capAverage(surf, ring, g.n + c));
    if (e.stitchMesh.instanceColor) e.stitchMesh.instanceColor.needsUpdate = true;
    this.refreshSurface(e);
    this.dirty = true;
  }

  private updateSelection(e: PieceEntry) {
    const sel = this.selection.get(e.id);
    const mesh = e.selMesh;
    const g = e.graph;
    let k = 0;
    if (sel && sel.size) {
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      for (let i = 0; i < g.n && k < mesh.instanceMatrix.count; i++) {
        if (!sel.has(g.stitchOf[i]) || e.nodeInst[i] < 0) continue;
        const fr = frame(g, e.pos, i);
        p.set(e.pos[i * 3], e.pos[i * 3 + 1], e.pos[i * 3 + 2]);
        if (fr) p.add(new THREE.Vector3(fr[3], fr[4], fr[5]).multiplyScalar(-0.4 * g.height[i])).add(new THREE.Vector3(fr[6], fr[7], fr[8]).multiplyScalar(0.32));
        m.makeTranslation(p.x, p.y, p.z);
        mesh.setMatrixAt(k++, m);
      }
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = k > 0;
    this.dirty = true;
  }

  // ---- pezzi ----
  /** Ordine da sinistra a destra dei pezzi visibili. */
  setOrder(ids: string[]) {
    this.order = ids;
    this.layout(false);
  }

  /** Nuove posizioni (e forse nuovo grafo) di un pezzo. */
  setPiece(id: string, g: SimGraph, pos: Float32Array, moving = false) {
    let e = this.pieces.get(id);
    if (!e || e.graph !== g) e = this.rebuild(id, g, e);
    e.pos = pos;
    this.updatePositions(e);
    this.updateSelection(e);
    if (!moving && this.fitOnSettle) { this.fitOnSettle = false; this.needsFit = true; }
    this.layout(this.needsFit);
  }

  removePiece(id: string) {
    const e = this.pieces.get(id);
    if (!e) return;
    this.world.remove(e.group);
    e.stitchMesh.dispose();
    e.selMesh.dispose();
    e.surface.geometry.dispose();
    this.disposeDebug(e);
    this.pieces.delete(id);
    this.colors.delete(id);
    this.selection.delete(id);
    this.layout(false);
    this.dirty = true;
  }

  /** Inquadra di nuovo tutto quando la forma si assesta. */
  refit() { this.needsFit = true; this.fitOnSettle = true; }

  private rebuild(id: string, g: SimGraph, old?: PieceEntry): PieceEntry {
    if (old) {
      old.group.remove(old.stitchMesh, old.surface, old.selMesh, old.debug);
      old.stitchMesh.dispose();
      old.selMesh.dispose();
      old.surface.geometry.dispose();
      this.disposeDebug(old);
    }
    const group = old?.group ?? new THREE.Group();
    if (!old) this.world.add(group);
    const instNode: number[] = [];
    const nodeInst = new Int32Array(g.n).fill(-1);
    for (let i = 0; i < g.n; i++) if (g.kind[i] !== KIND_CODE.virtual) { nodeInst[i] = instNode.length; instNode.push(i); }
    // due gambe (istanze) per maglia: 2k a sinistra, 2k+1 a destra
    const mesh = new THREE.InstancedMesh(this.stitchGeo, this.stitchMat, Math.max(1, 2 * instNode.length));
    mesh.count = 2 * instNode.length;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const base = new THREE.Color(THEME.yarn);
    const baseColors = instNode.map(() => base.clone());
    baseColors.forEach((c, k) => { mesh.setColorAt(2 * k, c); mesh.setColorAt(2 * k + 1, c); });
    group.add(mesh);

    const sel = new THREE.InstancedMesh(this.selGeo, this.selMat, Math.max(1, instNode.length));
    sel.count = 0;
    sel.visible = false;
    sel.frustumCulled = false; // i segni cambiano spesso: niente volume di ingombro da tenere aggiornato
    sel.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(sel);

    const caps = closingCaps(g);
    const capTris: number[] = [];
    caps.forEach((ring, c) => ring.forEach((a, k) => capTris.push(ring[(k + 1) % ring.length], a, g.n + c)));
    const nS = g.n + caps.length;
    const smooth = new SmoothSurface(nS, Int32Array.from([...g.tris, ...capTris]), 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(smooth.vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(smooth.vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(smooth.index), 1));
    const surface = new THREE.Mesh(geo, this.surfMat);
    surface.castShadow = true;
    surface.receiveShadow = true;
    group.add(surface);
    const debug = this.makeDebug(g);
    group.add(debug);
    mesh.visible = surface.visible = !this.debugGraph;
    debug.visible = this.debugGraph;

    const e: PieceEntry = {
      id, group, graph: g, pos: new Float32Array(g.n * 3), stitchMesh: mesh, selMesh: sel, surface, smooth, caps,
      surfBase: new Float32Array(nS * 3), surfCol: new Float32Array(nS * 3), debug, instNode, nodeInst, baseColors,
      highlighted: -1, box: new THREE.Box3(), offset: old?.offset ?? new THREE.Vector3(), target: old?.target ?? new THREE.Vector3(), placed: old?.placed ?? false,
      turn: old?.turn ?? new THREE.Quaternion(), turnTarget: old?.turnTarget ?? new THREE.Quaternion(),
    };
    this.pieces.set(id, e);
    this.applyColors(e);
    return e;
  }

  private updatePositions(e: PieceEntry) {
    const { graph: g, pos, stitchMesh: mesh } = e;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3(), up = new THREE.Vector3(), nrm = new THREE.Vector3();
    const foot = new THREE.Vector3(), top = new THREE.Vector3(), other = new THREE.Vector3();
    const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), mid = new THREE.Vector3();
    const P = (j: number, v: THREE.Vector3) => v.set(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
    // normali di tutti i punti (servono per sapere quanto si piega il lavoro sotto ogni gamba)
    const normals = new Float32Array(g.n * 3);
    for (let j = 0; j < g.n; j++) {
      const f = g.kind[j] !== KIND_CODE.virtual ? frame(g, pos, j) : null;
      if (f) { normals[j * 3] = f[6]; normals[j * 3 + 1] = f[7]; normals[j * 3 + 2] = f[8]; }
    }
    let footNode = -1;
    /** Una gamba: dal piede alla cima, con la faccia verso l'esterno (normale del punto). */
    const leg = (inst: number, wid: number) => {
      // dove il lavoro si piega (bordo tra fondo e parete) la corda passerebbe dentro la superficie:
      // si solleva della freccia dell'arco (lunghezza × angolo / 8)
      let bend = 0;
      if (footNode >= 0 && g.kind[footNode] !== KIND_CODE.virtual) {
        const d = nrm.x * normals[footNode * 3] + nrm.y * normals[footNode * 3 + 1] + nrm.z * normals[footNode * 3 + 2];
        bend = Math.acos(Math.max(-1, Math.min(1, d)));
      }
      ay.subVectors(top, foot);
      const len = ay.length();
      if (len < 1e-6) ay.copy(up); else ay.divideScalar(len);
      az.copy(nrm).addScaledVector(ay, -nrm.dot(ay));
      if (az.lengthSq() < 1e-9) az.set(0, 0, 1);
      az.normalize();
      ax.crossVectors(ay, az); // base destrorsa: x = y × z
      mid.addVectors(foot, top).multiplyScalar(0.5).addScaledVector(az, LEG_LIFT * wid + (len * bend) / 8);
      // dove l'imbottitura allunga le maglie anche il filo si allarga un po': niente righe vuote tra i giri
      const thick = Math.max(wid, 0.8 * len);
      m.makeBasis(ax.multiplyScalar(thick), ay.multiplyScalar(Math.max(len, 0.3) * LEG_STRETCH), az.multiplyScalar(thick)).setPosition(mid);
      mesh.setMatrixAt(inst, m);
    };
    // ultimo giro di un pezzo imbottito: le cime si stringono verso il centro della chiusura
    const capCenter = new Map<number, THREE.Vector3>();
    for (const ring of e.caps) {
      const c = new THREE.Vector3();
      for (const j of ring) c.add(P(j, other));
      c.divideScalar(ring.length);
      for (const j of ring) capCenter.set(j, c);
    }
    for (let k = 0; k < e.instNode.length; k++) {
      const i = e.instNode[k];
      P(i, p);
      const cc = capCenter.get(i);
      if (cc) p.lerp(cc, 0.55);
      const fr = frame(g, pos, i);
      if (fr) { up.set(fr[3], fr[4], fr[5]); nrm.set(fr[6], fr[7], fr[8]); }
      else { up.set(0, 1, 0); nrm.set(0, 0, 1); }
      // larghezza della maglia dalle distanze reali con le vicine
      const wid = this.span(g, pos, i) * STITCH_SCALE_W;
      const a = g.parentA[i], b = g.parentB[i];
      // gamba sinistra: dal (primo) punto sotto all'angolo in alto verso la maglia precedente
      footNode = a;
      if (a >= 0) P(a, foot); else foot.copy(p).addScaledVector(up, -g.height[i]);
      // anello magico: le gambe non arrivano fino al centro (resta il piccolo foro dell'anello)
      if (a >= 0 && g.kind[a] === KIND_CODE.virtual) foot.lerp(p, 0.35);
      if (g.prev[i] >= 0) top.copy(p).lerp(P(g.prev[i], other), V_TOP);
      else top.copy(p).addScaledVector(fr ? other.set(fr[0], fr[1], fr[2]) : other.set(1, 0, 0), -V_TOP);
      leg(2 * k, wid);
      // gamba destra: dall'(ultimo) punto sotto all'angolo verso la maglia dopo
      footNode = b;
      if (b >= 0) P(b, foot); else foot.copy(p).addScaledVector(up, -g.height[i]);
      if (b >= 0 && g.kind[b] === KIND_CODE.virtual) foot.lerp(p, 0.35);
      if (g.next[i] >= 0) top.copy(p).lerp(P(g.next[i], other), V_TOP);
      else top.copy(p).addScaledVector(fr ? other.set(fr[0], fr[1], fr[2]) : other.set(1, 0, 0), V_TOP);
      leg(2 * k + 1, wid);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    // superficie di fondo leggermente rientrata: si vede solo tra una maglia e l'altra
    const arr = e.surfBase;
    for (let i = 0; i < g.n; i++) {
      const fr = g.kind[i] !== KIND_CODE.virtual ? frame(g, pos, i) : null;
      const inset = fr ? SURFACE_INSET : 0;
      arr[i * 3] = pos[i * 3] - (fr ? fr[6] * inset : 0);
      arr[i * 3 + 1] = pos[i * 3 + 1] - (fr ? fr[7] * inset : 0);
      arr[i * 3 + 2] = pos[i * 3 + 2] - (fr ? fr[8] * inset : 0);
    }
    e.caps.forEach((ring, c) => this.capAverage(arr, ring, g.n + c));
    this.refreshSurface(e);
    this.updateDebug(e);
    // orientamento: inizio in basso (o dritto in su se piatto); si raggiunge dolcemente
    const upDir = upDirection(g, pos);
    if (upDir) e.turnTarget.setFromUnitVectors(new THREE.Vector3(...upDir), new THREE.Vector3(0, 1, 0));
    if (!e.placed) { e.turn.copy(e.turnTarget); e.group.quaternion.copy(e.turn); }
    // ingombro con la rotazione di destinazione (serve per appoggiare a terra e affiancare)
    e.box.makeEmpty();
    for (let i = 0; i < g.n; i++) {
      if (g.kind[i] === KIND_CODE.virtual) continue;
      e.box.expandByPoint(p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyQuaternion(e.turnTarget));
    }
    this.dirty = true;
  }

  /** Valore al centro di un giro chiuso: media dei punti del giro. */
  private capAverage(arr: Float32Array, ring: number[], at: number) {
    for (let k = 0; k < 3; k++) {
      let sum = 0;
      for (const i of ring) sum += arr[i * 3 + k];
      arr[at * 3 + k] = sum / ring.length;
    }
  }

  /** Ricalcola la superficie liscia da posizioni e colori dei punti. */
  private refreshSurface(e: PieceEntry) {
    const { pos, col } = e.smooth.update(e.surfBase, e.surfCol);
    const geo = e.surface.geometry;
    const pa = geo.getAttribute('position') as THREE.BufferAttribute;
    const ca = geo.getAttribute('color') as THREE.BufferAttribute;
    (pa.array as Float32Array).set(pos);
    (ca.array as Float32Array).set(col);
    pa.needsUpdate = true;
    ca.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    this.dirty = true;
  }

  // ---- vista di debug del grafo ----
  /** Mostra solo nodi e collegamenti del grafo (colorati per tipo), al posto della lana. */
  setDebugGraph(on: boolean) {
    this.debugGraph = on;
    for (const e of this.pieces.values()) {
      e.stitchMesh.visible = e.surface.visible = !on;
      e.debug.visible = on;
      if (on) this.updateDebug(e);
    }
    this.dirty = true;
  }

  get debugGraphOn() { return this.debugGraph; }

  private makeDebug(g: SimGraph): THREE.Group {
    const grp = new THREE.Group();
    const pts = new THREE.BufferGeometry();
    pts.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.n * 3), 3));
    const nodes = new THREE.Points(pts, this.debugNodeMat);
    nodes.frustumCulled = false;
    const lines = new THREE.BufferGeometry();
    const m = this.debugLinks(g).length;
    lines.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 6), 3));
    const col = new Float32Array(m * 6);
    const c = new THREE.Color();
    this.debugLinks(g).forEach((k, idx) => {
      c.set(DEBUG_COLORS[g.ctype[k]] ?? 0x888888);
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], idx * 6);
    });
    lines.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const seg = new THREE.LineSegments(lines, this.debugLineMat);
    seg.frustumCulled = false;
    grp.add(seg, nodes);
    return grp;
  }

  private updateDebug(e: PieceEntry) {
    if (!this.debugGraph) return;
    const { graph: g, pos } = e;
    const [seg, nodes] = e.debug.children as [THREE.LineSegments, THREE.Points];
    const pa = nodes.geometry.getAttribute('position') as THREE.BufferAttribute;
    (pa.array as Float32Array).set(pos.subarray(0, g.n * 3));
    pa.needsUpdate = true;
    const la = seg.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = la.array as Float32Array;
    this.debugLinks(g).forEach((k, idx) => {
      const a = g.ca[k] * 3, b = g.cb[k] * 3, o = idx * 6;
      arr[o] = pos[a]; arr[o + 1] = pos[a + 1]; arr[o + 2] = pos[a + 2];
      arr[o + 3] = pos[b]; arr[o + 4] = pos[b + 1]; arr[o + 5] = pos[b + 2];
    });
    la.needsUpdate = true;
    this.dirty = true;
  }

  /** Collegamenti mostrati nella vista di debug: lungo il filo, verso il giro sotto, anello (le
   *  rigidità interne della simulazione si aggiungono con DEBUG_ALL_LINKS). */
  private debugLinks(g: SimGraph): number[] {
    let cached = this.debugLinkCache.get(g);
    if (!cached) {
      cached = [];
      for (let k = 0; k < g.ca.length; k++) if (DEBUG_ALL_LINKS || g.ctype[k] === C_ROUND || g.ctype[k] === C_PARENT || g.ctype[k] === C_RING) cached.push(k);
      this.debugLinkCache.set(g, cached);
    }
    return cached;
  }
  private debugLinkCache = new WeakMap<SimGraph, number[]>();

  private disposeDebug(e: PieceEntry) {
    for (const ch of e.debug.children) (ch as THREE.Mesh).geometry.dispose();
  }

  /** Larghezza della maglia: metà della distanza tra il punto prima e quello dopo. */
  private span(g: SimGraph, pos: Float32Array, i: number): number {
    const a = g.prev[i] >= 0 ? g.prev[i] : i, b = g.next[i] >= 0 ? g.next[i] : i;
    if (a === b) return 1;
    const d = Math.hypot(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]) / 2;
    return Math.min(Math.max(d, 0.6), 1.5);
  }

  /** Affianca i pezzi lungo x, appoggiati a terra; il tutto centrato. Inquadra se richiesto. */
  private layout(fit: boolean) {
    const ids = [...this.order.filter((id) => this.pieces.has(id)), ...[...this.pieces.keys()].filter((id) => !this.order.includes(id))];
    const targets: [PieceEntry, THREE.Vector3][] = [];
    let x = 0;
    for (const id of ids) {
      const e = this.pieces.get(id)!;
      if (e.box.isEmpty()) continue;
      const w = e.box.max.x - e.box.min.x;
      targets.push([e, new THREE.Vector3(x - e.box.min.x, -e.box.min.y + 0.3, -(e.box.min.z + e.box.max.z) / 2)]);
      x += w + GAP;
    }
    const total = Math.max(0, x - GAP);
    const all = new THREE.Box3();
    for (const [e, t] of targets) {
      t.x -= total / 2;
      e.target.copy(t);
      if (fit || !e.placed) {
        e.offset.copy(t); e.placed = true; e.group.position.copy(e.offset);
        e.turn.copy(e.turnTarget); e.group.quaternion.copy(e.turn);
      }
      all.union(e.box.clone().translate(t));
    }
    if (all.isEmpty()) { this.dirty = true; return; }
    const size = all.getSize(new THREE.Vector3());
    const r = size.length() * 0.5 + 0.5;
    // il modello è cresciuto o si è ristretto molto: reinquadra dolcemente (se non lo si sta toccando)
    const drift = this.fitRadius > 0 && (r > this.fitRadius * 1.35 || r < this.fitRadius * 0.55) && this.pointers === 0;
    if (fit || drift) {
      this.needsFit = false;
      this.fitRadius = r;
      const center = all.getCenter(new THREE.Vector3());
      const vfov = (this.camera.fov * Math.PI) / 180;
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
      const dist = (r / Math.sin(Math.min(vfov, hfov) / 2)) * 1.05;
      const dir = drift ? this.camera.position.clone().sub(this.controls.target).normalize() : new THREE.Vector3(0.62, 0.48, 0.62).normalize();
      const pos = center.clone().addScaledVector(dir, dist);
      if (drift) this.camGoal = { pos, target: center };
      else { this.camGoal = null; this.camera.position.copy(pos); this.controls.target.copy(center); this.controls.update(); }
    }
    this.dirty = true;
  }

  /**
   * Foto del modello: inquadra tutti i pezzi (dalla direzione da cui si guarda ora) a una
   * dimensione fissa, scatta e rimette la vista com'era.
   */
  snapshot(opts: { width?: number; height?: number; type?: 'image/png' | 'image/jpeg'; quality?: number } = {}): string | null {
    const all = new THREE.Box3();
    for (const e of this.pieces.values()) if (!e.box.isEmpty()) all.union(e.box.clone().translate(e.target));
    if (all.isEmpty()) return null;
    const width = opts.width ?? 1600, height = opts.height ?? 1200;
    const r = this.renderer;
    const oldSize = r.getSize(new THREE.Vector2());
    const oldRatio = r.getPixelRatio();
    const oldPos = this.camera.position.clone(), oldTarget = this.controls.target.clone(), oldAspect = this.camera.aspect;
    const oldOffsets = [...this.pieces.values()].map((e) => [e, e.group.position.clone(), e.group.quaternion.clone()] as const);
    // pezzi alla loro posizione finale
    for (const e of this.pieces.values()) { e.group.position.copy(e.target); e.group.quaternion.copy(e.turnTarget); }
    r.setPixelRatio(1);
    r.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const center = all.getCenter(new THREE.Vector3());
    const radius = all.getSize(new THREE.Vector3()).length() * 0.5 + 0.3;
    const vfov = (this.camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const dist = (radius / Math.sin(Math.min(vfov, hfov) / 2)) * 0.95;
    const dir = oldPos.clone().sub(oldTarget).normalize();
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.camera.lookAt(center);
    r.render(this.scene, this.camera);
    const url = r.domElement.toDataURL(opts.type ?? 'image/png', opts.quality);
    // rimette tutto com'era
    for (const [e, p, q] of oldOffsets) { e.group.position.copy(p); e.group.quaternion.copy(q); }
    r.setPixelRatio(oldRatio);
    r.setSize(oldSize.x, oldSize.y, false);
    this.camera.aspect = oldAspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(oldPos);
    this.controls.target.copy(oldTarget);
    this.camera.lookAt(oldTarget);
    this.controls.update();
    this.dirty = true;
    return url;
  }

  resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.clearLong();
    this.ro.disconnect();
    this.controls.dispose();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onCancel);
    for (const id of [...this.pieces.keys()]) this.removePiece(id);
    this.stitchGeo.dispose();
    this.stitchMat.map?.dispose();
    this.stitchMat.bumpMap?.dispose();
    this.stitchMat.dispose();
    this.surfMat.dispose();
    this.debugNodeMat.dispose();
    this.debugLineMat.dispose();
    this.selGeo.dispose();
    this.selMat.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    el.remove();
  }
}

/**
 * Giri finali da chiudere nella superficie: in un pezzo imbottito l'ultimo giro (pochi punti, senza
 * giri sopra) si stringe col filo a fine lavoro, quindi non resta un buco aperto.
 */
function closingCaps(g: SimGraph): number[][] {
  if (g.pressure < 0.3) return [];
  const groups = new Map<string, number[]>();
  for (let i = 0; i < g.n; i++) {
    if (g.kind[i] === KIND_CODE.virtual || g.roundIdx[i] < 0) continue;
    const key = g.partOf[i] + ':' + g.roundIdx[i];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  }
  const caps: number[][] = [];
  for (const ring of groups.values()) {
    if (ring.length < 3 || ring.length > 12) continue;
    if (ring.some((i) => g.child[i] >= 0)) continue;
    caps.push(ring);
  }
  return caps;
}
