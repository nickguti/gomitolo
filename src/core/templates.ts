// Modelli di partenza: sfera, cilindro, cerchio piatto in taglia S, M, L.

import { newId } from './ids';
import type { Instr, Line, RoundLine } from './types';

export type TemplateKind = 'sphere' | 'cylinder' | 'disc';
export type TemplateSize = 'S' | 'M' | 'L';

const sc = (n: number | 'rest'): Instr => ({ t: 'work', st: 'sc', take: 1, make: 1, n });
const inc = (n: number): Instr => ({ t: 'work', st: 'sc', take: 1, make: 2, n });
const dec = (n: number): Instr => ({ t: 'work', st: 'sc', take: 2, make: 1, n });

const round = (ir: Instr[], span = 1): RoundLine => ({ id: newId(), type: 'round', span, ir, raw: '' });

/** Giro di aumenti dal giro con 6(k-1) punti a 6k punti. */
function incRound(k: number): RoundLine {
  if (k === 1) return round([{ t: 'work', st: 'sc', take: 0, make: 1, n: 6, src: { kind: 'ring' } }]);
  if (k === 2) return round([inc(6)]);
  return round([{ t: 'rep', times: 6, body: [sc(k - 2), inc(1)] }]);
}
/** Giro di diminuzioni da 6k a 6(k-1) punti. */
function decRound(k: number): RoundLine {
  if (k === 2) return round([dec(6)]);
  return round([{ t: 'rep', times: 6, body: [sc(k - 2), dec(1)] }]);
}

const SIZES: Record<TemplateKind, Record<TemplateSize, { k: number; plain: number }>> = {
  sphere: { S: { k: 3, plain: 1 }, M: { k: 4, plain: 2 }, L: { k: 6, plain: 4 } },
  cylinder: { S: { k: 3, plain: 6 }, M: { k: 4, plain: 10 }, L: { k: 6, plain: 14 } },
  disc: { S: { k: 4, plain: 0 }, M: { k: 6, plain: 0 }, L: { k: 8, plain: 0 } },
};

/** Righe del modello: un'intestazione di parte con anello magico e i giri. */
export function templateLines(kind: TemplateKind, size: TemplateSize): Line[] {
  const { k, plain } = SIZES[kind][size];
  const lines: Line[] = [{ id: newId(), type: 'part', start: { type: 'ring' } }];
  for (let i = 1; i <= k; i++) lines.push(incRound(i));
  if (kind === 'cylinder') {
    lines.push({ ...round([sc('rest')]), ir: [{ t: 'work', st: 'sc', take: 1, make: 1, n: 'rest', loop: 'blo' }] });
    lines.push(round([sc(6 * k)], plain - 1));
  } else if (plain > 0) {
    lines.push(round([sc(6 * k)], plain));
  }
  if (kind === 'sphere') for (let i = k; i >= 2; i--) lines.push(decRound(i));
  return lines;
}
