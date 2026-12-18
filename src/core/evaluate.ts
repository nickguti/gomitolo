// Valuta un pezzo: espande lo schema in un grafo di punti, conta i punti di ogni giro
// e raccoglie i problemi. È l'unica fonte di verità per conteggi ed errori.

import type {
  Base, Instr, LineInfo, PieceEval, Problem, RoundLine, RoundResult, Slot, SrcLabel, StartSpec, Stitch, WorkInstr,
} from './types';

const MAX_STITCHES = 20000;

interface PartState {
  key: string; // "1", "2", "1+2"
  name: string; // nome mostrato
  numbers: number[]; // numeri delle parti originali contenute
  start: StartSpec;
  slots: Slot[] | null; // giro su cui lavorare il prossimo (null = sconosciuto)
  foundation: number[]; // id della catenella di base, in ordine di lavorazione
  nextRound: number;
  rows: boolean; // lavorazione in righe (si gira a ogni riga)
  mergedInto?: string;
  yarnLast: number | null;
  ovalA?: number; // ovale: quanti posti ha il lato A (il resto è il lato B)
}

type SrcKey = string; // "part:<key>" | "ring" | "chA" | "chB"

interface Seg {
  kind: 'work' | 'ch' | 'skip';
  w?: WorkInstr;
  n: number | 'rest';
  src: SrcKey;
  srcPart?: number; // numero della parte citata (per i messaggi)
  repBody?: Seg[]; // ripetizione "per tutto il giro"
  leading?: boolean; // catenella iniziale (o finale prima di "gira"): non contata
}

export function defaultStart(): StartSpec { return { type: 'ring' }; }

