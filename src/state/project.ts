// Operazioni sul progetto: funzioni pure che restituiscono un nuovo progetto.
// L'interfaccia le usa insieme alla cronologia (annulla / ripeti).

import { commitRoundText } from '../core/canonical';
import { newId } from '../core/ids';
import { templateLines, type TemplateKind, type TemplateSize } from '../core/templates';
import { formatInstrs } from '../core/format';
import type { Instr, Lang, Line, NoteLine, PartLine, Piece, Project, RoundLine, StartSpec } from '../core/types';

/** Come iniziare uno schema (schermata "Come vuoi iniziare lo schema?"). */
export type StartChoice =
  | { kind: 'ring' }
  | { kind: 'chain'; count: number; joined: boolean }
  | { kind: 'oval'; count: number }
  | { kind: 'template'; template: TemplateKind; size: TemplateSize };

const emptyRound = (): RoundLine => ({ id: newId(), type: 'round', span: 1, ir: [], raw: '' });

/** Righe iniziali di un pezzo: la parte con il suo inizio e un primo giro vuoto (o il modello). */
export function startLines(choice: StartChoice): Line[] {
  if (choice.kind === 'template') return templateLines(choice.template, choice.size);
  const start: StartSpec =
    choice.kind === 'ring' ? { type: 'ring' }
      : choice.kind === 'chain' ? { type: 'chain', count: choice.count, joined: choice.joined }
        : { type: 'oval', count: choice.count };
  return [{ id: newId(), type: 'part', start }, emptyRound()];
}

export function newPiece(name: string, choice: StartChoice): Piece {
  return { id: newId(), name, visible: true, lines: startLines(choice) };
}

export function createProject(choice: StartChoice, lang: Lang, names: { project: string; piece: string }): Project {
  const now = Date.now();
  return { version: 1, id: newId(), name: names.project, lang, pieces: [newPiece(names.piece, choice)], createdAt: now, updatedAt: now };
}

const touch = (p: Project): Project => ({ ...p, updatedAt: Date.now() });

export function mapPiece(p: Project, pieceId: string, fn: (pc: Piece) => Piece): Project {
  return touch({ ...p, pieces: p.pieces.map((pc) => (pc.id === pieceId ? fn(pc) : pc)) });
}

/** Inserisce righe dopo `afterLineId` (o in fondo). */
function insertAfter(pc: Piece, afterLineId: string | null, add: Line[]): Piece {
  const lines = [...pc.lines];
  const idx = afterLineId ? lines.findIndex((l) => l.id === afterLineId) : -1;
  lines.splice(idx >= 0 ? idx + 1 : lines.length, 0, ...add);
  return { ...pc, lines };
}

export function addRound(p: Project, pieceId: string, afterLineId: string | null): { project: Project; lineId: string } {
  const r = emptyRound();
  return { project: mapPiece(p, pieceId, (pc) => insertAfter(pc, afterLineId, [r])), lineId: r.id };
}

export function addNote(p: Project, pieceId: string, afterLineId: string | null): { project: Project; lineId: string } {
  const n: NoteLine = { id: newId(), type: 'note', text: '' };
  return { project: mapPiece(p, pieceId, (pc) => insertAfter(pc, afterLineId, [n])), lineId: n.id };
}

/** "+ parte da unire": una nuova parte con il suo anello magico e un primo giro vuoto, in fondo. */
export function addJoinPart(p: Project, pieceId: string): { project: Project; lineId: string } {
  const part: PartLine = { id: newId(), type: 'part', start: { type: 'ring' } };
  const r = emptyRound();
  return { project: mapPiece(p, pieceId, (pc) => ({ ...pc, lines: [...pc.lines, part, r] })), lineId: r.id };
}

export function addPiece(p: Project, name: string, choice: StartChoice): { project: Project; pieceId: string } {
  const pc = newPiece(name, choice);
  return { project: touch({ ...p, pieces: [...p.pieces, pc] }), pieceId: pc.id };
}

