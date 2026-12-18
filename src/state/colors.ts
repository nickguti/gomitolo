// Colori: ogni punto ha una chiave stabile legata alla riga dello schema, così il colore resta
// quando si modifica il testo, si annulla o si cambia lingua.
//
// Chiave di selezione: "pezzo|L|riga|k|i" (giro k della riga, punto i del giro)
//                   o  "pezzo|P|parte|i" (punto i della catenella di base della parte).

import { newId } from '../core/ids';
import type { Line, PartLine, Piece, PieceEval, Project, RoundLine, Stitch, StitchColors } from '../core/types';
import { mapPiece } from './project';

export type SelectMode = 'point' | 'round' | 'part' | 'all';

/** Linea della parte (intestazione) a cui appartiene la catenella di base di una parte. */
function partLineOf(piece: Piece, partNumber: number): PartLine | null {
  const parts = piece.lines.filter((l): l is PartLine => l.type === 'part');
  return parts[partNumber - 1] ?? null;
}

/** Chiave stabile di un punto, o null (catenella per girare, centro dell'anello...). */
export function stitchKey(piece: Piece, ev: PieceEval, s: Stitch): string | null {
  if (s.turning) return null;
  if (s.foundation) {
    const pl = partLineOf(piece, Number(s.partKey));
    return pl ? `${piece.id}|P|${pl.id}|${s.index}` : null;
  }
  if (!s.lineId) return null;
  const info = ev.lines[s.lineId];
  const r = ev.rounds.find((x) => x.lineId === s.lineId && x.round === s.round);
  if (!info || !r) return null;
  return `${piece.id}|L|${s.lineId}|${s.round - info.from}|${r.stitchIds.indexOf(s.id)}`;
}

/** Mappa chiave → id del punto per un pezzo. */
export function keyIndex(piece: Piece, ev: PieceEval): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of ev.stitches) {
    const k = stitchKey(piece, ev, s);
    if (k) m.set(k, s.id);
  }
  return m;
}

/** Chiavi dei punti dell'unità toccata: il punto, il suo giro, la sua parte o tutto il pezzo. */
export function unitKeys(piece: Piece, ev: PieceEval, stitchId: number, mode: SelectMode): string[] {
  const s = ev.stitches[stitchId];
  if (!s) return [];
  const pick = (pred: (x: Stitch) => boolean) => ev.stitches.filter(pred).map((x) => stitchKey(piece, ev, x)).filter((k): k is string => !!k);
  if (mode === 'point') return pick((x) => x.id === stitchId);
  if (mode === 'round') return s.foundation ? pick((x) => !!x.foundation && x.partKey === s.partKey) : pick((x) => x.lineId === s.lineId && x.round === s.round);
  if (mode === 'part') return pick((x) => x.partKey === s.partKey);
  return pick(() => true);
}

/** Tutti i punti di una riga dello schema (tutti i suoi giri). */
export function lineKeys(piece: Piece, ev: PieceEval, lineId: string): string[] {
  return ev.stitches.filter((x) => x.lineId === lineId).map((x) => stitchKey(piece, ev, x)).filter((k): k is string => !!k);
}

/** Colore di ogni punto del pezzo (indice = id del punto), null = colore del filato predefinito. */
export function stitchColors(piece: Piece, ev: PieceEval): (string | null)[] {
  const byLine = new Map(piece.lines.map((l) => [l.id, l]));
  return ev.stitches.map((s) => {
    const k = stitchKey(piece, ev, s);
    if (!k) return null;
    const parts = k.split('|');
    const line = byLine.get(parts[2]) as RoundLine | PartLine | undefined;
    if (!line?.colors) return null;
    const ck = parts[1] === 'P' ? parts[3] : `${parts[3]}:${parts[4]}`;
    return line.colors[ck] ?? null;
  });
}

/** Colori usati da una riga (per la barretta accanto alla riga), nell'ordine di apparizione. */
export function lineColorList(line: Line): string[] {
  if (line.type === 'note' || !line.colors) return [];
  const entries = Object.entries(line.colors);
  if (line.type === 'round') entries.sort(([a], [b]) => { const [ka, ia] = a.split(':').map(Number); const [kb, ib] = b.split(':').map(Number); return ka - kb || ia - ib; });
  return [...new Set(entries.map(([, c]) => c))];
}

