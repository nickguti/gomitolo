// Web Worker: rilassa la forma e manda le posizioni al thread principale mentre si assesta.

import type { SimGraph } from './graph';
import { Relaxer } from './relax';

export type ToWorker =
  | { type: 'load'; graph: SimGraph; pos: Float32Array; job: number }
  | { type: 'stop' };

export type FromWorker = { type: 'pos'; pos: Float32Array; job: number; moving: boolean; iterations: number };

const ITERS_PER_FRAME = 12;
const MAX_ITERS = 4000;
const CALM = 2e-4;

let relaxer: Relaxer | null = null;
let job = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let calm = 0;

function tick() {
  timer = null;
  if (!relaxer) return;
  const t0 = performance.now();
  let move = 0;
  // fino a ~12 ms di lavoro per fotogramma
  do {
    move = relaxer.step(ITERS_PER_FRAME);
  } while (performance.now() - t0 < 12 && relaxer.iterations < MAX_ITERS);
  calm = move < CALM ? calm + 1 : 0;
  const moving = calm < 3 && relaxer.iterations < MAX_ITERS;
  const out = new Float32Array(relaxer.pos);
  const msg: FromWorker = { type: 'pos', pos: out, job, moving, iterations: relaxer.iterations };
  (self as unknown as Worker).postMessage(msg, [out.buffer]);
  if (moving) timer = setTimeout(tick, 0);
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (timer) { clearTimeout(timer); timer = null; }
  if (m.type === 'stop') { relaxer = null; return; }
  relaxer = new Relaxer(m.graph, m.pos);
  job = m.job;
  calm = 0;
  tick();
};
