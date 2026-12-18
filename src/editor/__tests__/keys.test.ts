import { describe, expect, it } from 'vitest';
import { parseRound } from '../../core/parseRound';
import { formatInstrs } from '../../core/format';
import { applyKey, stitchKeys, type EditState, type Key } from '../keys';

const type = (keys: Key[], init = ''): string => {
  let s: EditState = { value: init, start: init.length, end: init.length };
  for (const k of keys) s = applyKey(s, k);
  return s.value;
};
const W = (text: string): Key => ({ t: 'word', text });
const D = (d: string): Key => ({ t: 'digit', d });

describe('tastiera dedicata', () => {
  it('spazi automatici: (mb, aum) x6', () => {
    const v = type([{ t: 'open' }, W('mb'), { t: 'comma' }, W('aum'), { t: 'close' }, { t: 'times' }, D('6')]);
    expect(v).toBe('(mb, aum) x6');
    expect(formatInstrs(parseRound(v).ir!, 'it')).toBe('(mb, aum) x6');
  });
  it('18 mb, aum x6, (9 mb, dim) x4', () => {
    expect(type([D('1'), D('8'), W('mb')])).toBe('18 mb');
    expect(type([W('aum'), { t: 'times' }, D('6')])).toBe('aum x6');
    expect(type([{ t: 'open' }, D('9'), W('mb'), { t: 'comma' }, W('dim'), { t: 'close' }, { t: 'times' }, D('4')])).toBe('(9 mb, dim) x4');
  });
  it('dopo una parola il numero si stacca: "cat 4"', () => {
    expect(type([W('cat'), D('4')])).toBe('cat 4');
  });
  it('cancella: una parola intera, ", " in un colpo', () => {
    expect(type([{ t: 'back' }], '6 mbss')).toBe('6');
    expect(type([{ t: 'back' }], 'mb, ')).toBe('mb');
    expect(type([{ t: 'back' }], 'aum x6')).toBe('aum x');
  });
  it('inserisce al cursore e sostituisce la selezione', () => {
    const s = applyKey({ value: '18 mb', start: 0, end: 2 }, D('2'));
    expect(s.value).toBe('2 mb');
    const t = applyKey({ value: 'mb, dim', start: 2, end: 2 }, { t: 'comma' });
    expect(t.value).toBe('mb, , dim');
  });
  it('tasti nella lingua scelta', () => {
    expect(stitchKeys('it')).toEqual(['mb', 'aum', 'dim', 'cat', 'mbss', 'mma', 'ma']);
    expect(stitchKeys('es')).toEqual(['pb', 'aum', 'dism', 'cad', 'pd', 'pma', 'pa']);
    expect(stitchKeys('en')).toEqual(['sc', 'inc', 'dec', 'ch', 'slst', 'hdc', 'dc']);
  });
});