export function renamePiece(p: Project, pieceId: string, name: string): Project {
  return mapPiece(p, pieceId, (pc) => ({ ...pc, name: name.trim() || pc.name }));
}

export function toggleVisible(p: Project, pieceId: string): Project {
  return mapPiece(p, pieceId, (pc) => ({ ...pc, visible: !pc.visible }));
}

export function deletePiece(p: Project, pieceId: string): Project {
  if (p.pieces.length <= 1) return p;
  return touch({ ...p, pieces: p.pieces.filter((pc) => pc.id !== pieceId) });
}

export function deleteLine(p: Project, pieceId: string, lineId: string): Project {
  return mapPiece(p, pieceId, (pc) => {
    const idx = pc.lines.findIndex((l) => l.id === lineId);
    // la prima intestazione di parte non si elimina
    if (idx < 0 || (idx === 0 && pc.lines[0].type === 'part')) return pc;
    return { ...pc, lines: pc.lines.filter((l) => l.id !== lineId) };
  });
}

/** Testo scritto in un giro: interpreta e riformatta. */
export function commitRound(p: Project, pieceId: string, lineId: string, text: string): { project: Project; notice?: ReturnType<typeof commitRoundText>['notice'] } {
  const pc = p.pieces.find((x) => x.id === pieceId);
  if (!pc) return { project: p };
  const old = pc.lines.find((l) => l.id === lineId);
  if (old && old.type === 'round' && old.raw === text.trim() && old.ir) return { project: p }; // nulla di cambiato
  const r = commitRoundText(pc, lineId, text, p.lang);
  return { project: mapPiece(p, pieceId, () => r.piece), notice: r.notice };
}

export function setSpan(p: Project, pieceId: string, lineId: string, span: number): Project {
  return mapPiece(p, pieceId, (pc) => ({
    ...pc,
    lines: pc.lines.map((l) => {
      if (l.id !== lineId || l.type !== 'round') return l;
      const n = Math.max(1, Math.min(99, span));
      const next: RoundLine = { ...l, span: n };
      // i colori dei giri tolti spariscono con loro
      if (l.colors) {
        const kept = Object.fromEntries(Object.entries(l.colors).filter(([k]) => Number(k.split(':')[0]) < n));
        if (Object.keys(kept).length) next.colors = kept; else delete next.colors;
      }
      return next;
    }),
  }));
}

export function setNote(p: Project, pieceId: string, lineId: string, text: string): Project {
  return mapPiece(p, pieceId, (pc) => ({ ...pc, lines: pc.lines.map((l) => (l.id === lineId && l.type === 'note' ? { ...l, text } : l)) }));
}

export function setPart(p: Project, pieceId: string, lineId: string, patch: { name?: string; start?: StartSpec }): Project {
  return mapPiece(p, pieceId, (pc) => ({
    ...pc,
    lines: pc.lines.map((l) => {
      if (l.id !== lineId || l.type !== 'part') return l;
      const next: PartLine = { ...l, ...patch };
      if (patch.name !== undefined && !patch.name.trim()) delete next.name;
      return next;
    }),
  }));
}

export function setLang(p: Project, lang: Lang): Project {
  return touch({ ...p, lang });
}

export function renameProject(p: Project, name: string): Project {
  return touch({ ...p, name: name.trim() || p.name });
}

/** Rimuove i giri lasciati vuoti (quando si chiude l'editor). */
export function dropEmptyRounds(p: Project, pieceId: string, keepLineId?: string): Project {
  const pc = p.pieces.find((x) => x.id === pieceId);
  if (!pc || !pc.lines.some((l) => l.type === 'round' && l.id !== keepLineId && !l.raw.trim() && (!l.ir || l.ir.length === 0))) return p;
  return mapPiece(p, pieceId, (x) => ({
    ...x,
    lines: x.lines.filter((l) => !(l.type === 'round' && l.id !== keepLineId && !l.raw.trim() && (!l.ir || l.ir.length === 0))),
  }));
}

