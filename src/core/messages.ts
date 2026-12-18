import { formatLabel } from './format';
import type { Lang, Problem, SrcLabel } from './types';

/** "sulla parte 1", "sulla catenella", ... (con la preposizione giusta). */
function srcText(src: SrcLabel | undefined, lang: Lang): string | null {
  if (!src || src.kind === 'prev') return null;
  if (src.kind === 'part') {
    const numeric = /^\d+$/.test(src.name);
    return {
      it: numeric ? `sulla parte ${src.name}` : `sulla parte «${src.name}»`,
      es: numeric ? `en la parte ${src.name}` : `en la parte «${src.name}»`,
      en: numeric ? `into part ${src.name}` : `into part "${src.name}"`,
    }[lang];
  }
  return src.side === 'a'
    ? { it: 'sulla catenella', es: 'en la cadeneta', en: 'into the chain' }[lang]
    : { it: "sull'altro lato della catenella", es: 'en el otro lado de la cadeneta', en: 'into the other side of the chain' }[lang];
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** "1 punto" / "18 punti" */
function sts(n: number, lang: Lang): string {
  return n === 1
    ? { it: '1 punto', es: '1 punto', en: '1 stitch' }[lang]
    : { it: `${n} punti`, es: `${n} puntos`, en: `${n} stitches` }[lang];
}
function leftText(n: number, lang: Lang): string {
  return n === 1
    ? { it: '1 resta non lavorato', es: 'queda 1 sin trabajar', en: '1 left unworked' }[lang]
    : { it: `${n} restano non lavorati`, es: `quedan ${n} sin trabajar`, en: `${n} left unworked` }[lang];
}

/** Spiegazione chiara del problema, nella lingua scelta. */
export function problemMessage(p: Problem, lang: Lang): string {
  const q = p.params;
  const s = srcText(q.src, lang);
  const used = q.used ?? 0;
  const have = q.have ?? 0;
  switch (p.code) {
    case 'parse':
      return { it: `Non capisco «${q.text}»`, es: `No entiendo «${q.text}»`, en: `I don't understand "${q.text}"` }[lang];
    case 'overflow':
    case 'underflow': {
      const tail = p.code === 'underflow' ? ': ' + leftText(have - used, lang) : '';
      if (s) return cap({
        it: `${s} usi ${sts(used, lang)} ma ne ha ${have}`,
        es: `${s} usas ${sts(used, lang)} pero tiene ${have}`,
        en: `you work ${sts(used, lang)} ${s} but it has ${have}`,
      }[lang]) + tail;
      return {
        it: `Il giro usa ${sts(used, lang)} ma ne hai ${have}`,
        es: `La vuelta usa ${sts(used, lang)} pero tienes ${have}`,
        en: `The round uses ${sts(used, lang)} but you have ${have}`,
      }[lang] + tail;
    }
    case 'restIndivisible':
      return {
        it: `Restano ${q.rest} punti, che non si dividono in gruppi da ${q.unit}`,
        es: `Quedan ${q.rest} puntos, que no se dividen en grupos de ${q.unit}`,
        en: `${q.rest} stitches remain, which can't be split into groups of ${q.unit}`,
      }[lang];
    case 'multiRest':
      return {
        it: 'Hai scritto due volte «in ogni punto» sugli stessi punti',
        es: 'Has escrito dos veces «en cada punto» sobre los mismos puntos',
        en: 'You wrote "around" twice for the same stitches',
      }[lang];
    case 'restNoSource':
      return {
        it: '«In ogni punto» non ha punti su cui lavorare',
        es: '«En cada punto» no tiene puntos donde trabajar',
        en: '"Around" has no stitches to work into',
      }[lang];
    case 'ringNotFirst':
      return {
        it: "Nell'anello magico si lavora solo nel primo giro",
        es: 'En el anillo mágico solo se trabaja la primera vuelta',
        en: 'Only the first round is worked into the magic ring',
      }[lang];
    case 'ringWrongStart':
      return {
        it: "Questa parte non inizia con l'anello magico",
        es: 'Esta parte no empieza con anillo mágico',
        en: "This part doesn't start with a magic ring",
      }[lang];
    case 'firstRoundRing':
      return {
        it: "Il primo giro si lavora nell'anello magico: per esempio «6 mb nell'anello»",
        es: 'La primera vuelta se trabaja en el anillo mágico: por ejemplo «6 pb en el anillo»',
        en: 'The first round is worked into the magic ring: for example "6 sc in ring"',
      }[lang];
    case 'statedMismatch':
      return {
        it: `Hai scritto (${q.stated}) ma il giro ha ${q.actual} punti`,
        es: `Has escrito (${q.stated}) pero la vuelta tiene ${q.actual} puntos`,
        en: `You wrote (${q.stated}) but the round has ${q.actual} stitches`,
      }[lang];
    case 'partUnknown':
      return { it: `Non esiste la parte ${q.part}`, es: `No existe la parte ${q.part}`, en: `There is no part ${q.part}` }[lang];
    case 'partJoined':
      return {
        it: `La parte ${q.part} è già stata unita: lavora sul pezzo unito`,
        es: `La parte ${q.part} ya está unida: trabaja sobre la pieza unida`,
        en: `Part ${q.part} has already been joined: work on the joined piece`,
      }[lang];
    case 'chainMissing':
      return {
        it: 'Lavori sulla catenella ma in questo giro non ce n’è una prima: aggiungi per esempio «4 cat»',
        es: 'Trabajas en la cadeneta pero en esta vuelta no hay una antes: añade por ejemplo «4 cad»',
        en: 'You work into the chain but there is no chain before it in this round: add e.g. "ch 4"',
      }[lang];
    case 'emptyRound':
      return { it: 'Il giro non ha punti', es: 'La vuelta no tiene puntos', en: 'The round has no stitches' }[lang];
    case 'rangeInvalid':
      return { it: 'Intervallo di giri non valido', es: 'Intervalo de vueltas no válido', en: 'Invalid round range' }[lang];
    case 'tooBig':
      return { it: 'Il giro è troppo grande', es: 'La vuelta es demasiado grande', en: 'The round is too big' }[lang];
    case 'hookIgnored':
      return {
        it: "«dall'uncinetto» vale solo nel primo giro di una catenella in righe o di un ovale",
        es: '«desde el ganchillo» solo vale en la primera fila de una cadeneta o de un óvalo',
        en: '"from hook" only applies to the first row of a chain or oval',
      }[lang];
    case 'nestedRest':
      return {
        it: '«In ogni punto» non può stare dentro una ripetizione',
        es: '«En cada punto» no puede estar dentro de una repetición',
        en: '"Around" cannot be inside a repeat',
      }[lang];
  }
}

/** "G7 · Il giro usa 20 punti ma ne hai 18" */
export function problemWithRound(p: Problem, lang: Lang): string {
  const msg = problemMessage(p, lang);
  return p.round !== undefined ? `${formatLabel(p.round, p.round, lang)} · ${msg}` : msg;
}

export function problemsSummary(n: number, lang: Lang): string {
  if (n === 0) return { it: 'Nessun problema', es: 'Ningún problema', en: 'No problems' }[lang];
  if (n === 1) return { it: '1 problema', es: '1 problema', en: '1 problem' }[lang];
  return { it: `${n} problemi`, es: `${n} problemas`, en: `${n} problems` }[lang];
}
