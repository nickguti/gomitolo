// Tastiera dedicata sullo schermo. In alto: quanti punti fa il giro (o cosa non va), i giri pronti
// (un tocco scrive il giro intero) e "Nascondi tastiera". Sotto: cifre, punti (con il nome per
// esteso), ( ) , x, e i tasti per spostarsi, andare al giro dopo, chiudere.
// I tasti non tolgono il fuoco al campo (preventDefault sul pointerdown): il cursore resta dov'è.

import { useRef, type ReactNode } from 'react';
import { VOCAB } from '../core/format';
import type { Lang } from '../core/types';
import { UI } from '../i18n/ui';
import { type Key } from './keys';
import type { Suggestion } from './suggest';

interface Props {
  lang: Lang;
  onKey: (k: Key) => void;
  onEnter: () => void;
  onDone: () => void;
  onSystemKeyboard: () => void;
  /** il pezzo ha più parti: mostra i tasti per il giro di unione */
  joinKeys?: boolean;
  /** riga di stato: "= 12 punti" oppure il problema del giro */
  status?: { text: string; bad: boolean } | null;
  suggestions?: Suggestion[];
  onSuggest?: (text: string) => void;
  hidden?: boolean;
  onHide?: () => void;
  onShow?: () => void;
}

export function Keyboard({ lang, onKey, onEnter, onDone, onSystemKeyboard, joinKeys, status, suggestions = [], onSuggest, hidden, onHide, onShow }: Props) {
  const t = UI[lang];
  const v = VOCAB[lang];
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => { if (repeat.current) { clearInterval(repeat.current); repeat.current = null; } };

  /** Tasto: agisce al pointerdown (veloce, nessun ritardo) e non ruba il fuoco. */
  const K = (label: ReactNode, action: () => void, cls = '', aria?: string, hold = false) => (
    <button
      type="button"
      className={`kb__key ${cls}`}
      aria-label={aria ?? (typeof label === 'string' ? label : undefined)}
      onPointerDown={(e) => {
        e.preventDefault();
        action();
        if (hold) {
          stop();
          const t0 = setTimeout(() => { repeat.current = setInterval(action, 70); }, 380);
          repeat.current = t0 as unknown as ReturnType<typeof setInterval>;
        }
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );

  const statusBar = (
    <div className="kb__status">
      <span className={`kb__status-text ${status?.bad ? 'is-bad' : ''}`}>{status?.text ?? t.typeHint}</span>
      <button type="button" className="kb__hide" onPointerDown={(e) => e.preventDefault()} onClick={hidden ? onShow : onHide}>
        {hidden ? `⌨ ${t.showKeyboard} ▴` : `${t.hideKeyboard} ▾`}
      </button>
    </div>
  );

  if (hidden) {
    return (
      <div className="kb kb--hidden" role="group" aria-label="Tastiera">
        {statusBar}
        <div className="kb__row">
          {K(<>{t.nextRound} ↵</>, onEnter, 'kb__key--enter', t.nextRound)}
          {K(t.done, onDone, 'kb__key--done')}
        </div>
      </div>
    );
  }

  // punti: sigla grande e nome per esteso piccolo sotto
  const stitches: [string, string][] = [
    [v.st.sc, 'sc'], [v.inc, 'inc'], [v.dec, 'dec'], [v.st.ch, 'ch'], [v.st.slst, 'slst'], [v.st.hdc, 'hdc'], [v.st.dc, 'dc'],
  ];

  return (
    <div className="kb" role="group" aria-label="Tastiera">
      {statusBar}
      {suggestions.length > 0 && (
        <div className="kb__suggest" aria-label={t.readyRounds}>
          {suggestions.map((s) => (
            <button key={s.text} type="button" className="kb__chip" onPointerDown={(e) => { e.preventDefault(); onSuggest?.(s.text); }}>
              <span>{s.text}</span><b>→ {s.count}</b>
            </button>
          ))}
        </div>
      )}
      <div className="kb__row">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => K(d, () => onKey({ t: 'digit', d }), 'kb__key--digit'))}
      </div>
      {joinKeys && (
        <div className="kb__row">
          {K(t.keyPart, () => onKey({ t: 'word', text: v.partAround(0).replace(/\s*0$/, '') }), 'kb__key--phrase')}
          {K(t.keyEachCh, () => onKey({ t: 'word', text: v.chA }), 'kb__key--phrase')}
          {K(t.keyOtherSide, () => onKey({ t: 'word', text: v.chB }), 'kb__key--phrase')}
        </div>
      )}
      <div className="kb__row">
        {stitches.map(([w, code]) => K(<><span className="kb__abbr">{w}</span><span className="kb__name">{t.stitchNames[code]}</span></>, () => onKey({ t: 'word', text: w }), 'kb__key--stitch', `${w} (${t.stitchNames[code]})`))}
      </div>
      <div className="kb__row">
        {K('(', () => onKey({ t: 'open' }))}
        {K(')', () => onKey({ t: 'close' }))}
        {K(',', () => onKey({ t: 'comma' }))}
        {K('x', () => onKey({ t: 'times' }), 'kb__key--accent')}
        {K(t.everyStitch, () => onKey({ t: 'word', text: v.around }), 'kb__key--phrase')}
        {K(t.ring, () => onKey({ t: 'word', text: v.ring }), 'kb__key--phrase')}
        {K('⌫', () => onKey({ t: 'back' }), 'kb__key--fn', 'Cancella', true)}
      </div>
      <div className="kb__row">
        {K(t.systemKeyboard, onSystemKeyboard, 'kb__key--fn', 'Tastiera di sistema')}
        {K('‹', () => onKey({ t: 'left' }), 'kb__key--fn', 'Sinistra', true)}
        {K(t.space, () => onKey({ t: 'space' }), 'kb__key--space')}
        {K('›', () => onKey({ t: 'right' }), 'kb__key--fn', 'Destra', true)}
        {K(<>{t.nextRound} ↵</>, onEnter, 'kb__key--enter', t.nextRound)}
        {K(t.done, onDone, 'kb__key--done')}
      </div>
    </div>
  );
}
