// "Come vuoi iniziare lo schema?": anello magico, catenella, ovale, modello.

import { useState } from 'react';
import type { Lang } from '../core/types';
import type { TemplateKind, TemplateSize } from '../core/templates';
import { UI } from '../i18n/ui';
import type { StartChoice } from '../state/project';
import { IconChain, IconCylinder, IconDisc, IconOval, IconRing, IconSphere, IconTemplate } from './icons';
import { Stepper } from './Stepper';

interface Props {
  lang: Lang;
  onStart: (c: StartChoice) => void;
  onCancel?: () => void;
  /** in una finestra (nuovo pezzo) invece che a tutto schermo */
  compact?: boolean;
}

type Kind = StartChoice['kind'];

export function StartScreen({ lang, onStart, onCancel, compact }: Props) {
  const t = UI[lang];
  const [kind, setKind] = useState<Kind | null>(null);
  const [chainCount, setChainCount] = useState(15);
  const [joined, setJoined] = useState(false);
  const [ovalCount, setOvalCount] = useState(8);
  const [tpl, setTpl] = useState<TemplateKind>('sphere');
  const [size, setSize] = useState<TemplateSize>('M');

  const cards: { k: Kind; title: string; hint: string; icon: React.ReactNode }[] = [
    { k: 'ring', title: t.startRing, hint: t.startRingHint, icon: <IconRing /> },
    { k: 'chain', title: t.startChain, hint: t.startChainHint, icon: <IconChain /> },
    { k: 'oval', title: t.startOval, hint: t.startOvalHint, icon: <IconOval /> },
    { k: 'template', title: t.startTemplate, hint: t.startTemplateHint, icon: <IconTemplate /> },
  ];

  const start = (k: Kind | null = kind) => {
    if (!k) return;
    if (k === 'ring') onStart({ kind: 'ring' });
    else if (k === 'chain') onStart({ kind: 'chain', count: chainCount, joined });
    else if (k === 'oval') onStart({ kind: 'oval', count: ovalCount });
    else onStart({ kind: 'template', template: tpl, size });
  };

  return (
    <div className={`start ${compact ? 'start--compact' : ''}`}>
      <h1 className="start__title">{t.howStart}</h1>
      <div className="start__cards">
        {cards.map((c) => (
          <button key={c.k} type="button" className={`start-card ${kind === c.k ? 'is-on' : ''}`}
            onClick={() => (c.k === 'ring' ? start('ring') : setKind(c.k))}>
            <span className="start-card__icon">{c.icon}</span>
            <span className="start-card__title">{c.title}</span>
            <span className="start-card__hint">{c.hint}</span>
          </button>
        ))}
      </div>

      {kind === 'chain' && (
        <div className="start__options">
          <label className="field-label">{t.chainCount}</label>
          <Stepper value={chainCount} min={2} max={300} onChange={setChainCount} label={t.chainCount} />
          <div className="seg">
            <button type="button" className={`seg__btn ${!joined ? 'is-on' : ''}`} onClick={() => setJoined(false)}>{t.rows}</button>
            <button type="button" className={`seg__btn ${joined ? 'is-on' : ''}`} onClick={() => setJoined(true)}>{t.joinedRound}</button>
          </div>
        </div>
      )}
      {kind === 'oval' && (
        <div className="start__options">
          <label className="field-label">{t.chainCount}</label>
          <Stepper value={ovalCount} min={3} max={200} onChange={setOvalCount} label={t.chainCount} />
        </div>
      )}
      {kind === 'template' && (
        <div className="start__options">
          <div className="seg seg--icons">
            {([['sphere', t.sphere, <IconSphere key="s" />], ['cylinder', t.cylinder, <IconCylinder key="c" />], ['disc', t.disc, <IconDisc key="d" />]] as const).map(([k, label, icon]) => (
              <button key={k} type="button" className={`seg__btn ${tpl === k ? 'is-on' : ''}`} onClick={() => setTpl(k)}>
                <span className="seg__icon">{icon}</span>{label}
              </button>
            ))}
          </div>
          <label className="field-label">{t.size}</label>
          <div className="seg">
            {(['S', 'M', 'L'] as TemplateSize[]).map((s) => (
              <button key={s} type="button" className={`seg__btn ${size === s ? 'is-on' : ''}`} onClick={() => setSize(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}

      <div className="start__actions">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>{t.cancel}</button>}
        {kind && kind !== 'ring' && <button type="button" className="btn btn--primary" onClick={() => start()}>{t.create}</button>}
      </div>
    </div>
  );
}
