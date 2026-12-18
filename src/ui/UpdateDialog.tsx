// Finestra "Nuova versione disponibile": novità, un tasto Aggiorna, avanzamento del download.

import { currentVersion, type UpdateInfo } from '../platform/update';
import type { UIStrings } from '../i18n/ui';
import { Dialog } from './Dialog';
import type { UpdaterState } from './useUpdater';

interface Props { state: UpdaterState; t: UIStrings; onStart: (info: UpdateInfo) => void; onClose: () => void }

export function UpdateDialog({ state, t, onStart, onClose }: Props) {
  if (state.kind === 'idle' || state.kind === 'checking') return null;

  if (state.kind === 'latest') {
    return (
      <Dialog title={t.updLatest} onClose={onClose} actions={<button type="button" className="btn btn--primary" onClick={onClose}>{t.ok}</button>}>
        <p>{t.aboutVersion(currentVersion())}</p>
      </Dialog>
    );
  }

  if (state.kind === 'error') {
    return (
      <Dialog title={t.updErrorTitle} onClose={onClose} actions={
        <>
          <button type="button" className="btn" onClick={onClose}>{t.updLater}</button>
          {state.info && <button type="button" className="btn btn--primary" onClick={() => onStart(state.info!)}>{t.updNow}</button>}
        </>
      }>
        <p>{t.updErrorHint}</p>
        <p className="update__detail">{state.message}</p>
      </Dialog>
    );
  }

  const info = state.info;
  const busy = state.kind === 'downloading';
  return (
    <Dialog title={state.kind === 'permission' ? t.updPermTitle : t.updTitle} onClose={busy ? () => {} : onClose} actions={
      busy ? undefined : (
        <>
          <button type="button" className="btn" onClick={onClose}>{t.updLater}</button>
          <button type="button" className="btn btn--primary" onClick={() => onStart(info)}>{t.updNow}</button>
        </>
      )
    }>
      <p><strong>{t.updVersions(info.version, currentVersion())}</strong></p>
      {state.kind === 'permission' && <p>{t.updPerm}</p>}
      {state.kind === 'installing' && <p>{t.updInstalling}</p>}
      {state.kind === 'downloading' && (
        <div className="update__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.fraction * 100)}>
          <div className="update__bar" style={{ width: `${Math.max(4, Math.round(state.fraction * 100))}%` }} />
          <span>{t.updDownloading} {Math.round(state.fraction * 100)}%</span>
        </div>
      )}
      {state.kind === 'available' && info.notes && (
        <>
          <label className="field-label">{t.updNotes}</label>
          <div className="update__notes">{info.notes}</div>
        </>
      )}
    </Dialog>
  );
}
