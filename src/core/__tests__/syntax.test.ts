import { describe, expect, it } from 'vitest';
import { commitRoundText, roundLineText } from '../canonical';
import { evaluatePiece } from '../evaluate';
import { formatInstrs } from '../format';
import { problemMessage, problemWithRound } from '../messages';
import { parseRound } from '../parseRound';
import { templateLines } from '../templates';
import type { Lang, Piece, RoundLine } from '../types';
import { countList, pieceFromText, problems } from './helpers';

const fmt = (text: string, lang: Lang = 'en') => {
  const p = parseRound(text);
  expect(p.errors).toEqual([]);
  return formatInstrs(p.ir!, lang);
};

/** Scrive le righe una alla volta come farebbe l'editor e restituisce il testo riformattato. */
function typeLines(texts: string[], lang: Lang = 'en'): { piece: Piece; out: string[]; notices: unknown[] } {
  let piece: Piece = { id: 'p', name: 't', visible: true, lines: [{ id: 'part1', type: 'part', start: { type: 'ring' } }] };
  const notices: unknown[] = [];
  texts.forEach((t, i) => {
    const r = commitRoundText(piece, 'l' + i, t, lang);
    piece = r.piece;
    if (r.notice) notices.push(r.notice);
  });
  const ev = evaluatePiece(piece);
  const out = piece.lines.filter((l): l is RoundLine => l.type === 'round').map((l) => roundLineText(l, ev.lines[l.id].from, lang));
  return { piece, out, notices };
}

describe('sintassi della specifica', () => {
  it.each([
    ['R1: 6sc', 1, 1],
    ['R2: inc x6', 2, 2],
    ['R3: (sc, inc) x6', 3, 3],
    ['R4-6: 18 sc', 4, 6],
    ['R11: (9 sc, dec) x4', 11, 11],
    ['R8-10: sc around', 8, 10],
  ])('%s → etichetta', (text, from, to) => {
    const p = parseRound(text);
    expect(p.errors).toEqual([]);
    expect(p.label).toEqual({ from, to });
  });

  it('riformatta da solo: 6sc → 6 sc in ring, 6inc → inc x6', () => {
    const { out } = typeLines(['R1: 6sc', 'R2: 6inc', 'R3: (sc,inc)x6', 'R4-6: 18sc', 'R7: sc around']);
    expect(out).toEqual(['R1: 6 sc in ring', 'R2: inc x6', 'R3: (sc, inc) x6', 'R4-6: 18 sc', 'R7: sc around']);
  });

  it('forme equivalenti di conteggio', () => {
    expect(fmt('18 sc')).toBe('18 sc');
    expect(fmt('sc 18')).toBe('18 sc');
    expect(fmt('sc x18')).toBe('18 sc');
    expect(fmt('6 inc')).toBe('inc x6');
    expect(fmt('inc 6')).toBe('inc x6');
    expect(fmt('inc x 6')).toBe('inc x6');
    expect(fmt('inc × 6')).toBe('inc x6');
    expect(fmt('[sc, inc] x6')).toBe('(sc, inc) x6');
    expect(fmt('(sc, inc) 6 times')).toBe('(sc, inc) x6');
    expect(fmt('*sc, inc* x6')).toBe('(sc, inc) x6');
    expect(fmt('6 x (sc, inc)')).toBe('(sc, inc) x6');
    expect(fmt('sc in next 3 st')).toBe('3 sc');
    expect(fmt('3 sc in next st')).toBe('3 sc in next st');
    expect(fmt('2 sc in next st')).toBe('inc');
    expect(fmt('sc2tog')).toBe('dec');
    expect(fmt('sc3tog')).toBe('sc3tog');
    expect(fmt('invdec x4')).toBe('dec x4');
    expect(fmt('ch 4')).toBe('ch 4');
    expect(fmt('4 ch')).toBe('ch 4');
    expect(fmt('slst to join')).toBe('slst to join');
    expect(fmt('BLO sc around')).toBe('sc around in BLO');
    expect(fmt('(sc, inc) around')).toBe('(sc, inc) around');
    expect(fmt('dec around')).toBe('dec around');
  });

  it('giro di unione', () => {
    expect(fmt('ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch')).toBe(
      'ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch',
    );
    expect(fmt('ch 4, sc around leg 1, sc in each ch, sc around leg 2, sc in the other side of the ch')).toBe(
      'ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch',
    );
  });

  it('conteggio dichiarato: giusto sparisce, sbagliato resta e dà errore', () => {
    const { out } = typeLines(['R1: 6 sc in ring (6)', 'R2: inc x6 (13)']);
    expect(out).toEqual(['R1: 6 sc in ring', 'R2: inc x6 (13)']);
    expect(problems('R1: 6 sc in ring\nR2: inc x6 (13)').map((p) => p.code)).toEqual(['statedMismatch']);
  });

  it('numerazione: avviso se il numero scritto non corrisponde', () => {
    const { out, notices } = typeLines(['R1: 6 sc', 'R3: inc x6']);
    expect(out[1]).toBe('R2: inc x6');
    expect(notices).toEqual([{ kind: 'renumbered', typed: 'R3', actual: 'R2' }]);
  });
});

