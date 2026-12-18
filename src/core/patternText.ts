// Interpreta uno schema incollato come testo (più righe) e lo riscrive.

import { applyRingContext, dropMatchingStated, roundLineText, simplify } from './canonical';
import { evaluatePiece } from './evaluate';
import { formatStart, partWord, VOCAB } from './format';
import { normalizeText, tokenize } from './normalize';
import { parseRound, type ParsedRound } from './parseRound';
import { newId } from './ids';
import type { Instr, Lang, Line, PartLine, Piece, RoundLine, StartSpec } from './types';

const PART_RAW_RE = /^\s*(part|parte|pieza|piece|pezzo|leg|gamba|pierna|pata|arm|braccio|brazo)\s*(\d+)\b\s*(.*)$/i;
const ACTION_WORDS = /\b(?:stuff|sew|attach|embroider|insert|imbottisci|imbottire|cuci|cucire|attacca|ricama|inserisci|rellena|rellenar|cose|coser|borda|bordar|inserta)\b/;

/** Riconosce la descrizione di un inizio: "anello magico", "ch 15", "ovale su catenella di 6", "catenella di 20 chiusa in tondo". */
export function parseStart(text: string): StartSpec | null {
  const s = normalizeText(text);
  if (!s) return null;
  if (/\b(?:magic ring|magic circle|mr|anello magico|anello|am|anillo magico|anillo|circulo magico)\b/.test(s)) return { type: 'ring' };
  const num = /(\d+)/.exec(s);
  const n = num ? Number(num[1]) : null;
  if (/\b(?:oval|ovale|ovalo|ovalado)\b/.test(s)) return n ? { type: 'oval', count: n } : null;
  if (/\b(?:ch|chain|chains|cat|catenella|catenelle|cad|cadeneta|cadenetas|cadena)\b/.test(s) && n) {
    const joined = /\b(?:join|joined|in the round|in tondo|chiusa|chiudi|ad anello|en redondo|cerrada|cerrar|unir|slst|sl st|mbss|pd)\b/.test(s);
    return { type: 'chain', count: n, joined };
  }
  return null;
}

/** Una riga che sembra il titolo di una sezione ("Head", "Ears (make 2)", "Corpo"). */
function isHeaderLike(text: string): boolean {
  const t = text.trim().replace(/:$/, '');
  if (!t || t.length > 40 || /[.!?]$/.test(t)) return false;
  const core = t.replace(/\((?:[^)]*\d[^)]*)\)/g, '').replace(/\bx\s*\d+\b/gi, '').trim();
  if (!core || /\d/.test(core) || core.split(/\s+/).length > 4) return false;
  if (!/^[\p{L}]/u.test(core)) return false;
  const norm = normalizeText(core);
  if (ACTION_WORDS.test(norm)) return false;
  return !tokenize(core).some((tk) => tk.k === 'word' && (/^(?:sc|hdc|dc|slst|ch|inc|dec|skip)$/.test(tk.v) || tk.v.startsWith('#')));
}

const hasWork = (p: ParsedRound) => !!p.ir && p.ir.some((x) => x.t === 'work' || x.t === 'rep' || x.t === 'skip');

