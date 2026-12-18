// Collega schema → grafo → posizioni iniziali → worker, e ricorda le posizioni per
// ripartire da lì a ogni modifica (la forma si trasforma in modo fluido).

import type { PieceEval } from '../core/types';
import { buildSimGraph, type SimGraph } from './graph';
import { calibrateRest, initialPositions, positionsByKey, warmStart } from './layout';
import type { FromWorker, ToWorker } from './relax.worker';

export interface ShapeFrame {
  graph: SimGraph;
  pos: Float32Array;
  moving: boolean;
}

export class ShapeSim {
  private worker: Worker;
  private job = 0;
  private graph: SimGraph | null = null;
  private last: Float32Array | null = null;
  private onFrame: (f: ShapeFrame) => void;

  constructor(onFrame: (f: ShapeFrame) => void) {
    this.onFrame = onFrame;
    this.worker = new Worker(new URL('./relax.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.job !== this.job || !this.graph) return;
      this.last = m.pos;
      this.onFrame({ graph: this.graph, pos: m.pos, moving: m.moving });
    };
  }

  /** Nuovo schema valutato: riparte dalle posizioni precedenti dove possibile. */
  update(ev: PieceEval) {
    const g = buildSimGraph(ev);
    const init = initialPositions(g, ev);
    calibrateRest(g, init);
    const old = this.graph && this.last ? positionsByKey(this.graph, this.last) : null;
    const pos = warmStart(g, init, old);
    this.graph = g;
    this.last = pos;
    this.job++;
    this.onFrame({ graph: g, pos, moving: true });
    const msg: ToWorker = { type: 'load', graph: g, pos: new Float32Array(pos), job: this.job };
    this.worker.postMessage(msg);
  }

  /** Riparte da zero (senza memoria della forma precedente). */
  reset(ev: PieceEval) {
    this.graph = null;
    this.last = null;
    this.update(ev);
  }

  dispose() {
    this.worker.postMessage({ type: 'stop' } satisfies ToWorker);
    this.worker.terminate();
  }
}
