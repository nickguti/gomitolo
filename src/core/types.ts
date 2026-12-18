// Rappresentazione interna unica dello schema, indipendente dalla lingua.

export type Lang = 'it' | 'es' | 'en';

/** Punto base (altezza: slst 0.5, sc 1, hdc 1.5, dc 2). */
export type Base = 'sc' | 'hdc' | 'dc' | 'slst';

/** Da dove si prendono i punti su cui lavorare. */
export type Src =
  | { kind: 'prev' } // giro precedente della parte corrente
  | { kind: 'ring' } // anello magico
  | { kind: 'part'; part: number } // ultimo giro della parte N (1-based)
  | { kind: 'chain'; side: 'a' | 'b' }; // catenella a ponte di questo giro: lato A o lato opposto B

/**
 * Lavoro elementare ripetuto `n` volte: ogni volta prende `take` punti dalla sorgente
 * e ne crea `make`. sc: 1→1, inc: 1→2, "3 sc nello stesso punto": 1→3, dec: 2→1, ring: 0→1.
 */
export interface WorkInstr {
  t: 'work';
  st: Base;
  take: number;
  make: number;
  n: number | 'rest'; // 'rest' = "in ogni punto" / "around": riempie quello che resta
  src?: Src; // undefined = implicito (giro precedente, o ultima sorgente esplicita del giro)
  loop?: 'blo' | 'flo';
  fromHook?: number; // "nella 2a cat dall'uncinetto"
}
export interface ChainInstr { t: 'ch'; n: number }
export interface SkipInstr { t: 'skip'; n: number }
export interface RepeatInstr { t: 'rep'; body: Instr[]; times: number | 'rest' }
export interface MarkInstr { t: 'mark'; what: 'join' | 'turn' | 'fo' }
export type Instr = WorkInstr | ChainInstr | SkipInstr | RepeatInstr | MarkInstr;

export type StartSpec =
  | { type: 'ring' }
  | { type: 'chain'; count: number; joined: boolean } // joined = chiusa in tondo, altrimenti in righe
  | { type: 'oval'; count: number };

/** Colori dei punti: chiave "giro-nella-riga:posizione-nel-giro" (o "posizione" per la catenella di base) → #rrggbb. */
export type StitchColors = Record<string, string>;

export interface PartLine {
  id: string;
  type: 'part';
  name?: string;
  start: StartSpec;
  colors?: StitchColors; // catenella di base (chiave = posizione)
}
export interface RoundLine {
  id: string;
  type: 'round';
  span: number; // quanti giri copre la riga (R4-6 → 3)
  ir: Instr[] | null; // null = testo non interpretabile (resta `raw`)
  raw: string; // testo originale scritto dall'utente
  stated?: number; // conteggio dichiarato "(18)"
  comment?: string; // commento libero tra parentesi
  parseErrors?: string[]; // parole non capite
  colors?: StitchColors; // chiave "k:i" = giro k della riga (0 = il primo), punto i del giro
  /** riga nata dividendo un'altra (colori): id e giro d'origine, per non far ripartire la forma 3D */
  origin?: { id: string; offset: number };
}
export interface NoteLine {
  id: string;
  type: 'note';
  text: string;
  mark?: 'join' | 'turn' | 'fo'; // nota che è solo "taglia il filo" ecc.: si traduce
}
export type Line = PartLine | RoundLine | NoteLine;

export interface Piece { id: string; name: string; visible: boolean; lines: Line[] }

export interface Project {
  version: 1;
  id: string;
  name: string;
  lang: Lang;
  pieces: Piece[];
  createdAt: number;
  updatedAt: number;
}

// ---- Risultato della valutazione: grafo dei punti ----

export interface Slot { id: number; side?: 'a' | 'b' } // id -1 = anello

export interface Stitch {
  id: number;
  kind: Base | 'ch';
  partKey: string;
  round: number; // numero di giro visualizzato (0 = catenella di base)
  lineId: string | null;
  index: number; // posizione nel giro tra i punti contati, -1 se non contato
  parents: Slot[]; // punti (del giro sotto) in cui è lavorato
  prev: number | null; // punto precedente lungo il filo
  inRing?: boolean;
  foundation?: boolean;
  bridge?: boolean; // catenella lavorata nello stesso giro (ponte)
  turning?: boolean; // catenella iniziale non contata
  loop?: 'blo' | 'flo';
}

export type ProblemCode =
  | 'parse'
  | 'overflow'
  | 'underflow'
  | 'restIndivisible'
  | 'multiRest'
  | 'restNoSource'
  | 'ringNotFirst'
  | 'ringWrongStart'
  | 'firstRoundRing'
  | 'statedMismatch'
  | 'partUnknown'
  | 'partJoined'
  | 'chainMissing'
  | 'emptyRound'
  | 'rangeInvalid'
  | 'tooBig'
  | 'hookIgnored'
  | 'nestedRest';

export type SrcLabel =
  | { kind: 'prev' }
  | { kind: 'part'; name: string }
  | { kind: 'chain'; side: 'a' | 'b' };

export interface Problem {
  lineId: string;
  round?: number;
  severity: 'error' | 'warning';
  code: ProblemCode;
  params: {
    used?: number;
    have?: number;
    src?: SrcLabel;
    text?: string;
    part?: number | string;
    stated?: number;
    actual?: number;
    rest?: number;
    unit?: number;
  };
}

export interface RoundResult {
  lineId: string;
  round: number;
  partKey: string;
  partName: string;
  count: number | null; // null = sconosciuto (giro precedente non interpretabile)
  stitchIds: number[];
  rows: boolean; // lavorato in righe (piatto, si gira)
  start: StartSpec['type']; // inizio della parte su cui è lavorato
}

export interface LineInfo {
  /** identità stabile per la forma 3D: riga d'origine e scostamento dei giri */
  keyId: string;
  keyOffset: number;
  partKey: string;
  partName: string;
  from: number;
  to: number;
  counts: (number | null)[];
}

export interface PieceEval {
  stitches: Stitch[];
  rounds: RoundResult[];
  problems: Problem[];
  lines: Record<string, LineInfo>;
}
