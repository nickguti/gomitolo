// Logica della tastiera dedicata: inserisce i tasti nel testo con spazi automatici,
// così "6" + "mb" diventa "6 mb" e "aum" + "x" + "6" diventa "aum x6".

import { VOCAB } from '../core/format';
import type { Lang } from '../core/types';

export type Key =
  | { t: 'word'; text: string }
  | { t: 'digit'; d: string }
  | { t: 'open' } | { t: 'close' } | { t: 'comma' } | { t: 'times' } | { t: 'space' }
  | { t: 'back' } | { t: 'left' } | { t: 'right' };

export interface EditState { value: string; start: number; end: number }

const isLetter = (c: string | undefined) => !!c && /[\p{L}]/u.test(c);

export function applyKey(s: EditState, k: Key): EditState {
  const { value } = s;
  let start = Math.max(0, Math.min(s.start, value.length));
  let end = Math.max(start, Math.min(s.end, value.length));
  const ins = (text: string, trimBefore = false): EditState => {
    let before = value.slice(0, start);
    if (trimBefore) before = before.replace(/\s+$/, '');
    const after = value.slice(end);
    const v = before + text + after;
    const caret = before.length + text.length;
    return { value: v, start: caret, end: caret };
  };
  const prev = value[start - 1];
  switch (k.t) {
    case 'word': {
      const space = start > 0 && !/[\s(]/.test(prev);
      return ins((space ? ' ' : '') + k.text);
    }
    case 'digit': {
      // dopo una parola (non la "x") serve uno spazio: "mb 18"; dopo "x" no: "x6"
      const space = start > 0 && ((isLetter(prev) && prev !== 'x') || prev === ')');
      return ins((space ? ' ' : '') + k.d);
    }
    case 'open': {
      const space = start > 0 && !/[\s(]/.test(prev);
      return ins((space ? ' ' : '') + '(');
    }
    case 'close':
      return ins(')', true);
    case 'comma':
      return ins(', ', true);
    case 'times': {
      const space = start > 0 && !/\s/.test(prev);
      return ins((space ? ' ' : '') + 'x');
    }
    case 'space':
      return prev === ' ' ? { value, start, end } : ins(' ');
    case 'left': {
      const c = start === end ? Math.max(0, start - 1) : start;
      return { value, start: c, end: c };
    }
    case 'right': {
      const c = start === end ? Math.min(value.length, end + 1) : end;
      return { value, start: c, end: c };
    }
    case 'back': {
      if (start !== end) return { value: value.slice(0, start) + value.slice(end), start, end: start };
      if (start === 0) return { value, start, end };
      let from = start - 1;
      if (isLetter(value[from])) {
        // cancella la parola intera ("mbss") e lo spazio prima
        while (from > 0 && isLetter(value[from - 1])) from--;
        if (from > 0 && value[from - 1] === ' ') from--;
      } else if (value[from] === ' ' && value[from - 1] === ',') {
        from--; // ", " in un colpo solo
      }
      end = start;
      start = from;
      return { value: value.slice(0, start) + value.slice(end), start, end: start };
    }
  }
}

/** Tasti dei punti nella lingua scelta (mb, aum, dim, cat, mbss, mma, ma). */
export function stitchKeys(lang: Lang): string[] {
  const v = VOCAB[lang];
  return [v.st.sc, v.inc, v.dec, v.st.ch, v.st.slst, v.st.hdc, v.st.dc];
}
