// Campo di testo del giro: un <input> vero (cursore, selezione) che però non apre la
// tastiera di Android (inputMode="none"), finché non si chiede la tastiera di sistema.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { applyKey, type Key } from './keys';

export interface RoundFieldHandle {
  key: (k: Key) => void;
  focus: () => void;
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
  systemKeyboard: boolean;
  placeholder: string;
}

export const RoundField = forwardRef<RoundFieldHandle, Props>(function RoundField(
  { value, onChange, onEnter, systemKeyboard, placeholder },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<number | null>(null);
  // testo e cursore aggiornati a ogni tasto, anche prima che React ridisegni (tocchi veloci)
  const live = useRef({ value, start: value.length, end: value.length });

  useImperativeHandle(ref, () => ({
    key: (k: Key) => {
      const el = input.current;
      const cur = live.current;
      const synced = cur.value === (el?.value ?? cur.value) && pending.current === null;
      const start = synced && el ? el.selectionStart ?? cur.start : cur.start;
      const end = synced && el ? el.selectionEnd ?? cur.end : cur.end;
      const s = applyKey({ value: cur.value, start, end }, k);
      live.current = s;
      pending.current = s.start;
      onChange(s.value);
      if (s.value === cur.value && el) { el.setSelectionRange(s.start, s.end); pending.current = null; }
    },
    focus: () => input.current?.focus(),
  }), [value, onChange]);

  // dopo un tasto, rimette il cursore al posto giusto
  useEffect(() => {
    const el = input.current;
    if (el && pending.current !== null) {
      el.setSelectionRange(pending.current, pending.current);
      live.current = { value, start: pending.current, end: pending.current };
      pending.current = null;
    } else if (live.current.value !== value) {
      // testo cambiato da fuori (giro pronto, altro giro): cursore in fondo
      live.current = { value, start: value.length, end: value.length };
    }
  }, [value]);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const n = el.value.length;
    el.setSelectionRange(n, n);
  }, []);

  useEffect(() => {
    if (systemKeyboard) input.current?.focus();
  }, [systemKeyboard]);

  return (
    <input
      ref={input}
      className="round-field"
      value={value}
      inputMode={systemKeyboard ? 'text' : 'none'}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } }}
    />
  );
});
