import { extractLabel, extractStated, isStatedInner, normalizeText, tokenize, type Label, type Tok } from './normalize';
import type { Base, Instr, Src, WorkInstr } from './types';

export interface ParsedRound {
  label: Label | null;
  ir: Instr[] | null;
  stated: number | null;
  comment: string | null;
  errors: string[]; // frammenti non capiti
  /** Testo originale senza l'etichetta (per le righe non interpretate). */
  bodyRaw: string;
}

const BASES = new Set(['sc', 'hdc', 'dc', 'slst']);
const STITCHES = new Set(['sc', 'hdc', 'dc', 'slst', 'ch', 'inc', 'dec']);
const MULTIPLIER_AFTER = /^\s*(?:x|\*|×)\s*\d|^\s*\d+\s*(?:x\b|times|volte|veces)|^\s*(?:per|por)\s+\d+\s+(?:volte|veces)|^\s*(?:,\s*)?(?:rep|repeat|ripet|repetir)/i;
const MULTIPLIER_ONLY = /^\s*(?:(?:x|×|\*)\s*\d+|\d+\s*(?:x|times|volte|veces)|(?:per|por|repeat|rep|ripeti|ripetere|repetir)\s*\d+\s*(?:times|volte|veces)?)\s*$/i;

/** Il testo tra parentesi è un commento libero (non punti, non conteggio, non moltiplicatore)? */
function isComment(inner: string, after: string): boolean {
  if (!/[a-zA-ZÀ-ɏ]/.test(inner)) return false;
  if (MULTIPLIER_AFTER.test(after) || MULTIPLIER_ONLY.test(inner) || isStatedInner(inner)) return false;
  const toks = tokenize(inner);
  if (toks.length === 0) return true; // tutto ignorabile, es. "(do not join)"
  const p = new Parser(toks);
  const ir = p.parseSeq(null);
  if (p.errors.length) return true;
  const hasContent = toks.some((t) => t.k === 'word' && (STITCHES.has(t.v) || t.v.startsWith('#'))) || ir.length > 0;
  return !hasContent;
}

/** Estrae dal testo grezzo i commenti tra parentesi. */
function extractComments(raw: string): { text: string; comments: string[] } {
  const comments: string[] = [];
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '(' || c === '[' || c === '{') {
      const close = c === '(' ? ')' : c === '[' ? ']' : '}';
      let depth = 0;
      let j = i;
      for (; j < raw.length; j++) {
        if (raw[j] === c) depth++;
        else if (raw[j] === close && --depth === 0) break;
      }
      if (j < raw.length) {
        const inner = raw.slice(i + 1, j);
        if (isComment(inner, raw.slice(j + 1))) {
          comments.push(inner.trim());
          i = j + 1;
          continue;
        }
      }
    }
    out += c;
    i++;
  }
  return { text: out, comments };
}

/** Toglie dal testo originale il prefisso che, normalizzato, corrisponde a `normPrefix`. */
function stripPrefixRaw(raw: string, normPrefix: string): string {
  const target = normPrefix.trim();
  if (!target) return raw.trim();
  let best = -1;
  for (let k = 1; k <= raw.length; k++) {
    const n = normalizeText(raw.slice(0, k));
    if (n === target) best = k;
    else if (n.length > target.length + 2) break;
  }
  if (best < 0) return raw.trim();
  return raw.slice(best).replace(/^\s*(?:[:.)\-–—,])?\s*/, '').trim();
}

export function parseRound(raw: string): ParsedRound {
  const { text: noComments, comments } = extractComments(raw);
  const norm0 = normalizeText(noComments);
  const lab = extractLabel(norm0);
  const { stated: endStated, rest: body } = extractStated(lab.rest);
  const toks = tokenize(body);
  const p = new Parser(toks);
  const ir = p.parseSeq(null);
  const errors = p.errors;
  const rawNorm = normalizeText(raw);
  const labRaw = extractLabel(rawNorm);
  return {
    label: lab.label,
    ir: errors.length ? null : ir,
    stated: lab.stated ?? endStated,
    comment: comments.length ? comments.join('; ') : null,
    errors,
    bodyRaw: labRaw.label ? stripPrefixRaw(raw, rawNorm.slice(0, labRaw.consumed)) : raw.trim(),
  };
}

const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

class Parser {
  i = 0;
  errors: string[] = [];
  toks: Tok[];
  lastWork: WorkInstr | null = null;
  constructor(toks: Tok[]) { this.toks = toks; }