export interface SplitNotice { lineId: string; from: number; to: number; groups: [number, number][] }

/**
 * Colora (o toglie il colore con `color = null`) i punti selezionati. Le righe che coprono più giri
 * e che dopo il colore hanno giri diversi tra loro si dividono da sole (R4-6 → R4, R5-6).
 */
export function applyColor(
  p: Project,
  selection: Iterable<string>,
  color: string | null,
  evals: Map<string, PieceEval>,
): { project: Project; splits: SplitNotice[] } {
  // raggruppa per pezzo e per riga
  const byPiece = new Map<string, Map<string, string[]>>();
  for (const key of selection) {
    const [pieceId, kind, lineId, a, b] = key.split('|');
    const ck = kind === 'P' ? a : `${a}:${b}`;
    if (!byPiece.has(pieceId)) byPiece.set(pieceId, new Map());
    const m = byPiece.get(pieceId)!;
    if (!m.has(lineId)) m.set(lineId, []);
    m.get(lineId)!.push(ck);
  }
  const splits: SplitNotice[] = [];
  let out = p;
  for (const [pieceId, perLine] of byPiece) {
    out = mapPiece(out, pieceId, (pc) => {
      const lines: Line[] = [];
      for (const l of pc.lines) {
        const keys = perLine.get(l.id);
        if (!keys || l.type === 'note') { lines.push(l); continue; }
        const colors: StitchColors = { ...(l.colors ?? {}) };
        for (const k of keys) { if (color) colors[k] = color; else delete colors[k]; }
        const next = { ...l } as RoundLine | PartLine;
        if (Object.keys(colors).length) next.colors = colors; else delete next.colors;
        if (next.type === 'round' && next.span > 1) {
          const parts = splitBySignature(next);
          if (parts.length > 1) {
            const info = evals.get(pieceId)?.lines[l.id];
            if (info) {
              let at = info.from;
              splits.push({ lineId: l.id, from: info.from, to: info.to, groups: parts.map((x) => { const g: [number, number] = [at, at + x.span - 1]; at += x.span; return g; }) });
            }
            lines.push(...parts);
            continue;
          }
        }
        lines.push(next);
      }
      return { ...pc, lines };
    });
  }
  return { project: out, splits };
}

/** Divide una riga di più giri in gruppi di giri consecutivi con gli stessi colori. */
export function splitBySignature(line: RoundLine): RoundLine[] {
  const sig = (k: number) => JSON.stringify(Object.entries(line.colors ?? {}).filter(([key]) => key.startsWith(`${k}:`)).map(([key, c]) => [key.split(':')[1], c]).sort());
  const groups: { start: number; span: number }[] = [];
  for (let k = 0; k < line.span; k++) {
    const last = groups[groups.length - 1];
    if (last && sig(last.start) === sig(k)) last.span++;
    else groups.push({ start: k, span: 1 });
  }
  if (groups.length === 1) return [line];
  return groups.map((g, idx) => {
    const colors: StitchColors = {};
    for (const [key, c] of Object.entries(line.colors ?? {})) {
      const [k, i] = key.split(':').map(Number);
      if (k >= g.start && k < g.start + g.span) colors[`${k - g.start}:${i}`] = c;
    }
    const part: RoundLine = { ...line, id: idx === 0 ? line.id : newId(), span: g.span };
    // la forma 3D riconosce i giri delle righe divise come quelli di prima
    if (idx > 0) part.origin = { id: line.origin?.id ?? line.id, offset: (line.origin?.offset ?? 0) + g.start };
    if (Object.keys(colors).length) part.colors = colors; else delete part.colors;
    return part;
  });
}

// ---- colori rapidi e recenti ----

/** Colori rapidi (filati comuni). */
export const QUICK_COLORS = [
  '#F4E9D8', '#FFFFFF', '#2B2B2B', '#9A9A9A', '#E9B48A', '#C8553D', '#D63B3B', '#F2A7B8',
  '#F2C94C', '#D9A520', '#6BA368', '#5B8C85', '#4A7BD0', '#9CC9E8', '#8E6CC6', '#7A5235',
];

export function normalizeHex(s: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `#${h.toUpperCase()}`;
}

export function pushRecent(recent: string[], color: string, max = 8): string[] {
  return [color, ...recent.filter((c) => c.toUpperCase() !== color.toUpperCase())].slice(0, max);
}