describe('lingue', () => {
  const LINES = ['R1: 6sc', 'R2: inc x6', 'R3: (sc, inc) x6', 'R4-6: 18 sc', 'R7: (sc, dec) x6', 'R8: sc around'];
  it('cambiare lingua traduce lo schema già scritto', () => {
    const { piece } = typeLines(LINES, 'en');
    const ev = evaluatePiece(piece);
    const show = (lang: Lang) => piece.lines.filter((l): l is RoundLine => l.type === 'round').map((l) => roundLineText(l, ev.lines[l.id].from, lang));
    expect(show('it')).toEqual(["G1: 6 mb nell'anello", 'G2: aum x6', 'G3: (mb, aum) x6', 'G4-6: 18 mb', 'G7: (mb, dim) x6', 'G8: mb in ogni punto']);
    expect(show('es')).toEqual(['V1: 6 pb en el anillo', 'V2: aum x6', 'V3: (pb, aum) x6', 'V4-6: 18 pb', 'V7: (pb, dism) x6', 'V8: pb en cada punto']);
  });

  it('il testo prodotto in ogni lingua si rilegge identico', () => {
    const samples = [
      '6 sc in ring', 'inc x6', '(sc, inc) x6', '18 sc', 'sc around', '(9 sc, dec) x4', 'ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch',
      '3 sc in next st', 'sc3tog x2', 'hdc inc', '(2 hdc in next st) x3', '18 sc in BLO', 'sk 2', 'slst to join', 'turn', 'sc in 2nd ch from hook, 13 sc',
      '5 hdc', '4 dc', '2 slst', '(3 sc, ch 3, sk 3) x2',
    ];
    for (const s of samples) {
      const ir = parseRound(s).ir!;
      expect(ir, s).not.toBeNull();
      for (const lang of ['it', 'es', 'en'] as Lang[]) {
        const text = formatInstrs(ir, lang);
        const back = parseRound(text);
        expect(back.errors, `${lang}: ${text}`).toEqual([]);
        expect(back.ir, `${lang}: ${text}`).toEqual(ir);
      }
    }
  });
});