  peek(o = 0): Tok | undefined { return this.toks[this.i + o]; }
  isSym(t: Tok | undefined, v: string): boolean { return !!t && t.k === 'sym' && t.v === v; }
  isWord(t: Tok | undefined, v?: string): boolean { return !!t && t.k === 'word' && (v === undefined || t.v === v); }
  isStitchWord(t: Tok | undefined): boolean { return !!t && t.k === 'word' && STITCHES.has(t.v); }

  /** Legge un moltiplicatore: "x 6", "* 6", "#around", "#reparound", "#repfrom N". Salta virgole prima. */
  readMultiplier(allowComma = false): number | 'rest' | null {
    const save = this.i;
    if (allowComma) while (this.isSym(this.peek(), ',') || this.isSym(this.peek(), ';')) this.i++;
    const t = this.peek();
    if (this.isWord(t, 'x') || (this.isSym(t, '*') && this.peek(1)?.k === 'num')) {
      const n = this.peek(1);
      if (n?.k === 'num') { this.i += 2; return n.v; }
      if (this.isWord(n, '#around')) { this.i += 2; return 'rest'; }
    }
    if (this.isWord(t, '#around') || this.isWord(t, '#reparound')) { this.i++; return 'rest'; }
    if (this.isWord(t, '#repfrom')) {
      const n = this.peek(1);
      if (n?.k === 'num') { this.i += 2; return n.v; }
      if (this.isWord(n, '#around')) { this.i += 2; return 'rest'; }
      this.i++;
      return null;
    }
    // "(x6)" / "(6 times)" scritto tra parentesi
    if (t && t.k === 'sym' && OPEN[t.v]) {
      const close = OPEN[t.v];
      const a = this.peek(1), b = this.peek(2), c = this.peek(3);
      if (this.isWord(a, 'x') && b?.k === 'num' && this.isSym(c, close)) { this.i += 4; return b.v; }
      if ((this.isWord(a, '#reparound') || this.isWord(a, '#around')) && this.isSym(b, close)) { this.i += 3; return 'rest'; }
    }
    this.i = save;
    return null;
  }

  parseSeq(stop: string | null): Instr[] {
    const out: Instr[] = [];
    let pendingRing = false;
    let pendingLoop: 'blo' | 'flo' | undefined;
    let groupStart = 0; // dove inizia la sequenza a cui si applica un "ripeti" isolato
    while (this.i < this.toks.length) {
      const t = this.peek()!;
      if (stop && this.isSym(t, stop)) break;
      if (stop === '*' && (this.isWord(t, '#repfrom') || this.isWord(t, '#reparound'))) break;
      if (t.k === 'sym' && (t.v === ',' || t.v === ';' || t.v === ':' || t.v === '=')) { this.i++; continue; }
      // moltiplicatore isolato dopo una sequenza: "sc, inc, rep 6 times" / "sc, inc (x6)" / "rep around"
      if (out.length > groupStart && (this.isWord(t, 'x') || this.isWord(t, '#reparound') || (t.k === 'sym' && OPEN[t.v]))) {
        const times = this.readMultiplier();
        if (times !== null) {
          const body = out.splice(groupStart);
          out.push(...this.makeRepeat(body, times));
          groupStart = out.length;
          continue;
        }
      }
      if (t.k === 'sym' && OPEN[t.v]) {
        out.push(...this.parseGroup(OPEN[t.v]));
        continue;
      }
      if (this.isSym(t, '*')) {
        if (stop === '*') break;
        this.i++;
        const start = out.length;
        const body = this.parseSeq('*');
        let times: number | 'rest' | null = null;
        if (this.isSym(this.peek(), '*')) { this.i++; times = this.readMultiplier(true); }
        else times = this.readMultiplier(true);
        out.splice(start, 0, ...this.makeRepeat(body, times ?? 1));
        groupStart = out.length;
        continue;
      }
      // moltiplicatore prefisso: "6 x (sc, inc)"
      if (t.k === 'num' && this.isWord(this.peek(1), 'x') && this.peek(2)?.k === 'sym' && OPEN[(this.peek(2) as { v: string }).v]) {
        this.i += 2;
        const close = OPEN[(this.peek() as { v: string }).v];
        this.i++;
        const body = this.parseSeq(close);
        if (this.isSym(this.peek(), close)) this.i++;
        out.push(...this.makeRepeat(body, t.v));
        continue;
      }
      if (this.isWord(t, '#ring')) { pendingRing = true; this.i++; continue; }
      if (this.isWord(t, '#blo') || this.isWord(t, '#flo')) {
        const last = out[out.length - 1];
        const nx = this.peek(1);
        const nextIsStitchish = !!nx && (nx.k === 'num' || this.isStitchWord(nx));
        if (!nextIsStitchish && last && last.t === 'work' && !last.loop) last.loop = t.v === '#blo' ? 'blo' : 'flo';
        else pendingLoop = t.v === '#blo' ? 'blo' : 'flo';
        this.i++;
        continue;
      }
      if (this.isWord(t, '#join') || this.isWord(t, '#turn') || this.isWord(t, '#fo')) {
        out.push({ t: 'mark', what: t.v === '#join' ? 'join' : t.v === '#turn' ? 'turn' : 'fo' });
        this.i++;
        continue;
      }
      const start = this.i;
      const instr = this.parseWork();
      if (!instr) {
        const bad: string[] = [];
        while (this.i < this.toks.length) {
          const u = this.peek()!;
          if (u.k === 'sym' && [',', ';', ')', ']', '}'].includes(u.v)) break;
          bad.push(u.k === 'num' ? String(u.v) : u.v);
          this.i++;
        }
        if (this.i === start) { bad.push((this.peek() as { v: string }).v); this.i++; }
        this.errors.push(bad.join(' '));
        continue;
      }
      if (instr.t === 'work') {
        if (pendingRing) { instr.src = { kind: 'ring' }; instr.take = 0; pendingRing = false; }
        if (pendingLoop && !instr.loop) { instr.loop = pendingLoop; pendingLoop = undefined; }
        this.lastWork = instr;
      }
      out.push(instr);
    }
    return out;
  }

