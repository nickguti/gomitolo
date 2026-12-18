// Pannello "Colora": come selezionare (punto, giro, parte, tutto), colori rapidi, recenti,
// colore libero con HEX, "rimuovi colore".

import { useState } from 'react';
import type { Lang } from '../core/types';
import { UI } from '../i18n/ui';
import { normalizeHex, QUICK_COLORS, type SelectMode } from '../state/colors';

interface Props {
  lang: Lang;
  mode: SelectMode;
  onMode: (m: SelectMode) => void;
  count: number;
  recent: string[];
  onApply: (color: string | null) => void;
  onClear: () => void;
  onSelectAll: () => void;
  onClose: () => void;
}

export function ColorPanel({ lang, mode, onMode, count, recent, onApply, onClear, onSelectAll, onClose }: Props) {
  const t = UI[lang];
  const [hex, setHex] = useState('#C8553D');
  const valid = normalizeHex(hex);
  const Swatch = ({ c }: { c: string }) => (
    <button type="button" className="swatch" style={{ background: c }} aria-label={c} title={c} onClick={() => onApply(c)} />
  );
  return (
    <div className="color-panel">
      <div className="color-panel__head">
        <strong>{t.color}</strong>
        <button type="button" className="btn btn--small btn--primary" onClick={onClose}>{t.done}</button>
      </div>
      <div className="seg seg--full" role="radiogroup">
        {([['point', t.modePoint], ['round', t.modeRound], ['part', t.modePart], ['all', t.modeAll]] as [SelectMode, string][]).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={`seg__btn ${mode === m ? 'is-on' : ''}`} onClick={() => onMode(m)}>{label}</button>
        ))}
      </div>
      <p className="color-panel__hint">{t.colorHint}</p>
      <div className="color-panel__sel">
        <span>{t.selectedCount(count)}</span>
        <button type="button" className="btn btn--small" onClick={onSelectAll}>{t.selectAll}</button>
        <button type="button" className="btn btn--small" disabled={!count} onClick={onClear}>{t.deselect}</button>
      </div>
      <div className="swatches" aria-label={t.quickColors}>
        {QUICK_COLORS.map((c) => <Swatch key={c} c={c} />)}
      </div>
      {recent.length > 0 && (
        <>
          <span className="field-label">{t.recentColors}</span>
          <div className="swatches">{recent.map((c) => <Swatch key={c} c={c} />)}</div>
        </>
      )}
      <div className="color-panel__custom">
        <label className="color-pick" aria-label={t.customColor}>
          <input type="color" value={valid ?? '#C8553D'} onChange={(e) => setHex(e.target.value.toUpperCase())} />
        </label>
        <input className="text-field hex-field" value={hex} maxLength={7} spellCheck={false} onChange={(e) => setHex(e.target.value)} aria-label="HEX" />
        <button type="button" className="btn btn--small" disabled={!valid} onClick={() => valid && onApply(valid)}>{t.apply}</button>
      </div>
      <button type="button" className="btn btn--remove" onClick={() => onApply(null)}>{t.removeColor}</button>
    </div>
  );
}
