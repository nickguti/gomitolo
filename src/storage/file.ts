// File .json di Gomitolo: esportazione e importazione con controllo dei dati.

import { newId } from '../core/ids';
import { parseRound } from '../core/parseRound';
import type { Instr, Lang, Line, Piece, Project, StartSpec } from '../core/types';

export const FILE_FORMAT = 'gomitolo';
export const FILE_VERSION = 1;

export function exportJson(p: Project): string {
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, exportedAt: new Date().toISOString(), project: p }, null, 2);
}

/** Nome di file sicuro a partire dal nome del progetto. */
export function fileBaseName(name: string): string {
  const s = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
  return s || 'gomitolo';
}

export type ImportResult = { ok: true; project: Project } | { ok: false; error: 'notJson' | 'notGomitolo' | 'newerVersion' | 'invalid' };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const INSTR_TYPES = new Set(['work', 'ch', 'skip', 'rep', 'mark']);
const validColors = (c: unknown) => isObj(c) && Object.values(c).every((v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v));

function validIr(ir: unknown): ir is Instr[] {
  if (!Array.isArray(ir)) return false;
  return ir.every((x) => isObj(x) && INSTR_TYPES.has(x.t as string) && (x.t !== 'rep' || validIr(x.body)));
}

function validStart(s: unknown): s is StartSpec {
  if (!isObj(s)) return false;
  if (s.type === 'ring') return true;
  if (s.type === 'chain') return typeof s.count === 'number' && s.count >= 1 && typeof s.joined === 'boolean';
  if (s.type === 'oval') return typeof s.count === 'number' && s.count >= 2;
  return false;
}

function cleanLine(l: unknown): Line | null {
  if (!isObj(l) || typeof l.id !== 'string') return null;
  if (l.type === 'part') {
    if (!validStart(l.start)) return null;
    const out: Line = { id: l.id, type: 'part', start: l.start };
    if (typeof l.name === 'string') out.name = l.name;
    if (validColors(l.colors)) out.colors = l.colors as Record<string, string>;
    return out;
  }
  if (l.type === 'note') return { id: l.id, type: 'note', text: typeof l.text === 'string' ? l.text : '', ...(l.mark === 'join' || l.mark === 'turn' || l.mark === 'fo' ? { mark: l.mark } : {}) };
  if (l.type === 'round') {
    const raw = typeof l.raw === 'string' ? l.raw : '';
    // se lo schema interno è rovinato, lo si ricava di nuovo dal testo
    const ir = validIr(l.ir) ? l.ir : l.ir === null ? null : parseRound(raw).ir;
    const span = typeof l.span === 'number' && l.span >= 1 && l.span <= 500 ? Math.floor(l.span) : 1;
    const out: Line = { id: l.id, type: 'round', span, ir, raw };
    if (typeof l.stated === 'number') out.stated = l.stated;
    if (typeof l.comment === 'string') out.comment = l.comment;
    if (Array.isArray(l.parseErrors)) out.parseErrors = l.parseErrors.filter((x): x is string => typeof x === 'string');
    if (validColors(l.colors)) out.colors = l.colors as Record<string, string>;
    if (isObj(l.origin) && typeof l.origin.id === 'string' && typeof l.origin.offset === 'number') out.origin = { id: l.origin.id, offset: l.origin.offset };
    return out;
  }
  return null;
}

/** Legge un file .json di Gomitolo. Il progetto importato riceve un nuovo id (non sovrascrive nulla). */
export function importJson(text: string): ImportResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'notJson' }; }
  if (!isObj(data) || data.format !== FILE_FORMAT) return { ok: false, error: 'notGomitolo' };
  if (typeof data.version !== 'number' || data.version > FILE_VERSION) return { ok: false, error: 'newerVersion' };
  const p = data.project;
  if (!isObj(p) || !Array.isArray(p.pieces) || !p.pieces.length) return { ok: false, error: 'invalid' };
  const pieces: Piece[] = [];
  for (const pc of p.pieces) {
    if (!isObj(pc) || !Array.isArray(pc.lines)) return { ok: false, error: 'invalid' };
    const lines = pc.lines.map(cleanLine);
    if (lines.some((l) => l === null)) return { ok: false, error: 'invalid' };
    pieces.push({
      id: typeof pc.id === 'string' ? pc.id : newId(),
      name: typeof pc.name === 'string' && pc.name.trim() ? pc.name : 'Pezzo',
      visible: pc.visible !== false,
      lines: lines as Line[],
    });
  }
  const lang: Lang = p.lang === 'es' || p.lang === 'en' ? p.lang : 'it';
  const now = Date.now();
  return {
    ok: true,
    project: {
      version: 1,
      id: newId(),
      name: typeof p.name === 'string' && p.name.trim() ? p.name : 'Gomitolo',
      lang,
      pieces,
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : now,
      updatedAt: now,
    },
  };
}
