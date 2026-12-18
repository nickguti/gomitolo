import { describe, expect, it } from 'vitest';
import { evaluatePiece } from '../evaluate';
import { counts, countList, pieceFromText, problems } from './helpers';

const LEGS = `
Part 1
R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4-6: 18 sc
Part 2
R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4-6: 18 sc
R7: ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch
R8-10: sc around
R11: (9 sc, dec) x4
R12: (8 sc, dec) x4
`;

describe('test di accettazione: due gambe unite', () => {
  it('conteggi esatti', () => {
    expect(counts(LEGS)).toEqual([
      { label: '1:R1', count: 6 }, { label: '1:R2', count: 12 }, { label: '1:R3', count: 18 },
      { label: '1:R4', count: 18 }, { label: '1:R5', count: 18 }, { label: '1:R6', count: 18 },
      { label: '2:R1', count: 6 }, { label: '2:R2', count: 12 }, { label: '2:R3', count: 18 },
      { label: '2:R4', count: 18 }, { label: '2:R5', count: 18 }, { label: '2:R6', count: 18 },
      { label: '1 + 2:R7', count: 44 },
      { label: '1 + 2:R8', count: 44 }, { label: '1 + 2:R9', count: 44 }, { label: '1 + 2:R10', count: 44 },
      { label: '1 + 2:R11', count: 40 }, { label: '1 + 2:R12', count: 36 },
    ]);
  });

  it('nessun problema', () => {
    expect(problems(LEGS)).toEqual([]);
  });

  it('accetta "leg 1" / "leg 2" e le abbreviazioni italiane e spagnole', () => {
    const it_ = LEGS.replace('part 1, sc in each ch', 'leg 1, sc in each ch').replace('around part 2', 'around leg 2');
    expect(countList(it_)[12]).toBe(44);
    const ita = `Parte 1
G1: 6mb
G2: 6aum
G3: (mb, aum) x6
G4-6: 18 mb
Parte 2
G1: 6 mb nell'anello
G2: aum x6
G3: (mb, aum) x6
G4-6: 18 mb
G7: 4 cat, mb attorno alla gamba 1, mb in ogni cat, mb attorno alla gamba 2, mb sull'altro lato della catenella
G8-10: mb in ogni punto
G11: (9 mb, dim) x4
G12: (8 mb, dim) x4`;
    expect(countList(ita)).toEqual([6, 12, 18, 18, 18, 18, 6, 12, 18, 18, 18, 18, 44, 44, 44, 44, 40, 36]);
    expect(problems(ita)).toEqual([]);
    const esp = `Parte 1
V1: 6 pb en el anillo
V2: aum x6
V3: (pb, aum) x6
V4-6: 18 pb
Parte 2
V1: 6pb
V2: 6 aum
V3: (pb, aum) 6 veces
V4-6: 18 pb
V7: 4 cad, pb alrededor de la pierna 1, pb en cada cad, pb alrededor de la pierna 2, pb en el otro lado de la cadeneta
V8-10: pb alrededor
V11: (9 pb, dism) x4
V12: (8 pb, dism) x4`;
    expect(countList(esp)).toEqual([6, 12, 18, 18, 18, 18, 6, 12, 18, 18, 18, 18, 44, 44, 44, 44, 40, 36]);
    expect(problems(esp)).toEqual([]);
  });

  it('grafo: la catenella a ponte è usata su entrambi i lati e non è contata', () => {
    const ev = evaluatePiece(pieceFromText(LEGS));
    const r7 = ev.rounds.find((r) => r.round === 7)!;
    const st = r7.stitchIds.map((id) => ev.stitches[id]);
    const bridge = st.filter((s) => s.bridge);
    expect(bridge).toHaveLength(4);
    const intoChain = st.filter((s) => s.parents.some((p) => bridge.some((b) => b.id === p.id)));
    expect(intoChain).toHaveLength(8);
    expect(intoChain.filter((s) => s.parents[0].side === 'a')).toHaveLength(4);
    expect(intoChain.filter((s) => s.parents[0].side === 'b')).toHaveLength(4);
    // ogni punto di R6 di entrambe le parti è lavorato esattamente una volta
    const r6 = ev.rounds.filter((r) => r.round === 6).flatMap((r) => r.stitchIds);
    const usage = new Map<number, number>();
    for (const s of st) for (const p of s.parents) usage.set(p.id, (usage.get(p.id) ?? 0) + 1);
    for (const id of r6) expect(usage.get(id)).toBe(1);
  });
});

describe('controlli di forma', () => {
  it('palla 6, 12, 18, 24, 24, 24, 18, 12, 6', () => {
    const text = `R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4: (2 sc, inc) x6
R5-6: 24 sc
R7: (2 sc, dec) x6
R8: (sc, dec) x6
R9: dec x6`;
    expect(countList(text)).toEqual([6, 12, 18, 24, 24, 24, 18, 12, 6]);
    expect(problems(text)).toEqual([]);
  });

  it('disco: soli aumenti di 6 a giro', () => {
    const text = `R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4: (2 sc, inc) x6
R5: (3 sc, inc) x6
R6: (4 sc, inc) x6`;
    expect(countList(text)).toEqual([6, 12, 18, 24, 30, 36]);
  });
});