export function evaluatePiece(piece: { lines: import('./types').Line[] } & Partial<import('./types').Piece>): PieceEval {
  const stitches: Stitch[] = [];
  const rounds: RoundResult[] = [];
  const problems: Problem[] = [];
  const lines: Record<string, LineInfo> = {};
  const parts = new Map<string, PartState>();
  const byNumber = new Map<number, string>(); // numero parte originale → chiave attuale
  let partCount = 0;
  let current: PartState | null = null;
  let tooBig = false;

  const newStitch = (s: Omit<Stitch, 'id' | 'prev'>, yarnOf: PartState): Stitch => {
    const st: Stitch = { ...s, id: stitches.length, prev: yarnOf.yarnLast };
    stitches.push(st);
    yarnOf.yarnLast = st.id;
    return st;
  };

  const openPart = (name: string | undefined, start: StartSpec) => {
    partCount++;
    const key = String(partCount);
    const ps: PartState = {
      key, name: name?.trim() || key, numbers: [partCount], start, slots: null, foundation: [],
      nextRound: 1, rows: start.type === 'chain' && !start.joined, yarnLast: null,
    };
    if (start.type === 'ring') ps.slots = [];
    if (start.type === 'chain' || start.type === 'oval') {
      const n = Math.max(1, Math.min(start.count, 2000));
      for (let i = 0; i < n; i++) {
        const s = newStitch({ kind: 'ch', partKey: key, round: 0, lineId: null, index: i, parents: [], foundation: true }, ps);
        ps.foundation.push(s.id);
      }
    }
    parts.set(key, ps);
    byNumber.set(partCount, key);
    current = ps;
  };

  /** Slot del primo giro per catenelle e ovali. */
  const firstSlots = (ps: PartState, fromHook: number | undefined, lineId: string, round: number): Slot[] | null => {
    const f = ps.foundation; // f[0] = primo punto fatto, f[N-1] = vicino all'uncinetto
    const N = f.length;
    if (ps.start.type === 'ring') return null;
    if (ps.start.type === 'chain' && ps.start.joined) {
      if (fromHook !== undefined) problems.push({ lineId, round, severity: 'warning', code: 'hookIgnored', params: {} });
      return f.map((id) => ({ id }));
    }
    const skip = Math.max(1, fromHook ?? 2) - 1;
    const usable = f.slice(0, Math.max(0, N - skip)).reverse(); // dall'uncinetto verso l'inizio
    if (ps.start.type === 'chain') return usable.map((id) => ({ id }));
    // ovale: lato A dall'uncinetto fino all'ultima, poi lato B a ritroso (l'ultima è condivisa)
    if (usable.length === 0) return [];
    const a = usable.map((id) => ({ id, side: 'a' as const }));
    const b = usable.slice(0, -1).reverse().map((id) => ({ id, side: 'b' as const }));
    ps.ovalA = a.length;
    return [...a, ...b];
  };

  const srcLabelOf = (key: SrcKey, joinRound = false): SrcLabel => {
    if (key === 'chA') return { kind: 'chain', side: 'a' };
    if (key === 'chB') return { kind: 'chain', side: 'b' };
    if (key.startsWith('part:')) {
      const pk = key.slice(5);
      if (current && pk === current.key && !joinRound) return { kind: 'prev' };
      return { kind: 'part', name: parts.get(pk)?.name ?? pk };
    }
    return { kind: 'prev' };
  };

  const evalRound = (line: RoundLine, roundNo: number, isFirst: boolean): number | null => {
    const ps = current!;
    const lineId = line.id;
    const P = (p: Omit<Problem, 'lineId' | 'round'>) => problems.push({ lineId, round: roundNo, ...p });
    const ir = line.ir!;

    // --- 1. appiattisci in segmenti con sorgente risolta
    let lastExplicit: SrcKey | null = null;
    let sawWork = false;
    const resolve = (w: WorkInstr): { key: SrcKey; part?: number } => {
      const s = w.src;
      if (!s) return { key: lastExplicit ?? `part:${ps.key}` };
      if (s.kind === 'prev') return { key: (lastExplicit = `part:${ps.key}`) };
      if (s.kind === 'ring') return { key: 'ring' };
      if (s.kind === 'chain') return { key: (lastExplicit = s.side === 'a' ? 'chA' : 'chB') };
      const pk = byNumber.get(s.part);
      if (!pk) { P({ severity: 'error', code: 'partUnknown', params: { part: s.part } }); return { key: 'invalid', part: s.part }; }
      const target = parts.get(pk)!;
      if (target.mergedInto) {
        P({ severity: 'error', code: 'partJoined', params: { part: target.name } });
        return { key: 'invalid', part: s.part };
      }
      lastExplicit = `part:${pk}`;
      return { key: lastExplicit, part: s.part };
    };

    const flatten = (instrs: Instr[], inRep: boolean): Seg[] => {
      const out: Seg[] = [];
      for (let xi = 0; xi < instrs.length; xi++) {
        const x = instrs[xi];
        if (x.t === 'mark') continue;
        if (x.t === 'ch') {
          const nx = instrs[xi + 1];
          // catenella per girare: all'inizio (se non segue "salta") o subito prima di "gira"
          const leadingCh = !sawWork && !inRep && nx?.t !== 'skip';
          const turnTail = !inRep && nx?.t === 'mark' && nx.what === 'turn';
          out.push({ kind: 'ch', n: x.n, src: '', leading: leadingCh || turnTail });
          continue;
        }
        if (x.t === 'skip') { sawWork = true; out.push({ kind: 'skip', n: x.n, src: lastExplicit ?? `part:${ps.key}` }); continue; }
        if (x.t === 'work') {
          sawWork = true;
          let w = x;
          // primo giro di un anello magico: "6 sc" = "6 sc in ring"
          if (isFirst && ps.start.type === 'ring' && !w.src && w.take === 1 && w.make === 1) w = { ...w, src: { kind: 'ring' }, take: 0 };
          if (isFirst && ps.start.type === 'ring' && !w.src && w.take > 0) P({ severity: 'error', code: 'firstRoundRing', params: {} });
          if (w.src?.kind === 'ring') {
            if (ps.start.type !== 'ring') P({ severity: 'error', code: 'ringWrongStart', params: {} });
            else if (!isFirst) P({ severity: 'error', code: 'ringNotFirst', params: {} });
          }
          const r = resolve(w);
          if (w.n === 'rest' && inRep) P({ severity: 'error', code: 'nestedRest', params: {} });
          out.push({ kind: 'work', w, n: inRep && w.n === 'rest' ? 1 : w.n, src: r.key, srcPart: r.part });
          continue;
        }
        // ripetizione
        if (x.times === 'rest') {
          const body = flatten(x.body, true);
          out.push({ kind: 'work', n: 'rest', src: body.find((s) => s.kind !== 'ch')?.src ?? `part:${ps.key}`, repBody: body });
        } else {
          const body = flatten(x.body, inRep);
          for (let i = 0; i < x.times; i++) out.push(...body);
          if (out.length > MAX_STITCHES) { tooBig = true; return out; }
        }
      }
      return out;
    };
    const segs = flatten(ir, false);
    if (tooBig) { P({ severity: 'error', code: 'tooBig', params: {} }); return null; }

    // --- 2. disponibilità delle sorgenti
    const fromHook = isFirst ? (ir.find((x) => x.t === 'work') as WorkInstr | undefined)?.fromHook : undefined;
    if (!isFirst && segs.some((s) => s.w?.fromHook !== undefined)) P({ severity: 'warning', code: 'hookIgnored', params: {} });
    if (isFirst && ps.start.type !== 'ring' && ps.slots === null) ps.slots = firstSlots(ps, fromHook, lineId, roundNo);

    // catenella a ponte: l'ultima catenella che precede il primo uso di chA/chB
    const firstChainUse = segs.findIndex((s) => s.src === 'chA' || s.src === 'chB' || s.repBody?.some((b) => b.src === 'chA' || b.src === 'chB'));
    let bridgeSegIdx = -1;
    if (firstChainUse >= 0) {
      for (let i = firstChainUse - 1; i >= 0; i--) if (segs[i].kind === 'ch') { bridgeSegIdx = i; break; }
    }
    // primo giro su catenella di base / ovale: "in each ch" e "other side" sono la catenella di base
    let ovalSplit = false;
    if (firstChainUse >= 0 && bridgeSegIdx < 0 && isFirst && ps.start.type !== 'ring') {
      const isChainKey = (k: SrcKey) => k === 'chA' || k === 'chB';
      const all = segs.flatMap((s) => [s, ...(s.repBody ?? [])]);
      if (ps.start.type === 'oval') {
        ovalSplit = true;
        let seenSide = false;
        for (const s of all) {
          if (isChainKey(s.src)) { seenSide = true; s.src = s.src === 'chA' ? 'oA' : 'oB'; }
          else if (!seenSide && s.src === `part:${ps.key}`) s.src = 'oA';
        }
      } else {
        for (const s of all) if (isChainKey(s.src)) s.src = `part:${ps.key}`;
      }
    } else if (firstChainUse >= 0 && bridgeSegIdx < 0) {
      P({ severity: 'error', code: 'chainMissing', params: {} });
    }
    const bridgeLen = bridgeSegIdx >= 0 ? (segs[bridgeSegIdx].n as number) : 0;
    const joinRound = segs.some((s) => s.src.startsWith('part:') && s.src.slice(5) !== ps.key);

    const avail = (key: SrcKey): number | null => {
      if (key === 'ring') return Infinity;
      if (key === 'chA' || key === 'chB') return bridgeLen;
      if (key === 'invalid') return null;
      if (key === 'oA' || key === 'oB') {
        const n = ps.slots?.length ?? 0;
        return key === 'oA' ? ps.ovalA ?? n : n - (ps.ovalA ?? n);
      }
      const pk = key.slice(5);
      const st = parts.get(pk);
      return st?.slots ? st.slots.length : null;
    };

    const segTake = (s: Seg): number => (s.kind === 'skip' ? 1 : s.w ? s.w.take : 0);
    const fixed = new Map<SrcKey, number>();
    const addFixed = (k: SrcKey, v: number) => fixed.set(k, (fixed.get(k) ?? 0) + v);
    for (const s of segs) if (s.kind !== 'ch' && s.n !== 'rest') addFixed(s.src, (s.n as number) * segTake(s));

    // --- 3. risolvi i "per tutto il giro"
    let unknown = false;
    const restSeen = new Set<SrcKey>();
    const indivisible = new Set<SrcKey>();
    for (const s of segs) {
      if (s.n !== 'rest') continue;
      if (restSeen.has(s.src)) { P({ severity: 'error', code: 'multiRest', params: {} }); s.n = 0; continue; }
      restSeen.add(s.src);
      const a = avail(s.src);
      if (s.src === 'ring') { P({ severity: 'error', code: 'restNoSource', params: {} }); s.n = 0; continue; }
      if (a === null) { unknown = true; s.n = 0; continue; }
      const remaining = a - (fixed.get(s.src) ?? 0);
      const unit = s.repBody ? s.repBody.reduce((acc, b) => acc + (b.kind === 'ch' ? 0 : (b.n as number) * segTake(b)), 0) : segTake(s);
      if (unit <= 0) { P({ severity: 'error', code: 'restNoSource', params: {} }); s.n = 0; continue; }
      if (remaining <= 0) { s.n = 0; continue; } // l'eccesso viene segnalato dal controllo successivo
      const times = Math.floor(remaining / unit);
      if (remaining % unit !== 0) {
        P({ severity: 'error', code: 'restIndivisible', params: { rest: remaining, unit, src: srcLabelOf(s.src, joinRound) } });
        indivisible.add(s.src);
      }
      s.n = times;
      addFixed(s.src, times * unit);
    }

    let total = 0;
    for (const s of segs) total += (s.n as number) * (s.kind === 'ch' ? 1 : s.repBody ? s.repBody.reduce((a, b) => a + (b.n as number) * (b.w?.make ?? 1), 0) : s.w?.make ?? 0);
    if (stitches.length + total > MAX_STITCHES) { tooBig = true; P({ severity: 'error', code: 'tooBig', params: {} }); return null; }

    // --- 4. produci i punti
    const cursor = new Map<SrcKey, number>();
    const used = new Map<SrcKey, number>();
    let bridgeIds: number[] = [];
    const produced: Stitch[] = [];
    const chainKinds = new Map<number, 'leading' | 'bridge' | 'counted'>(); // id → tipo
    const takeSlots = (key: SrcKey, k: number): Slot[] => {
      used.set(key, (used.get(key) ?? 0) + k);
      if (key === 'ring' || key === 'invalid') return [];
      let list: Slot[] | null = null;
      if (key === 'chA') list = [...bridgeIds].reverse().map((id) => ({ id, side: 'a' as const }));
      else if (key === 'chB') list = bridgeIds.map((id) => ({ id, side: 'b' as const }));
      else if (key === 'oA') list = ps.slots?.slice(0, ps.ovalA) ?? null;
      else if (key === 'oB') list = ps.slots?.slice(ps.ovalA) ?? null;
      else list = parts.get(key.slice(5))?.slots ?? null;
      const c = cursor.get(key) ?? 0;
      cursor.set(key, c + k);
      if (!list) return [];
      return list.slice(c, c + k);
    };

    const runSeg = (s: Seg, segIndex: number) => {
      const times = s.n as number;
      if (s.kind === 'ch') {
        const ids: number[] = [];
        for (let i = 0; i < times; i++) {
          const st = newStitch({ kind: 'ch', partKey: ps.key, round: roundNo, lineId, index: -1, parents: [] }, ps);
          produced.push(st);
          ids.push(st.id);
          chainKinds.set(st.id, segIndex === bridgeSegIdx ? 'bridge' : s.leading ? 'leading' : 'counted');
        }
        if (segIndex === bridgeSegIdx) bridgeIds = ids;
        return;
      }
      if (s.kind === 'skip') { takeSlots(s.src, times); return; }
      if (s.repBody) {
        for (let r = 0; r < times; r++) s.repBody.forEach((b) => runSeg({ ...b, n: b.n === 'rest' ? 1 : b.n }, -1));
        return;
      }
      const w = s.w!;
      for (let r = 0; r < times; r++) {
        const parents = takeSlots(s.src, w.take);
        for (let m = 0; m < w.make; m++) {
          const st = newStitch({
            kind: w.st as Base, partKey: ps.key, round: roundNo, lineId, index: 0, parents,
            ...(s.src === 'ring' ? { inRing: true } : {}),
            ...(w.loop ? { loop: w.loop } : {}),
          }, ps);
          produced.push(st);
        }
      }
    };
    segs.forEach((s, i) => runSeg(s, i));

    // --- 5. controlli di consumo
    const checkKeys = new Set<SrcKey>([...used.keys(), ovalSplit ? 'oA' : `part:${ps.key}`]);
    if (ovalSplit) checkKeys.add('oB');
    if (bridgeIds.length) { checkKeys.add('chA'); checkKeys.add('chB'); }
    for (const key of checkKeys) {
      if (key === 'ring' || key === 'invalid') continue;
      const a = avail(key);
      if (a === null) continue;
      const u = used.get(key) ?? 0;
      if (isFirst && ps.start.type === 'ring' && key === `part:${ps.key}` && u === 0) continue;
      const label: SrcLabel = key === 'oA' || key === 'oB' ? { kind: 'prev' } : srcLabelOf(key, joinRound);
      if (u > a) P({ severity: 'error', code: 'overflow', params: { used: u, have: a, src: label } });
      else if (u < a && !indivisible.has(key)) P({ severity: 'error', code: 'underflow', params: { used: u, have: a, src: label } });
    }

    // --- 6. classifica catenelle e conta
    const counted: Stitch[] = [];
    for (const st of produced) {
      const ck = chainKinds.get(st.id);
      if (ck === 'bridge') { st.bridge = true; st.index = -1; continue; }
      if (ck === 'leading' && produced.some((p) => !chainKinds.has(p.id))) { st.turning = true; st.index = -1; continue; }
      st.index = counted.length;
      counted.push(st);
    }
    if (counted.length === 0 && !unknown) P({ severity: 'error', code: 'emptyRound', params: {} });

    // --- 7. aggiorna lo stato: unione di parti?
    const joinedKeys = [...used.keys()]
      .filter((k) => k.startsWith('part:') && k.slice(5) !== ps.key)
      .map((k) => k.slice(5));
    let target = ps;
    if (joinedKeys.length) {
      const involved = [ps, ...joinedKeys.map((k) => parts.get(k)!)].sort((a, b) => a.numbers[0] - b.numbers[0]);
      const numbers = involved.flatMap((p) => p.numbers).sort((a, b) => a - b);
      const key = numbers.join('+');
      target = {
        key, name: involved.map((p) => p.name).join(' + '), numbers, start: ps.start, slots: null, foundation: [],
        nextRound: Math.max(...involved.map((p) => p.nextRound)), rows: false, yarnLast: ps.yarnLast,
      };
      for (const p of involved) p.mergedInto = key;
      parts.set(key, target);
      current = target;
      for (const st of produced) st.partKey = key;
    }
    const slots: Slot[] = counted.map((s) => ({ id: s.id }));
    target.slots = unknown ? null : target.rows ? slots.reverse() : slots;

    rounds.push({ lineId, round: roundNo, partKey: target.key, partName: target.name, count: unknown ? null : counted.length, stitchIds: produced.map((s) => s.id), rows: ps.rows, start: ps.start.type });
    return unknown ? null : counted.length;
  };

  const ls = piece.lines;
  if (ls.length === 0 || ls[0].type !== 'part') openPart(undefined, defaultStart());

  for (const line of ls) {
    if (tooBig) break;
    if (line.type === 'note') continue;
    if (line.type === 'part') { openPart(line.name, line.start); continue; }
    const ps = current!;
    const from = ps.nextRound;
    const span = Math.max(1, Math.min(line.span || 1, 500));
    const info: LineInfo = { keyId: line.origin?.id ?? line.id, keyOffset: line.origin?.offset ?? 0, partKey: ps.key, partName: ps.name, from, to: from + span - 1, counts: [] };
    lines[line.id] = info;
    // riga appena aggiunta e ancora vuota: mostra il numero ma non conta e non dà errori
    if ((!line.ir || line.ir.length === 0) && !line.raw.trim()) continue;
    if (!line.ir) {
      problems.push({ lineId: line.id, round: from, severity: 'error', code: 'parse', params: { text: (line.parseErrors ?? []).join(', ') || line.raw } });
      ps.slots = null;
      ps.nextRound += span;
      for (let k = 0; k < span; k++) {
        info.counts.push(null);
        rounds.push({ lineId: line.id, round: from + k, partKey: ps.key, partName: ps.name, count: null, stitchIds: [], rows: ps.rows, start: ps.start.type });
      }
      continue;
    }
    {
      const refs = partRefs(line.ir);
      let maxNext = ps.nextRound;
      for (const n of refs) {
        const pk = byNumber.get(n);
        const pt = pk ? parts.get(pk) : undefined;
        if (pt && !pt.mergedInto) maxNext = Math.max(maxNext, pt.nextRound);
      }
      if (maxNext !== ps.nextRound) {
        ps.nextRound = maxNext;
        info.from = maxNext;
        info.to = maxNext + span - 1;
      }
    }
    for (let k = 0; k < span; k++) {
      const p = current!;
      const roundNo = p.nextRound;
      const isFirst = roundNo === 1 && p.numbers.length === 1;
      p.nextRound++;
      const c = evalRound(line, roundNo, isFirst);
      info.counts.push(c);
      if (tooBig) break;
    }
    const last = current!;
    info.partKey = last.key;
    info.partName = last.name;
    const lastCount = info.counts[info.counts.length - 1];
    if (line.stated != null && lastCount != null && lastCount !== line.stated) {
      problems.push({ lineId: line.id, round: info.to, severity: 'error', code: 'statedMismatch', params: { stated: line.stated, actual: lastCount } });
    }
  }

  return { stitches, rounds, problems, lines };
}

/** Numeri delle parti citate in un giro ("around part 1"). */
function partRefs(ir: Instr[]): number[] {
  const out: number[] = [];
  for (const x of ir) {
    if (x.t === 'work' && x.src?.kind === 'part') out.push(x.src.part);
    else if (x.t === 'rep') out.push(...partRefs(x.body));
  }
  return out;
}
