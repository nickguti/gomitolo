import { evaluatePiece } from '../evaluate';
import { parsePatternText } from '../patternText';
import type { Piece } from '../types';

export function pieceFromText(text: string): Piece {
  return { id: 'p', name: 'test', visible: true, lines: parsePatternText(text) };
}

/** Elenco [etichetta, conteggio] per ogni giro, es. ["1:R1", 6]. */
export function counts(text: string): { label: string; count: number | null }[] {
  const ev = evaluatePiece(pieceFromText(text));
  return ev.rounds.map((r) => ({ label: `${r.partName}:R${r.round}`, count: r.count }));
}

export function countList(text: string): (number | null)[] {
  return evaluatePiece(pieceFromText(text)).rounds.map((r) => r.count);
}

export function problems(text: string) {
  return evaluatePiece(pieceFromText(text)).problems;
}