/** Testo multi-riga → righe del pezzo. */
export function parsePatternText(text: string): Line[] {
  const out: Line[] = [];
  let roundsInPart = 0;
  let current: PartLine | null = null;

  const openPart = (name: string | undefined, start: StartSpec) => {
    const part: PartLine = { id: newId(), type: 'part', start };
    if (name) part.name = name;
    out.push(part);
    current = part;
    roundsInPart = 0;
  };
  /** Se la riga precedente era un titolo, la usa come nome della nuova parte. */
  const takeHeaderName = (): string | undefined => {
    const last = out[out.length - 1];
    if (last && last.type === 'note' && !last.mark && isHeaderLike(last.text)) {
      out.pop();
      return last.text.trim().replace(/:$/, '').trim();
    }
    return undefined;
  };
  const setStart = (start: StartSpec) => {
    if (current && roundsInPart === 0) current.start = start;
    else openPart(takeHeaderName(), start);
  };

  const pushRound = (raw: string, p: ParsedRound) => {
    let ir: Instr[] | null = p.ir ? simplify(p.ir) : null;
    // catenella iniziale scritta nel primo giro: "Row 1: ch 11, sc in 2nd ch from hook, ..."
    if (ir && roundsInPart === 0 && ir[0]?.t === 'ch') {
      const ch = ir[0];
      const works = ir.slice(1).filter((x) => x.t === 'work');
      const intoFoundation = works.some((w) => w.t === 'work' && (w.fromHook !== undefined || w.src?.kind === 'chain'));
      const usesB = works.some((w) => w.t === 'work' && w.src?.kind === 'chain' && w.src.side === 'b');
      if (intoFoundation) {
        const first = works[0];
        if (ch.n <= 3 && works.length === 1 && first.t === 'work' && first.fromHook === ch.n && typeof first.n === 'number' && first.n > 1) {
          // "ch 2, 6 sc in 2nd ch from hook": un'alternativa all'anello magico
          const { fromHook: _h, ...w } = first;
          void _h;
          ir = [{ ...w, src: { kind: 'ring' }, take: 0 }];
          setStart({ type: 'ring' });
        } else {
          setStart(usesB ? { type: 'oval', count: ch.n } : { type: 'chain', count: ch.n, joined: false });
          ir = ir.slice(1);
        }
      }
    }
    if (ir && roundsInPart === 0 && ((current as PartLine | null)?.start.type ?? 'ring') === 'ring') ir = applyRingContext(ir);
    const line: RoundLine = {
      id: newId(), type: 'round', span: p.label ? Math.max(1, p.label.to - p.label.from + 1) : 1, ir,
      raw: p.ir ? raw : p.bodyRaw,
    };
    if (p.stated !== null) line.stated = p.stated;
    if (p.comment) line.comment = p.comment;
    if (p.errors.length) line.parseErrors = p.errors;
    out.push(line);
    roundsInPart++;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const raw = rawLine.trim();
    if (!raw) continue;
    const norm = normalizeText(raw);

    // 1. "Part 2", "Gamba 1: 6 mb nell'anello", "Part 1 - Head: magic ring", "Part 3 (magic ring)"
    const pm = PART_RAW_RE.exec(raw);
    if (pm && !parseRound(raw).label) {
      let rem = pm[3].replace(/^\s*[:.\-·–—]\s*/, '').trim();
      let name: string | undefined;
      let start: StartSpec | null = null;
      const paren = /^\(([^)]*)\)\s*[:.\-·–—]?\s*(.*)$/.exec(rem);
      if (paren && parseStart(paren[1])) { start = parseStart(paren[1]); rem = paren[2].trim(); }
      const colon = rem.indexOf(':');
      if (colon > 0) {
        const before = rem.slice(0, colon).trim();
        if (/\p{L}/u.test(before) && !parseStart(before) && !hasWork(parseRound(before))) {
          name = before;
          rem = rem.slice(colon + 1).trim();
        }
      } else if (rem && !parseStart(rem) && !hasWork(parseRound(rem)) && isHeaderLike(rem)) {
        name = rem;
        rem = '';
      }
      if (!name) name = `${pm[1].charAt(0).toUpperCase()}${pm[1].slice(1).toLowerCase()} ${pm[2]}`;
      if (/^(?:part|parte|pieza|piece|pezzo)\s+\d+$/i.test(name)) name = undefined; // nome automatico
      const pr = rem ? parseRound(rem) : null;
      if (pr && hasWork(pr)) {
        openPart(name, start ?? { type: 'ring' });
        pushRound(rem, pr);
      } else {
        openPart(name, start ?? (rem ? parseStart(rem) : null) ?? { type: 'ring' });
      }
      continue;
    }

    // 2. note esplicite
    if (/^(?:note?|nota|notas)\s*[:.]/.test(norm)) {
      out.push({ id: newId(), type: 'note', text: raw.replace(/^[^:.]*[:.]\s*/, '') });
      continue;
    }

    // 3. titolo con inizio: "Ear: magic ring", "Corpo (x2): anello magico"
    const hm = /^([^:]{1,40}?)\s*:\s*(.+)$/.exec(raw);
    if (hm && isHeaderLike(hm[1]) && !parseRound(raw).label) {
      const start = parseStart(hm[2]);
      const pr = parseRound(hm[2]);
      if (start || hasWork(pr)) {
        openPart(hm[1].trim(), start && !hasWork(pr) ? start : { type: 'ring' });
        if (hasWork(pr)) pushRound(hm[2], pr);
        continue;
      }
    }

    // 4. giro, riga d'inizio o nota
    const p = parseRound(raw);
    if (!p.label && !hasWork(p)) {
      const start = parseStart(norm);
      if (start) {
        if (roundsInPart > 0 || !current) openPart(takeHeaderName(), start);
        else (current as PartLine).start = start;
        continue;
      }
      if (p.ir && p.ir.length > 0 && p.ir.every((x) => x.t === 'mark')) {
        const m = p.ir[0] as Extract<Instr, { t: 'mark' }>;
        out.push({ id: newId(), type: 'note', text: raw, mark: m.what });
        continue;
      }
    }
    if (p.label || hasWork(p)) {
      if (p.label && p.label.from === 1 && roundsInPart > 0) openPart(takeHeaderName(), { type: 'ring' });
      else if (!current && roundsInPart === 0) {
        const nm = takeHeaderName();
        if (nm) openPart(nm, { type: 'ring' });
      }
      pushRound(raw, p);
      continue;
    }
    out.push({ id: newId(), type: 'note', text: raw });
  }
  return dropMatchingStated(out);
}

/** Pezzo → testo leggibile nella lingua scelta (si può reimportare). */
export function formatPieceText(piece: Piece, lang: Lang): string {
  const ev = evaluatePiece(piece);
  const out: string[] = [];
  let partNo = 0;
  for (const l of piece.lines) {
    if (l.type === 'part') {
      partNo++;
      out.push(`${l.name ?? `${partWord(lang)} ${partNo}`}: ${formatStart(l.start, lang)}`);
    } else if (l.type === 'note') {
      if (l.mark) {
        const t = VOCAB[lang][l.mark];
        out.push(t.charAt(0).toUpperCase() + t.slice(1));
      } else out.push(l.text);
    } else {
      const info = ev.lines[l.id];
      const counts = info?.counts ?? [];
      const last = counts[counts.length - 1];
      const showCount = last != null && l.stated === undefined && l.ir;
      out.push(`${roundLineText(l, info?.from ?? 1, lang)}${showCount ? ` (${last})` : ''}`);
    }
  }
  return out.join('\n');
}
