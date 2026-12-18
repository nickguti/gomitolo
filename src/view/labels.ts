// Etichetta di un punto toccato nel 3D: "Giro 10 · punto 3 · maglia bassa".

import type { Lang, PieceEval, Stitch } from '../core/types';

const KIND: Record<Lang, Record<Stitch['kind'], string>> = {
  it: { sc: 'maglia bassa', hdc: 'mezza maglia alta', dc: 'maglia alta', slst: 'maglia bassissima', ch: 'catenella' },
  es: { sc: 'punto bajo', hdc: 'punto medio alto', dc: 'punto alto', slst: 'punto deslizado', ch: 'cadeneta' },
  en: { sc: 'single crochet', hdc: 'half double crochet', dc: 'double crochet', slst: 'slip stitch', ch: 'chain' },
};
const WORDS: Record<Lang, { round: string; row: string; st: string; base: string; bridge: string; ring: string }> = {
  it: { round: 'Giro', row: 'Riga', st: 'punto', base: 'Catenella di base', bridge: 'catenella di unione', ring: "nell'anello" },
  es: { round: 'Vuelta', row: 'Fila', st: 'punto', base: 'Cadeneta base', bridge: 'cadeneta de unión', ring: 'en el anillo' },
  en: { round: 'Round', row: 'Row', st: 'stitch', base: 'Foundation chain', bridge: 'joining chain', ring: 'in ring' },
};

export function stitchLabel(ev: PieceEval, stitchId: number, lang: Lang): string {
  const s = ev.stitches[stitchId];
  const w = WORDS[lang];
  if (!s) return '';
  if (s.foundation) return `${w.base} · ${w.st} ${s.index + 1}`;
  const r = ev.rounds.find((x) => x.stitchIds.includes(stitchId));
  const head = `${r?.rows ? w.row : w.round} ${s.round}`;
  if (s.bridge) return `${head} · ${w.bridge}`;
  return `${head} · ${w.st} ${s.index + 1} · ${KIND[lang][s.kind]}`;
}