describe('errori', () => {
  it('troppi punti: "il giro usa 20 punti ma ne hai 18"', () => {
    const ps = problems('R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x6\nR4: 20 sc');
    expect(ps).toHaveLength(1);
    expect(problemMessage(ps[0], 'it')).toBe('Il giro usa 20 punti ma ne hai 18');
    expect(problemWithRound(ps[0], 'it')).toBe('G4 · Il giro usa 20 punti ma ne hai 18');
  });

  it('punti non lavorati', () => {
    const ps = problems('R1: 6 sc\nR2: inc x6\nR3: (sc, inc) x5');
    expect(ps.map((p) => p.code)).toEqual(['underflow']);
    expect(problemMessage(ps[0], 'it')).toBe('Il giro usa 10 punti ma ne hai 12: 2 restano non lavorati');
  });

  it('il problema punta alla riga e al giro giusti', () => {
    const piece = pieceFromText('R1: 6 sc\nR2: inc x6\nR3-5: 18 sc');
    const ev = evaluatePiece(piece);
    expect(ev.problems).toHaveLength(1);
    expect(ev.problems[0].lineId).toBe(piece.lines[2].id);
    expect(ev.problems[0].round).toBe(3);
  });

  it('testo non capito', () => {
    const ps = problems('R1: 6 sc\nR2: inc x6 banana');
    expect(ps.map((p) => p.code)).toEqual(['parse']);
    expect(problemMessage(ps[0], 'it')).toContain('banana');
  });

  it('un giro non capito non provoca errori a cascata', () => {
    const ps = problems('R1: 6 sc\nR2: blah\nR3: sc around\nR4: 18 sc\nR5: 18 sc');
    expect(ps.map((p) => p.code)).toEqual(['parse']);
  });

  it('primo giro dell\'anello con aumenti', () => {
    expect(problems('R1: inc x6').map((p) => p.code)).toContain('firstRoundRing');
  });

  it('parte inesistente o già unita', () => {
    expect(problems('Part 1\nR1: 6 sc\nR2: sc around part 3').map((p) => p.code)).toContain('partUnknown');
    const t = 'Part 1\nR1: 6 sc\nPart 2\nR1: 6 sc\nR2: sc around part 1, sc around part 2\nR3: sc around part 1';
    expect(problems(t).map((p) => p.code)).toContain('partJoined');
  });

  it('catenella mancante', () => {
    const t = 'Part 1\nR1: 6 sc\nPart 2\nR1: 6 sc\nR2: sc around part 1, sc in each ch, sc around part 2';
    expect(problems(t).map((p) => p.code)).toContain('chainMissing');
  });

  it('"dec around" con numero dispari di punti', () => {
    const ps = problems('R1: 6 sc\nR2: (sc, inc) x3\nR3: dec around');
    expect(ps.map((p) => p.code)).toEqual(['restIndivisible']);
  });
});

describe('inizi diversi', () => {
  it('catenella in righe', () => {
    expect(countList('ch 15\nRow 1: sc in 2nd ch from hook, sc across\nRow 2: ch 1, turn, 14 sc')).toEqual([14, 14]);
  });
  it('catenella chiusa in tondo', () => {
    expect(countList('ch 20, join with slst\nR1: sc around\nR2: 20 sc')).toEqual([20, 20]);
  });
  it('ovale', () => {
    expect(countList('oval on ch 6\nR1: sc in 2nd ch from hook, 3 sc, 3 sc in last ch, 3 sc, 2 sc in last st\nR2: inc, 3 sc, inc x3, 3 sc, inc x2')).toEqual([12, 18]);
    expect(problems('oval on ch 6\nR1: inc, 3 sc, 4 sc in next st, 3 sc, inc')).toEqual([]);
  });
  it('asola con catenella contata', () => {
    expect(countList('R1: 6 sc\nR2: inc x6\nR3: 3 sc, ch 3, sk 3, 6 sc')).toEqual([6, 12, 12]);
  });
});

describe('modelli', () => {
  const evalT = (k: 'sphere' | 'cylinder' | 'disc', s: 'S' | 'M' | 'L') => {
    const ev = evaluatePiece({ lines: templateLines(k, s) });
    return { counts: ev.rounds.map((r) => r.count), problems: ev.problems };
  };
  it('sfera M = palla 6..24..6', () => {
    expect(evalT('sphere', 'M')).toEqual({ counts: [6, 12, 18, 24, 24, 24, 18, 12, 6], problems: [] });
  });
  it('tutti i modelli senza problemi', () => {
    for (const k of ['sphere', 'cylinder', 'disc'] as const) for (const s of ['S', 'M', 'L'] as const) expect(evalT(k, s).problems, `${k} ${s}`).toEqual([]);
    expect(evalT('disc', 'L').counts).toEqual([6, 12, 18, 24, 30, 36, 42, 48]);
  });
});
