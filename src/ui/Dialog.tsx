// Finestra di dialogo semplice (niente hover: tutto con tocchi da 48 dp).

import type { ReactNode } from 'react';

interface Props { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }

export function Dialog({ title, onClose, children, actions }: Props) {
  return (
    <div className="dialog-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2 className="dialog__title">{title}</h2>
        <div className="dialog__body">{children}</div>
        {actions && <div className="dialog__actions">{actions}</div>}
      </div>
    </div>
  );
}
