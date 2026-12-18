// Suggerimenti per il giro da scrivere: i giri più comuni negli amigurumi, calcolati dal numero di
// punti del giro precedente. Un tocco scrive il giro intero.

import { formatInstrs } from '../core/format';
import type { Instr, Lang, StartSpec, WorkInstr } from '../core/types';

export interface Suggestion { text: string; count: number }

const sc = (n: number | 'rest'): WorkInstr => ({ t: 'work', st: 'sc', take: 1, make: 1, n });
const inc = (n: number | 'rest'): WorkInstr => ({ t: 'work', st: 'sc', take: 1, make: 2, n });
const dec = (n: number | 'rest'): WorkInstr => ({ t: 'work', st: 'sc', take: 2, make: 1, n });
const ring = (n: number): Instr => ({ t: 'work', st: 'sc', take: 0, make: 1, n, src: { kind: 'ring' } });
const rep = (body: Instr[], times: number): Instr => ({ t: 'rep', body, times });

/**
 * @param prev punti del giro precedente (null = primo giro della parte)
 * @param start come inizia la parte (per il primo giro)
 */
export function suggestRounds(prev: number | null, start: StartSpec, lang: Lang): Suggestion[] {
  const out: { ir: Instr[]; count: number }[] = [];
  if (prev === null) {
    if (start.type === 'ring') for (const n of [6, 8, 5]) out.push({ ir: [ring(n)], count: n });
    else if (start.type === 'chain' && !start.joined) out.push({ ir: [{ ...sc('rest'), fromHook: 2 }], count: start.count - 1 });
    else if (start.type === 'chain') out.push({ ir: [sc('rest')], count: start.count });
    else {
      const n = start.count - 2;
      // ovale classico: mb nella 2a cat, n-1 mb, 3 mb nell'ultima, n-1 mb, 2 mb nell'ultima
      out.push({
        ir: [{ ...sc(1), fromHook: 2 }, sc(Math.max(0, n - 1)), { t: 'work', st: 'sc', take: 1, make: 3, n: 1 } as WorkInstr, sc(Math.max(0, n - 1)), inc(1)].filter((x) => x.n !== 0),
        count: 2 * n + 4,
      });
    }
  } else if (prev > 0) {
    const k = prev / 6;
    // aumenti distribuiti: 6 per giro (il cerchio cresce piatto)
    if (Number.isInteger(k) && k >= 1) out.push({ ir: k === 1 ? [inc(6)] : [rep([sc(k - 1), inc(1)], 6)], count: prev + 6 });
    // tutto dritto (stesso numero di punti)
    out.push({ ir: [sc('rest')], count: prev });
    // diminuzioni distribuite: 6 per giro
    if (Number.isInteger(k) && k >= 2) out.push({ ir: k === 2 ? [dec(6)] : [rep([sc(k - 2), dec(1)], 6)], count: prev - 6 });
    // raddoppio / dimezzamento per giri piccoli
    if (prev <= 12 && !(Number.isInteger(k) && k === 1)) out.push({ ir: [inc('rest')], count: prev * 2 });
    if (prev % 2 === 0 && prev <= 12 && !(Number.isInteger(k) && k === 2)) out.push({ ir: [dec('rest')], count: prev / 2 });
  }
  return out.map((s) => ({ text: formatInstrs(s.ir, lang), count: s.count }));
}