  makeRepeat(body: Instr[], times: number | 'rest'): Instr[] {
    if (times === 1) return body;
    return [{ t: 'rep', body, times }];
  }

  parseGroup(close: string): Instr[] {
    this.i++;
    const body = this.parseSeq(close);
    if (this.isSym(this.peek(), close)) this.i++;
    else this.errors.push(close);
    const times = this.readMultiplier(true);
    if (body.length === 0) return [];
    return this.makeRepeat(body, times ?? 1);
  }

  /** Un singolo lavoro: "18 sc", "inc x6", "3 sc in next st", "sc around part 1", "ch 4", "sk 2". */
  parseWork(): Instr | null {
    let pre: number | null = null;
    let post: number | null = null;
    let mult: number | null = null;
    let st: string | null = null;
    let base: Base | null = null;
    let rest = false;
    let src: Src | undefined;
    let next1 = false;
    let nextN: number | null = null;
    let tog = false;
    let ring = false;
    let hook: number | undefined;
    let loop: 'blo' | 'flo' | undefined;
    let skip = false;
    let skipUnit = false;
    let modifiers = 0; // quante indicazioni "dove" senza punto (per ereditarlo dal lavoro precedente)
    const begin = this.i;

    while (this.i < this.toks.length) {
      const t = this.peek()!;
      if (t.k === 'num') {
        if (st === null && !skip && pre === null) { pre = t.v; this.i++; continue; }
        if (skip && pre === null && post === null) { post = t.v; this.i++; continue; }
        if (st !== null && post === null && mult === null && pre === null) {
          // "sc 18", "ch 4", "sc 3 tog" — ma non se il numero inizia il lavoro successivo
          const n1 = this.peek(1);
          if (n1 && this.isStitchWord(n1)) break;
          post = t.v; this.i++; continue;
        }
        if (st !== null && post === null && mult === null && this.isWord(this.peek(1), '#tog')) { post = t.v; this.i++; continue; }
        break;
      }
      if (t.k === 'sym') {
        if (t.v === '*' && this.peek(1)?.k === 'num' && (st || skip) && mult === null) { mult = (this.peek(1) as { v: number }).v; this.i += 2; continue; }
        break;
      }
      const w = t.v;
      if (w === 'x') {
        const n = this.peek(1);
        if ((st || skip) && n?.k === 'num' && mult === null) { mult = n.v; this.i += 2; continue; }
        if ((st || skip) && this.isWord(n, '#around')) { rest = true; this.i += 2; continue; }
        break;
      }
      if (w === 'skip') { if (st || skip) break; skip = true; this.i++; continue; }
      if (STITCHES.has(w)) {
        if (skip) {
          // "sk 2 sc": il punto indica solo cosa si salta
          if (!skipUnit && (BASES.has(w) || w === 'ch')) { skipUnit = true; this.i++; continue; }
          break;
        }
        if (st === null) { st = w; this.i++; continue; }
        if (BASES.has(st) && (w === 'inc' || w === 'dec') && base === null && post === null) {
          base = st as Base; st = w; this.i++; continue;
        }
        if ((st === 'inc' || st === 'dec') && BASES.has(w) && base === null && post === null) {
          base = w as Base; this.i++; continue;
        }
        break;
      }
      if (w === '#around') {
        if (!st && !skip && pre === null && !this.lastWork) break;
        rest = true; modifiers++; this.i++; continue;
      }
      if (w === '#ring') { ring = true; this.i++; continue; }
      if (w === '#chA' || w === '#chB') { src = { kind: 'chain', side: w === '#chA' ? 'a' : 'b' }; modifiers++; this.i++; continue; }
      if (w === '#part') {
        const n = this.peek(1);
        if (n?.k === 'num') { src = { kind: 'part', part: n.v }; modifiers++; this.i += 2; continue; }
        break;
      }
      if (w === '#next1') { next1 = true; modifiers++; this.i++; continue; }
      if (w === '#nextN') {
        const n = this.peek(1);
        if (n?.k === 'num') { nextN = n.v; modifiers++; this.i += 2; continue; }
        break;
      }
      if (w === '#tog') { tog = true; this.i++; continue; }
      if (w === '#hook') {
        const n = this.peek(1);
        if (n?.k === 'num') { hook = n.v; modifiers++; this.i += 2; continue; }
        break;
      }
      if (w === '#blo' || w === '#flo') {
        if (loop) break;
        const nx = this.peek(1);
        if (st && nx && (nx.k === 'num' || this.isStitchWord(nx))) break;
        loop = w === '#blo' ? 'blo' : 'flo'; this.i++; continue;
      }
      break;
    }

    if (this.i === begin) return null;
    if (skip) {
      return { t: 'skip', n: (pre ?? post ?? nextN ?? 1) * (mult ?? 1) };
    }
    if (!st) {
      // "... and in each ch across": eredita il punto dal lavoro precedente
      if (this.lastWork && modifiers > 0 && pre === null) st = this.lastWork.st;
      else { this.i = begin; return null; }
    }

    if (st === 'ch') {
      if (src || ring || rest || next1 || tog) { this.i = begin; return null; }
      return { t: 'ch', n: (pre ?? post ?? nextN ?? 1) * (mult ?? 1) };
    }

    const w: WorkInstr = { t: 'work', st: 'sc', take: 1, make: 1, n: 1 };
    if (loop) w.loop = loop;
    if (hook !== undefined) w.fromHook = hook;
    if (src) w.src = src;
    if (st === 'inc' || st === 'dec') {
      w.st = base ?? 'sc';
      if (st === 'inc') { w.take = 1; w.make = 2; } else { w.take = 2; w.make = 1; }
      const count = nextN ?? pre ?? post ?? 1;
      w.n = rest ? 'rest' : count * (mult ?? 1);
    } else {
      w.st = st as Base;
      if (tog) {
        // "sc3tog" = 3 insieme; "6 sc2tog" = 6 diminuzioni da 2
        if (post !== null) { w.take = post; w.n = rest ? 'rest' : (pre ?? 1) * (mult ?? 1); }
        else { w.take = pre ?? 2; w.n = rest ? 'rest' : mult ?? 1; }
        w.make = 1;
      } else if (ring) {
        w.src = { kind: 'ring' };
        w.take = 0;
        w.n = (pre ?? post ?? 1) * (mult ?? 1);
      } else if (nextN !== null) {
        // "sc in next 3 st" / "1 mb nei prossimi 6" / "2 sc in next 3 st" (= 3 aumenti)
        w.make = pre !== null && pre > 1 ? pre : 1;
        w.n = nextN * (mult ?? 1);
      } else if (next1 && (pre ?? 0) > 1) {
        // "3 sc in next st": 3 punti nello stesso punto
        w.make = pre!;
        w.n = mult ?? 1;
      } else if (rest && (pre ?? 0) > 1) {
        // "2 sc in each st around"
        w.make = pre!;
        w.n = 'rest';
      } else {
        w.n = rest || (pre === null && post === null && mult === null && src && src.kind !== 'prev' && !next1)
          ? 'rest'
          : (pre ?? post ?? 1) * (mult ?? 1);
      }
    }
    return w;
  }
}

export { normalizeText };