/** Numeri delle parti di un pezzo non ancora unite a nessun'altra. */
export function unjoinedParts(pc: Piece, ev: { rounds: { partKey: string }[] }): number[] {
  const nParts = pc.lines.filter((l) => l.type === 'part').length || 1;
  const joined = new Set(ev.rounds.filter((r) => r.partKey.includes('+')).flatMap((r) => r.partKey.split('+').map(Number)));
  return Array.from({ length: nParts }, (_, i) => i + 1).filter((n) => !joined.has(n));
}

/**
 * Copia i giri della parte precedente nella parte `targetPartLineId` (es. la Parte 2 ripete la
 * Parte 1). I giri vuoti della parte di destinazione vengono sostituiti; quelli scritti restano.
 */
export function copyPreviousPartRounds(p: Project, pieceId: string, targetPartLineId: string): Project {
  return mapPiece(p, pieceId, (pc) => {
    const ti = pc.lines.findIndex((l) => l.id === targetPartLineId);
    if (ti <= 0) return pc;
    // inizio della parte precedente (o l'inizio del pezzo se la prima parte è implicita)
    let si = ti - 1;
    while (si >= 0 && pc.lines[si].type !== 'part') si--;
    const source = pc.lines.slice(si + 1, ti).filter((l): l is RoundLine => l.type === 'round' && !!(l.raw.trim() || l.ir?.length));
    if (!source.length) return pc;
    let end = ti + 1;
    while (end < pc.lines.length && pc.lines[end].type !== 'part') end++;
    const target = pc.lines.slice(ti + 1, end);
    const kept = target.filter((l) => !(l.type === 'round' && !l.raw.trim() && (!l.ir || !l.ir.length)));
    const copies: Line[] = source.map((l) => ({ ...structuredClone(l), id: newId() }));
    // la parte copiata ha lo stesso inizio
    const srcPart = si >= 0 ? (pc.lines[si] as PartLine) : null;
    const tgtPart = pc.lines[ti] as PartLine;
    const newPart: PartLine = srcPart ? { ...tgtPart, start: structuredClone(srcPart.start) } : tgtPart;
    return { ...pc, lines: [...pc.lines.slice(0, ti), newPart, ...copies, ...kept, ...pc.lines.slice(end)] };
  });
}

/**
 * Giro di unione pronto per due parti: "4 cat, mb attorno alla parte A, mb in ogni cat,
 * mb attorno alla parte B, mb sull'altro lato delle cat". Viene aggiunto in fondo.
 */
export function addJoinRound(p: Project, pieceId: string, partA: number, partB: number, chains = 4): { project: Project; lineId: string } {
  const sc = (src: WorkSrc) => ({ t: 'work' as const, st: 'sc' as const, take: 1, make: 1, n: 'rest' as const, src });
  const ir: Instr[] = [
    { t: 'ch', n: chains },
    sc({ kind: 'part', part: partA }),
    sc({ kind: 'chain', side: 'a' }),
    sc({ kind: 'part', part: partB }),
    sc({ kind: 'chain', side: 'b' }),
  ];
  const line: RoundLine = { id: newId(), type: 'round', span: 1, ir, raw: formatInstrs(ir, p.lang) };
  return { project: mapPiece(p, pieceId, (pc) => ({ ...pc, lines: [...dropTrailingEmpty(pc.lines), line] })), lineId: line.id };
}

type WorkSrc = Extract<Instr, { t: 'work' }>['src'];

function dropTrailingEmpty(lines: Line[]): Line[] {
  const out = [...lines];
  while (out.length && out[out.length - 1].type === 'round') {
    const l = out[out.length - 1] as RoundLine;
    if (l.raw.trim() || (l.ir && l.ir.length)) break;
    out.pop();
  }
  return out;
}
