// Stato degli aggiornamenti: controllo automatico all'avvio (solo nell'app Android) e a richiesta.

import { useCallback, useEffect, useRef, useState } from 'react';
import { canSelfUpdate, checkForUpdate, currentVersion, installUpdate, type UpdateInfo } from '../platform/update';

export type UpdaterState =
  | { kind: 'idle' }
  | { kind: 'checking'; manual: boolean }
  | { kind: 'latest' } // solo dopo un controllo a richiesta
  | { kind: 'available'; info: UpdateInfo }
  | { kind: 'downloading'; info: UpdateInfo; fraction: number }
  | { kind: 'installing'; info: UpdateInfo }
  | { kind: 'permission'; info: UpdateInfo }
  | { kind: 'error'; info: UpdateInfo | null; message: string };

export function useUpdater() {
  const [state, setState] = useState<UpdaterState>({ kind: 'idle' });
  const postponed = useRef<string | null>(null);

  const check = useCallback(async (manual: boolean) => {
    if (!canSelfUpdate()) return;
    setState((s) => (manual || s.kind === 'idle' ? { kind: 'checking', manual } : s));
    try {
      const info = await checkForUpdate();
      if (info && (manual || postponed.current !== info.version)) setState({ kind: 'available', info });
      else setState(manual ? { kind: 'latest' } : { kind: 'idle' });
    } catch (e) {
      // all'avvio, senza rete o con GitHub che non risponde, non si disturba nessuno
      setState(manual ? { kind: 'error', info: null, message: String((e as Error)?.message ?? e) } : { kind: 'idle' });
    }
  }, []);

  // controllo automatico un paio di secondi dopo l'avvio, solo nell'app (non nel browser)
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const h = setTimeout(() => { void check(false); }, 2500);
    return () => clearTimeout(h);
  }, [check]);

  const start = useCallback(async (info: UpdateInfo) => {
    setState({ kind: 'downloading', info, fraction: 0 });
    try {
      const r = await installUpdate(info, (fraction) => setState({ kind: 'downloading', info, fraction }));
      setState(r === 'needsPermission' ? { kind: 'permission', info } : { kind: 'installing', info });
    } catch (e) {
      setState({ kind: 'error', info, message: String((e as Error)?.message ?? e) });
    }
  }, []);

  const dismiss = useCallback(() => {
    setState((s) => {
      if (s.kind === 'available') postponed.current = s.info.version;
      return { kind: 'idle' };
    });
  }, []);

  return { state, check, start, dismiss, version: currentVersion() };
}
