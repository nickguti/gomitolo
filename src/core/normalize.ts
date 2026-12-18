// Normalizzazione tollerante del testo di un giro: accetta italiano, spagnolo e inglese USA
// e porta tutto a un vocabolario canonico di token.

/** minuscole, niente accenti, apostrofi e trattini uniformati, spazi compattati. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[×✕✖]/g, ' x ')
    .replace(/[–—−]/g, '-')
    .replace(/[º°ª]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const LABEL_WORD =
  '(?:rounds?|rnds?|rds?|rows?|r|giri|giro|g|righe|riga|vueltas?|v|filas?|hileras?)';
const NUM_PREFIX = '(?:(?:n|no|nr|num|numero|#)\\.? ?)?';
const STATED_UNIT =
  '(?:st|sts|stitches|stitch|p|pt|pts|punti|punto|puntos|maglie|m|sc|mb|pb|mp)?\\.?';
const STATED_INNER =
  `(?:=|total:?|tot:?|totale:?|you should have|you have|should have|ne hai|tienes)?\\s*(\\d+)\\s*${STATED_UNIT}\\s*(?:in total|total|totali|totale|in totale|en total)?`;

export interface Label { from: number; to: number }

/**
 * Estrae l'etichetta iniziale ("R4-6:", "Giro 3", "Vueltas 4 a 6", "2° giro", "Dal giro 4 al 6").
 * Lavora sul testo normalizzato. Restituisce anche un eventuale conteggio tra etichetta e due punti
 * ("Round 2 (12 sts): ...") e quanti caratteri del testo normalizzato ha consumato.
 */
