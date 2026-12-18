// Riformattazione automatica: semplifica l'IR e applica il contesto (primo giro dell'anello).

import { evaluatePiece } from './evaluate';
import { formatInstrs, formatLabel } from './format';
import { parseRound } from './parseRound';
import type { Instr, Lang, Line, Piece, RoundLine, WorkInstr } from './types';

const sameSrc = (a: WorkInstr, b: WorkInstr) => JSON.stringify(a.src ?? null) === JSON.stringify(b.src ?? null);

/** Semplificazioni pure: unisce lavori uguali consecutivi, srotola ripetizioni banali. */
export function simplify(ir: Instr[]): Instr[] {
  const out: Instr[] = [];
  for (const x0 of ir) {
    let x = x0;
    if (x.t === 'rep') {
      const body = simplify(x.body);
      if (body.length === 0) continue;
      if (x.times === 1) { out.push(...body); continue; }
      const only = body[0];
      if (body.length === 1 && x.times !== 'rest' && only.t === 'work' && typeof only.n === 'number' && only.fromHook === undefined) {
        x = { ...only, n: only.n * x.times };
      } else if (body.length === 1 && x.times !== 'rest' && only.t === 'ch') {
        x = { t: 'ch', n: only.n * x.times };
      } else if (body.length === 1 && x.times === 'rest' && only.t === 'work' && only.n === 1 && only.take > 0 && !only.src) {
        x = { ...only, n: 'rest' };
      } else {
        x = { ...x, body };
      }
    }
    const prev = out[out.length - 1];
    if (prev && x.t === 'work' && prev.t === 'work' && typeof x.n === 'number' && typeof prev.n === 'number' &&
      prev.st === x.st && prev.take === x.take && prev.make === x.make && sameSrc(prev, x) && prev.loop === x.loop &&
      x.fromHook === undefined && prev.fromHook === undefined) {
      out[out.length - 1] = { ...prev, n: prev.n + x.n };
      continue;
    }
    if (prev && x.t === 'ch' && prev.t === 'ch') { out[out.length - 1] = { t: 'ch', n: prev.n + x.n }; continue; }
    out.push(x);
  }
  return out;
}

/** Nel primo giro di una parte con anello magico "6 sc" diventa "6 sc in ring". */
export function applyRingContext(ir: Instr[]): Instr[] {
  return ir.map((x) => (x.t === 'work' && !x.src && x.take === 1 && x.make === 1 && x.fromHook === undefined ? { ...x, src: { kind: 'ring' as const }, take: 0 } : x));
}

/** Vero se la riga è il primo giro di una parte che parte con l'anello magico. */
export function isFirstRoundOfRingPart(piece: Piece, lineId: string): boolean {
  let start: 'ring' | 'other' = 'ring';
  let roundsSeen = 0;
  for (const l of piece.lines) {
    if (l.type === 'part') { start = l.start.type === 'ring' ? 'ring' : 'other'; roundsSeen = 0; continue; }
    if (l.type !== 'round') continue;
    if (l.id === lineId) return start === 'ring' && roundsSeen === 0;
    roundsSeen++;
  }
  return false;
}

export interface CommitResult {
  piece: Piece;
  /** Avviso breve, es. numerazione corretta. */
  notice?: { kind: 'renumbered'; typed: string; actual: string };
}

/**
 * L'utente ha scritto `text` nella riga `lineId`: interpreta, riformatta e aggiorna il pezzo.
 * Se la riga non esiste viene aggiunta in fondo.
 */
export function commitRoundText(piece: Piece, lineId: string, text: string, lang: Lang): CommitResult {
  const parsed = parseRound(text);
  const idx = piece.lines.findIndex((l) => l.id === lineId);
  const old = idx >= 0 ? (piece.lines[idx] as RoundLine) : null;
  let span = old?.type === 'round' ? old.span : 1;
  if (parsed.label) span = Math.max(1, parsed.label.to - parsed.label.from + 1);
  const line: RoundLine = { id: lineId, type: 'round', span, ir: parsed.ir, raw: parsed.bodyRaw };
  if (parsed.stated !== null) line.stated = parsed.stated;
  if (parsed.comment) line.comment = parsed.comment;
  if (parsed.errors.length) line.parseErrors = parsed.errors;
  // i colori restano: sono legati al giro nella riga e alla posizione del punto
  if (old?.type === 'round' && old.colors) {
    const kept = Object.fromEntries(Object.entries(old.colors).filter(([k]) => Number(k.split(':')[0]) < span));
    if (Object.keys(kept).length) line.colors = kept;
  }
  const lines = [...piece.lines];
  if (idx >= 0) lines[idx] = line; else lines.push(line);
  let next: Piece = { ...piece, lines };
  if (line.ir) {
    let ir = simplify(line.ir);
    if (isFirstRoundOfRingPart(next, lineId)) ir = applyRingContext(ir);
    line.ir = ir;
  }
  const ev = evaluatePiece(next);
  const info = ev.lines[lineId];
  // conteggio dichiarato giusto: non serve più
  if (line.stated !== undefined && info && info.counts[info.counts.length - 1] === line.stated) delete line.stated;
  if (line.ir) line.raw = roundBodyText(line, lang);
  next = { ...next, lines: [...next.lines] };
  let notice: CommitResult['notice'];
  if (parsed.label && info && parsed.label.from !== info.from) {
    notice = {
      kind: 'renumbered',
      typed: formatLabel(parsed.label.from, parsed.label.to, lang),
      actual: formatLabel(info.from, info.to, lang),
    };
  }
  return { piece: next, notice };
}

/** Testo del giro (senza etichetta) nella lingua scelta, o il testo originale se non interpretato. */
export function roundBodyText(line: RoundLine, lang: Lang): string {
  if (!line.ir) return line.raw;
  let s = formatInstrs(line.ir, lang);
  if (line.comment) s += ` (${line.comment})`;
  if (line.stated !== undefined) s += ` (${line.stated})`;
  return s;
}

/** Testo completo della riga: "G4-6: 18 mb". Se non interpretata mostra il testo originale. */
export function roundLineText(line: RoundLine, from: number, lang: Lang): string {
  if (!line.ir) {
    return `${formatLabel(from, from + line.span - 1, lang)}: ${line.raw}`;
  }
  return `${formatLabel(from, from + line.span - 1, lang)}: ${roundBodyText(line, lang)}`;
}

/** Toglie i conteggi dichiarati che coincidono con quelli calcolati. */
export function dropMatchingStated(lines: Line[]): Line[] {
  const ev = evaluatePiece({ lines });
  return lines.map((l) => {
    if (l.type !== 'round' || l.stated === undefined) return l;
    const c = ev.lines[l.id]?.counts;
    if (c && c[c.length - 1] === l.stated) {
      const { stated: _drop, ...rest } = l;
      void _drop;
      return rest;
    }
    return l;
  });
}
