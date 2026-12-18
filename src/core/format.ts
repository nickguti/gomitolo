import type { Base, Instr, Lang, StartSpec, WorkInstr } from './types';

interface Vocab {
  st: Record<Base | 'ch', string>;
  inc: string;
  dec: string;
  ring: string;
  around: string;
  partAround: (p: number) => string;
  partIn: (p: number) => string;
  chA: string;
  chAnum: string;
  chB: string;
  next1: string;
  tog: (st: string, k: number) => string;
  chain: (n: number) => string;
  skip: (n: number) => string;
  join: string;
  turn: string;
  fo: string;
  blo: string;
  flo: string;
  hook: (n: number) => string;
  label: string;
}

const ord = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
};

export const VOCAB: Record<Lang, Vocab> = {
  en: {
    st: { sc: 'sc', hdc: 'hdc', dc: 'dc', slst: 'slst', ch: 'ch' },
    inc: 'inc', dec: 'dec',
    ring: 'in ring', around: 'around',
    partAround: (p) => `around part ${p}`, partIn: (p) => `in part ${p}`,
    chA: 'in each ch', chAnum: 'in ch', chB: 'in the other side of the ch',
    next1: 'in next st',
    tog: (st, k) => `${st}${k}tog`,
    chain: (n) => `ch ${n}`, skip: (n) => `sk ${n}`,
    join: 'slst to join', turn: 'turn', fo: 'fasten off',
    blo: 'in BLO', flo: 'in FLO',
    hook: (n) => `in ${ord(n)} ch from hook`,
    label: 'R',
  },
  it: {
    st: { sc: 'mb', hdc: 'mma', dc: 'ma', slst: 'mbss', ch: 'cat' },
    inc: 'aum', dec: 'dim',
    ring: "nell'anello", around: 'in ogni punto',
    partAround: (p) => `attorno alla parte ${p}`, partIn: (p) => `sulla parte ${p}`,
    chA: 'in ogni cat', chAnum: 'nelle cat', chB: "sull'altro lato delle cat",
    next1: 'nello stesso punto',
    tog: (st, k) => `${k} ${st} insieme`,
    chain: (n) => `${n} cat`, skip: (n) => `salta ${n}`,
    join: 'mbss per chiudere', turn: 'gira', fo: 'taglia il filo',
    blo: 'in asola post.', flo: 'in asola ant.',
    hook: (n) => `nella ${n}a cat dall'uncinetto`,
    label: 'G',
  },
  es: {
    st: { sc: 'pb', hdc: 'pma', dc: 'pa', slst: 'pd', ch: 'cad' },
    inc: 'aum', dec: 'dism',
    ring: 'en el anillo', around: 'en cada punto',
    partAround: (p) => `alrededor de la parte ${p}`, partIn: (p) => `en la parte ${p}`,
    chA: 'en cada cad', chAnum: 'en las cad', chB: 'en el otro lado de la cad',
    next1: 'en el mismo punto',
    tog: (st, k) => `${k} ${st} juntos`,
    chain: (n) => `${n} cad`, skip: (n) => `saltar ${n}`,
    join: 'pd para cerrar', turn: 'girar', fo: 'rematar',
    blo: 'en lazada trasera', flo: 'en lazada delantera',
    hook: (n) => `en la ${n}a cad desde el ganchillo`,
    label: 'V',
  },
};

function fmtWork(w: WorkInstr, L: Vocab): string {
  const base = L.st[w.st];
  const rest = w.n === 'rest';
  const n = rest ? 1 : (w.n as number);
  let core: string;
  let wrap = false; // il conteggio va espresso come "(...) xN"
  let suffixCount = false; // il conteggio va espresso come " xN"
  if (w.src?.kind === 'ring') {
    core = `${n > 1 ? n + ' ' : ''}${base} ${L.ring}`;
  } else if (w.take === 1 && w.make === 1) {
    core = !rest && n > 1 ? `${n} ${base}` : base;
  } else if (w.take === 1 && w.make === 2 && w.st === 'sc') {
    core = L.inc; suffixCount = true;
  } else if (w.take === 2 && w.make === 1 && w.st === 'sc') {
    core = L.dec; suffixCount = true;
  } else if (w.take === 1) {
    core = `${w.make} ${base} ${rest ? '' : L.next1}`.trim(); wrap = true;
  } else {
    core = L.tog(base, w.take); suffixCount = true;
  }
  if (w.fromHook !== undefined) core += ' ' + L.hook(w.fromHook);
  if (w.src && w.src.kind === 'part') core += ' ' + (rest ? L.partAround(w.src.part) : L.partIn(w.src.part));
  else if (w.src && w.src.kind === 'chain') core += ' ' + (w.src.side === 'a' ? (rest ? L.chA : L.chAnum) : L.chB);
  else if (rest) core += ' ' + L.around;
  if (w.loop) core += ' ' + (w.loop === 'blo' ? L.blo : L.flo);
  if (!rest && n > 1) {
    if (suffixCount) core += ` x${n}`;
    else if (wrap) core = `(${core}) x${n}`;
  }
  return core;
}

export function formatInstrs(ir: Instr[], lang: Lang): string {
  const L = VOCAB[lang];
  return ir
    .map((x): string => {
      switch (x.t) {
        case 'work': return fmtWork(x, L);
        case 'ch': return L.chain(x.n);
        case 'skip': return L.skip(x.n);
        case 'mark': return L[x.what];
        case 'rep': {
          const body = formatInstrs(x.body, lang);
          return x.times === 'rest' ? `(${body}) ${L.around}` : `(${body}) x${x.times}`;
        }
      }
    })
    .join(', ');
}

export function formatLabel(from: number, to: number, lang: Lang): string {
  const p = VOCAB[lang].label;
  return from === to ? `${p}${from}` : `${p}${from}-${to}`;
}

export function formatStart(start: StartSpec, lang: Lang): string {
  const t = {
    it: {
      ring: 'anello magico',
      chain: (n: number, j: boolean) => `catenella di ${n}${j ? ', chiusa in tondo' : ', in righe'}`,
      oval: (n: number) => `ovale su catenella di ${n}`,
    },
    es: {
      ring: 'anillo mágico',
      chain: (n: number, j: boolean) => `cadeneta de ${n}${j ? ', cerrada en redondo' : ', en filas'}`,
      oval: (n: number) => `óvalo sobre cadeneta de ${n}`,
    },
    en: {
      ring: 'magic ring',
      chain: (n: number, j: boolean) => `chain of ${n}${j ? ', joined in the round' : ', in rows'}`,
      oval: (n: number) => `oval on a chain of ${n}`,
    },
  }[lang];
  if (start.type === 'ring') return t.ring;
  if (start.type === 'chain') return t.chain(start.count, start.joined);
  return t.oval(start.count);
}

export function partWord(lang: Lang): string {
  return { it: 'Parte', es: 'Parte', en: 'Part' }[lang];
}