export function extractLabel(norm: string): { label: Label | null; rest: string; stated: number | null; consumed: number } {
  const none = { label: null, rest: norm, stated: null, consumed: 0 };
  const pre = /^(?:dal|dalla|dai|de la|del|desde la|desde el|desde|from)\s+/.exec(norm);
  const base = pre ? pre[0].length : 0;
  const s = norm.slice(base);
  let from: number | null = null;
  let to: number | null = null;
  let len = 0;
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^${LABEL_WORD}\\.? ?${NUM_PREFIX}(\\d+)`).exec(s))) { from = +m[1]; len = m[0].length; }
  else if ((m = new RegExp(`^(\\d+)\\.? ?(?:-|al|a|to) ?(\\d+)\\.? ?${LABEL_WORD}\\b`).exec(s))) { from = +m[1]; to = +m[2]; len = m[0].length; }
  else if ((m = new RegExp(`^(\\d+)\\.? ?${LABEL_WORD}\\b`).exec(s))) { from = +m[1]; len = m[0].length; }
  else if ((m = /^(\d+)(?=\s*(?:-\s*\d+\s*)?[:)](?!\d))/.exec(s))) { from = +m[1]; len = m[0].length; }
  if (from === null) return none;
  let rest = s.slice(len);
  if (to === null) {
    to = from;
    const rm = new RegExp(
      `^(\\s*)(-|~|through|thru|until|to|al|alla|a|&|and|e|y|,)(\\s*)(?:${LABEL_WORD}\\.? ?${NUM_PREFIX})?(?:la |el )?(\\d+)(?:\\.? ?${LABEL_WORD}\\b)?`,
    ).exec(rest);
    if (rm) {
      const after = rest.slice(rm[0].length);
      const compactDash = rm[2] === '-' && !rm[1] && !rm[3];
      if (/^\s*(?:[:.)([]|$)/.test(after) || compactDash) {
        to = +rm[4];
        rest = after;
      }
    }
  }
  let stated: number | null = null;
  const sm = new RegExp(`^\\s*[\\(\\[]\\s*${STATED_INNER}\\s*[\\)\\]]`).exec(rest);
  if (sm && /^\s*[:.)-]/.test(rest.slice(sm[0].length))) { stated = +sm[1]; rest = rest.slice(sm[0].length); }
  const sep = /^\s*(?:[:.)]|-|,)?\s*/.exec(rest)!;
  rest = rest.slice(sep[0].length);
  return { label: { from, to }, rest, stated, consumed: norm.length - rest.length };
}

/** Estrae il conteggio dichiarato alla fine: "(18)", "[18 st]", "= 18", "- 18 punti", "(18 sts total)". */
export function extractStated(norm: string): { stated: number | null; rest: string } {
  const patterns = [
    new RegExp(`[\\(\\[\\{<]\\s*${STATED_INNER}\\s*[\\)\\]\\}>]\\s*\\.?$`),
    new RegExp(`(?:=|->|→|>|\\s-)\\s*(\\d+)\\s*${STATED_UNIT}\\s*\\.?$`),
  ];
  let stated: number | null = null;
  let rest = norm;
  for (let guard = 0; guard < 4; guard++) {
    let found = false;
    for (const re of patterns) {
      const m = re.exec(rest);
      if (m && m.index > 0) {
        stated = Number(m[1]); // vince quello scritto per primo (il più a sinistra)
        rest = rest.slice(0, m.index).trim().replace(/[,;]$/, '').trim();
        found = true;
        break;
      }
    }
    if (!found) break;
  }
  return { stated, rest };
}

/** Il testo dentro parentesi è un conteggio dichiarato? ("18", "18 st", "total: 18") */
export function isStatedInner(inner: string): boolean {
  return new RegExp(`^\\s*${STATED_INNER}\\s*$`).test(normalizeText(inner));
}

// ---------------------------------------------------------------------------
// Numeri scritti in lettere (solo prima di una parola)
// ---------------------------------------------------------------------------
const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, dodici: 12,
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12,
};
const ORDINAL_WORDS: Record<string, number> = {
  first: 1, prima: 1, primo: 1, primera: 1, primer: 1, primero: 1,
  second: 2, seconda: 2, secondo: 2, segunda: 2, segundo: 2,
  third: 3, terza: 3, terzo: 3, tercera: 3, tercer: 3, tercero: 3,
  fourth: 4, quarta: 4, quarto: 4, cuarta: 4, cuarto: 4,
};

// ---------------------------------------------------------------------------
// Passo A: nomi dei punti (anche su più parole) → token canonici inglesi
// ---------------------------------------------------------------------------
const STITCH_WORDS: [RegExp, string][] = [
  // diminuzioni / aumenti (prima dei punti singoli)
  [/\b(?:invisible decreases?|inv(?:isible)? dec(?:rease)?s?|invdec|decreases?|decs?)\b/g, ' dec '],
  [/\b(?:diminuzion[ei]|diminuire|dim|dism|disminucion(?:es)?|disminuir|dis)\b(?: ?inv(?:isibil[ei]|isibles?)?\b)?/g, ' dec '],
  [/\b(?:increases?|incs?|aumenti|aumentos?|aumentare|aumentar|aum)\b/g, ' inc '],
  // punti alti/bassi su più parole
  [/\b(?:half double crochets?)\b/g, ' hdc '],
  [/\b(?:double crochets?)\b/g, ' dc '],
  [/\b(?:single crochets?)\b/g, ' sc '],
  [/\b(?:slip stitch(?:es)?|sl ?sts?)\b/g, ' slst '],
  [/\bmezz[ae] magli[ae] alt[ae]\b/g, ' hdc '],
  [/\bmagli[ae] bassissim[ae]\b/g, ' slst '],
  [/\bmagli[ae] bass[ae]\b/g, ' sc '],
  [/\bmagli[ae] alt[ae]\b/g, ' dc '],
  [/\b(?:medios? puntos? altos?|puntos? medios? altos?)\b/g, ' hdc '],
  [/\b(?:puntos? bajos?|medios? puntos?)\b/g, ' sc '],
  [/\b(?:puntos? altos?|puntos? varetas?|varetas?)\b/g, ' dc '],
  [/\b(?:puntos? (?:deslizados?|rasos?|enanos?))\b/g, ' slst '],
  [/\b(?:chains?|chs|catenell[ae]|catene|cadenetas?|cadenas?|cad|cat)\b/g, ' ch '],
  // abbreviazioni
  [/\b(?:mbss|mbs)\b/g, ' slst '],
  [/\b(?:mma|pma|mpa)\b/g, ' hdc '],
  [/\b(?:mb|pb|mp)\b/g, ' sc '],
  [/\b(?:ma|pa)\b/g, ' dc '],
  [/\b(?:ss|pd|pr|pe)\b/g, ' slst '],
  [/\b(?:skip|sk|salta|saltare|saltar|salte)\b/g, ' skip '],
];

// ---------------------------------------------------------------------------
// Passo B: frasi → token speciali (#ring, #around, #part N, ...)
// ---------------------------------------------------------------------------
const ST = '(?:st|sts|stitch|stitches|punto|punti|puntos|maglia|maglie|sc)';
const PART_WORD = '(?:part|parte|pieza|piece|pezzo|leg|gamba|pierna|pata|arm|braccio|brazo)';
const REPEAT_VERB = '(?:rep(?:eat)?|ripet(?:i|ere|ete)|rip|repetir|repite)';
const TO_END = '(?:to (?:the )?end(?: of (?:the )?(?:round|rnd|row))?|around|across|fino a(?:lla)? fine(?: (?:del(?:la)? )?(?:giro|riga))?|(?:in|per|su) tutto il giro|hasta (?:el )?final(?: de la (?:vuelta|fila))?|hasta terminar(?: la vuelta| la fila)?|alrededor)';
const ORD = `(\\d+|${Object.keys(ORDINAL_WORDS).join('|')})`;

const PHRASES: [RegExp, string | ((...a: string[]) => string)][] = [
  // frasi da ignorare (prima di join/turn)
  [/\b(?:do not|don't|dont|without|no|non|senza|sin)\s+(?:join(?:ing)?|chiudere|unire|cerrar|unir|turn(?:ing)?|girare|girar)(?: (?:the |il |la )?(?:round|rnd|giro|vuelta|lavoro|labor|work))?\b/g, ' '],
  [/\b(?:work(?:ing)? )?in (?:a )?(?:spiral|continuous (?:rounds?|rnds?))\b|\b(?:lavora(?:re)? )?(?:a|in) spirale\b|\b(?:tejer |trabajar )?en espiral\b/g, ' '],
  [/\b(?:of|from|in) (?:the )?(?:previous|prev|last) (?:round|rnd|row)\b|\b(?:del|nel) giro precedente\b|\b(?:de|en) la vuelta anterior\b/g, ' #around '],
  // "rep from * around", "rep from * 5 more times"
  [new RegExp(`\\b${REPEAT_VERB}\\s*(?:from|da|desde)\\s*\\*\\s*${TO_END}\\b`, 'g'), ' #repfrom #around '],
  [
    new RegExp(`\\b${REPEAT_VERB}\\s*(?:from|da|desde)\\s*\\*\\s*(?:per |por )?(\\d+)\\s*(more|altre|mas)?\\s*(?:times|volte|veces)\\b`, 'g'),
    (_m, n, more) => ` #repfrom ${more ? Number(n) + 1 : Number(n)} `,
  ],
  [new RegExp(`\\b${REPEAT_VERB}\\s*${TO_END}\\b`, 'g'), ' #reparound '],
  // ordinale dall'uncinetto
  [
    new RegExp(
      `\\b(?:(?:starting|beginning|partendo|iniziando|comenzando|empezando|a partire|a partir) )?(?:(?:in|into|from|nella|dalla|nel|dal|da|en la|en el|desde la|de la|de) )?(?:the )?${ORD} ?(?:st|nd|rd|th|a|o|er)?\\.? ?ch (?:(?:a partire|a partir|starting|counting|contando) )?(?:from|dall'|dall|dal|desde|del|de) ?(?:the |el )?(?:hook|uncinetto|ganchillo|gancho|aguja)\\b`,
      'g',
    ),
    (_m, n) => ` #hook ${/^\d+$/.test(n) ? n : ORDINAL_WORDS[n]} `,
  ],
  // chiusura del giro con maglia bassissima
  [
    /\b(?:join (?:with|w\/) (?:a |1 )?slst(?: (?:to|in|into) (?:the )?(?:first|1st|beg(?:inning)?|top of (?:the )?(?:first|beg)) ?(?:st|stitch|sc|ch)?)?|(?:1 |a )?slst (?:to|in|into) (?:the )?(?:first|1st|beg(?:inning)?|top of (?:the )?(?:first|beg(?:inning)?)) ?(?:st|stitch|sc|ch)?(?: to join)?|(?:1 |a )?slst to (?:join|close)(?: (?:the )?(?:round|rnd))?|join(?: (?:the )?(?:round|rnd))?(?! ?\d))\b/g,
    ' #join ',
  ],
  [
    /\b(?:(?:chiud(?:i|ere)|unisc(?:i|ere)|unire|termina(?:re)?)(?: il giro)? con (?:una |un |1 )?slst(?: (?:nel|nella) (?:primo|prima|1) ?(?:punto|maglia|sc|ch)?)?|(?:1 |una )?slst (?:per (?:chiudere|unire)|(?:nel|nella) (?:primo|prima|1) ?(?:punto|maglia|sc|ch)?)(?: (?:per chiudere|per unire))?(?: il giro)?)(?=\W|$)/g,
    ' #join ',
  ],
  [
    /\b(?:(?:cerrar|cierra|unir|une|terminar|termina)(?: la vuelta)? con (?:un |una |1 )?slst(?: en el (?:primer|1er|1) ?(?:punto|sc)?)?|(?:1 |un |una )?slst (?:para (?:cerrar|unir)|en el (?:primer|1er|1) ?(?:punto|sc|ch)?)(?: (?:para cerrar|para unir))?(?: la vuelta)?)(?=\W|$)/g,
    ' #join ',
  ],
  // fine lavoro
  [
    /(?:\bfasten off\b|\bfinish off\b|\bf\/o\b|\bfo\b|\b(?:chiud(?:i|ere) e )?tagli(?:a|are) (?:il )?filo\b|\bferma(?:re)? (?:il )?filo\b|\brematar\b|\bcortar (?:el )?hilo\b)/g,
    ' #fo ',
  ],
  // girare il lavoro
  [/\b(?:turn(?: (?:the )?work)?|gira(?:re)?(?: il lavoro)?|girar(?: la labor| el trabajo)?|voltear(?: la labor)?|dar (?:la )?vuelta(?: al trabajo| a la labor)?)\b/g, ' #turn '],
  // asola posteriore / anteriore (prima di "ring|loop")
  [
    /\b(?:(?:in |through |into )?(?:the )?back loops?(?: only)?|(?:in )?blo|tbl|(?:solo |only |solamente )?(?:nell'|nelle |nella |nel |nei |negli |sul |sui |sulle |in |en |por |a traves de )?(?:la |el |los |las |le |gli |i )?(?:asol[ae]|fil[oi]|anell[oi]|lazadas?|hebras?|bucles?|hilos?|parte) (?:post(?:erior(?:e|i|es)?)?|dietro|traser[oa]s?|de atras)\.?(?: (?:delle|dei|de los|de las|of the) (?:maglie|punti|puntos|sts|stitches))?(?: solamente| soltanto)?)(?=\W|$)/g,
    ' #blo ',
  ],
  [
    /\b(?:(?:in |through |into )?(?:the )?front loops?(?: only)?|(?:in )?flo|tfl|(?:solo |only |solamente )?(?:nell'|nelle |nella |nel |nei |negli |sul |sui |sulle |in |en |por |a traves de )?(?:la |el |los |las |le |gli |i )?(?:asol[ae]|fil[oi]|anell[oi]|lazadas?|hebras?|bucles?|hilos?|parte) (?:ant(?:erior(?:e|i|es)?)?|davanti|delanter[oa]s?|de adelante)\.?(?: (?:delle|dei|de los|de las|of the) (?:maglie|punti|puntos|sts|stitches))?(?: solamente| soltanto)?)(?=\W|$)/g,
    ' #flo ',
  ],
  // anello magico
  [
    /(?:\b(?:in(?:to)? (?:the |a )?(?:magic )?(?:ring|circle)|in (?:the |a )?mr|magic (?:ring|circle)|mr)\b|\b(?:nell'|nel |in (?:un |l')?)?(?:anello|cerchio)(?: magico)?\b|\bnell'am\b|\bin am\b|\b(?:en (?:el |un )?)?(?:anillo|circulo)(?: magico)?\b|\ben (?:el )?am\b|\bam\b)/g,
    ' #ring ',
  ],
  // altro lato della catenella
  [
    /\b(?:(?:working )?(?:in|on|along|into|across) (?:the )?(?:other|opposite|back|second) side(?: of)?(?: the)?(?: ch)?(?: st| sts| stitches| loops)?|(?:in|into) (?:the )?(?:remaining|free|unused|back|bottom) loops? of (?:the )?ch|(?:sull|dall|nell|lungo l)'?(?:altro lato|altra parte|lato opposto)(?: (?:della|delle|dei|del) ?ch)?|sul lato opposto(?: (?:della|delle|dei|del) ?ch)?|(?:en|por|del|a lo largo del) (?:el )?(?:otro lado|lado opuesto)(?: de (?:la|las|los)? ?ch)?)\b/g,
    ' #chB ',
  ],
  // parte / gamba N
  [
    new RegExp(
      `(?:\\b(?:(?:in|into|on|onto|around|across|along)(?: each)?(?: ${ST})?(?: around)?(?: of)?(?: the)? |(?:tutt'|tutto )?(?:attorno|intorno) (?:a |al |alla |allo |all'|ad )?|in (?:ogni|tutti i) (?:punto|punti|maglia|maglie|sc) (?:della|del|dello) |(?:sulla|sul|nella|nel|lungo la) |(?:alrededor|en|sobre|por)(?: de)?(?: cada punto de| todos los puntos de)?(?: la| el)? ))?\\b${PART_WORD} ?(\\d+)\\b`,
      'g',
    ),
    ' #part $1 ',
  ],
  // fino agli ultimi N punti: il resto lo calcola la valutazione
  [
    new RegExp(`\\b(?:(?:in(?:to)? each ${ST} |across |around )?to (?:the )?last(?: \\d+)?(?: ${ST}| ch)?|fino (?:agli ultimi|all'ultim[oa])(?: \\d+)?(?: ${ST})?|hasta (?:los|las) ultim[oa]s(?: \\d+)?(?: ${ST})?|hasta (?:el|la) ultim[oa](?: ${ST})?)\\b`, 'g'),
    ' #around ',
  ],
  // punti rimanenti
  [
    new RegExp(`\\b(?:in(?:to)? )?(?:the )?(?:remaining|rem|rest of(?: the)?)(?: (\\d+))?(?: ${ST})?\\b|\\b(?:nei|nelle|negli|sui|sulle|in tutti i|in tutte le|en los|en las|en todos los)? ?(\\d+)? ?(?:${ST} )?(?:rimanenti|restanti|restantes)(?: ${ST})?\\b`, 'g'),
    (_m, a, b) => ((a ?? b) ? ` #nextN ${a ?? b} ` : ' #around '),
  ],
  // nei prossimi N punti
  [
    new RegExp(`\\b(?:in |into |across )?(?:each of )?(?:the )?next (\\d+)(?: ${ST}| ch)?\\b`, 'g'),
    ' #nextN $1 ',
  ],
  [
    new RegExp(
      `\\b(?:nei|nelle|negli|sui|sulle|le|i) (?:(?:prossim[ie]|successiv[ie]|seguenti) (\\d+)|(\\d+) (?:${ST} )?(?:successiv[ie]|seguenti|prossim[ie]))(?: ${ST}| ch)?\\b`,
      'g',
    ),
    (_m, a, b) => ` #nextN ${a ?? b} `,
  ],
  [
    new RegExp(
      `\\b(?:en )?(?:los|las) (?:(?:siguientes|proximos|proximas) (\\d+)|(\\d+) (?:${ST} )?siguientes)(?: ${ST}| ch)?\\b`,
      'g',
    ),
    (_m, a, b) => ` #nextN ${a ?? b} `,
  ],
  // nello stesso / prossimo / ultimo punto
  [
    /\b(?:in(?:to)? (?:the )?(?:next|same|last|following|this|first|1st) ?(?:st|stitch|sc|ch|one)?|in (?:one|1) (?:st|stitch))\b/g,
    ' #next1 ',
  ],
  [
    /\b(?:nell[oa] stess[oa]|nella stessa|nel prossimo|nella prossima|nel successivo|nella successiva|nell'?ultim[oa]|nel primo|nella prima|in un|in una) ?(?:punto|maglia|ch|sc)?\b/g,
    ' #next1 ',
  ],
  [
    /\ben (?:el|la) (?:mismo|misma|siguiente|proximo|proxima|ultimo|ultima|primer|primero|primera) ?(?:punto|ch|sc)?\b|\ben (?:un|1) punto\b/g,
    ' #next1 ',
  ],
  // lato A della catenella
  [
    /\b(?:(?:in|into|across|along) (?:each|every|all|the)?(?: of)? ?(?:the )?(?:st of )?(?:the )?ch(?: st| sts| stitches)?(?: across)?|in (?:ogni|ciascun[ao]?|tutte le|le)? ?(?:maglia della )?ch|(?:nelle|sulle|sulla|nella|lungo la) ch|en (?:cada|todas las|las|la)? ?ch|a lo largo de la ch)\b/g,
    ' #chA ',
  ],
  // in ogni punto / around
  [
    /\b(?:in(?:to)? each (?:st|stitch|sc)(?: around| across)?|in(?:to)? every (?:st|stitch)(?: around| across)?|in(?:to)? all (?:sts|stitches)|all around|around|across|to (?:the )?end(?: of (?:the )?(?:round|row|rnd))?|evenly)\b/g,
    ' #around ',
  ],
  [
    /(?:\bin (?:ogni|ciascun[ao]?|ciascun') ?(?:punto|maglia|sc)(?: del giro)?\b|\bin tutti i punti\b|\bin tutte le maglie\b|\b(?:per |su |in )?tutto il giro\b|\b(?:per |su )?tutta la (?:riga|fila)\b|\bfino a(?:lla)? fine(?: (?:del(?:la)? )?(?:giro|riga))?\b|\btutt'? ?intorno\b|\bintorno\b|\battorno\b)/g,
    ' #around ',
  ],
  [
    /\b(?:en cada (?:punto|sc)(?: de la vuelta)?|en todos los puntos|(?:en |por )?toda la vuelta|(?:en |por )?toda la (?:fila|hilera)|hasta (?:el )?final(?: de la vuelta| de la fila)?|hasta terminar(?: la vuelta| la fila)?|alrededor)\b/g,
    ' #around ',
  ],
  // insieme (sc3tog)
  [/\b(?:together|tog|insieme|junt[oa]s)\b/g, ' #tog '],
  // moltiplicatori a parole
  [new RegExp(`\\b(?:x ?)?(?:per |por |${REPEAT_VERB} )?(\\d+) ?(?:times|volte|veces)\\b`, 'g'), ' x $1 '],
  [/\b(?:twice|due volte|dos veces)\b/g, ' x 2 '],
  [new RegExp(`\\b${REPEAT_VERB} (?:x )?(\\d+)\\b`, 'g'), ' x $1 '],
  [/\b(\d+) ?x\b(?! ?[\d([{*])/g, ' x $1 '],
  // separatori
  [/\b(?:and|then|poi|luego|e|y)\b|[&+]/g, ' , '],
  // parole di riempimento ignorate
  [/\b(?:the|a|an|of|il|lo|la|le|i|gli|el|los|las|un|una|uno|di|de|del|della|in|into|en|nel|nella|each|every|ogni|ciascun[ao]?|cada|work|lavora|lavorare|trabajar|teje|tejer|st|sts|stitch|stitches|punto|punti|puntos|maglia|maglie|more|altre|mas|next|turning|salita|subida|elevacion|levantamiento|altura)\b/g, ' '],
];

export type Tok =
  | { k: 'num'; v: number }
  | { k: 'word'; v: string }
  | { k: 'sym'; v: string };

/** Testo del giro (senza etichetta e conteggio) → token canonici. */
export function tokenize(text: string): Tok[] {
  let s = normalizeText(text);
  s = s.replace(/([a-z])\.(?=[a-z])/g, '$1').replace(/([a-z])\.(?=\s|,|;|\)|\]|$)/g, '$1');
  // separa cifre e lettere: 6sc → 6 sc, x6 → x 6, sc2tog → sc 2 tog
  s = s.replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2');
  // numeri in lettere prima di una parola: "due mb" → "2 mb", "three times" → "3 times"
  s = s.replace(new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b(?= [a-z(])`, 'g'), (w) => String(NUMBER_WORDS[w]));
  s = ' ' + s + ' ';
  const squash = (x: string) => x.replace(/\s+/g, ' ');
  for (const [re, rep] of STITCH_WORDS) s = squash(s.replace(re, rep));
  for (const [re, rep] of PHRASES) s = squash(s.replace(re, rep as string));
  // "(BLO)" tra parentesi vale come "BLO"
  s = s.replace(/[([{] ?(#blo|#flo) ?[)\]}]/g, ' $1 ');
  const toks: Tok[] = [];
  const re = /#[a-zA-Z0-9]+|\d+|[a-z']+|[(),;[\]{}*=:]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const v = m[0];
    if (/^\d+$/.test(v)) toks.push({ k: 'num', v: Number(v) });
    else if (/^[(),;[\]{}*=:]$/.test(v)) toks.push({ k: 'sym', v });
    else if (v === "'") continue;
    else toks.push({ k: 'word', v: v.replace(/^'+|'+$/g, '') });
  }
  return toks.filter((t) => !(t.k === 'word' && t.v === ''));
}
