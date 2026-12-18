// Aggiornamenti dall'app: controlla l'ultima "release" del progetto su GitHub e, se è più nuova,
// scarica l'APK e fa partire l'installazione di Android (plugin nativo AppInstaller).
// Si usa la rete solo per questo; tutto il resto dell'app funziona offline.

import { Capacitor, registerPlugin } from '@capacitor/core';

export const REPO = 'nickguti/gomitolo';
export const REPO_URL = `https://github.com/${REPO}`;
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';

/** In sviluppo si può simulare una versione vecchia con ?versione=0.1.0 (per provare la finestra). */
export function currentVersion(): string {
  if (import.meta.env.DEV && typeof location !== 'undefined') {
    const v = new URLSearchParams(location.search).get('versione');
    if (v) return v;
  }
  return APP_VERSION;
}

/** Gli aggiornamenti si installano solo nell'app Android; nel browser solo in sviluppo (per provare). */
export const canSelfUpdate = (): boolean => Capacitor.isNativePlatform() || import.meta.env.DEV;

export function parseVersion(v: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** >0 se a è più nuova di b, <0 se più vecchia, 0 se uguali o non confrontabili. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export interface GithubRelease {
  tag_name: string;
  body?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  html_url?: string;
  assets?: { name: string; browser_download_url: string; size?: number; digest?: string | null }[];
}

export interface UpdateInfo {
  version: string;
  notes: string;
  url: string;
  size: number;
  sha256: string | null;
  pageUrl: string;
}

/** Testo delle novità senza simboli markdown, una voce per riga. */
export function cleanNotes(body: string | null | undefined): string {
  return (body ?? '')
    .replace(/\r/g, '')
    .split(/\n-{3,}\s*(?:\n|$)/)[0] // tutto ciò che segue una riga "---" non è una novità
    .split('\n')
    .map((l) => l.replace(/^#{1,6}\s*/, '').replace(/^\s*[-*]\s+/, '• ').replace(/\*\*|__|`/g, '').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Dall'ultima release: le informazioni per aggiornare, se è più nuova della versione `current`. */
export function pickUpdate(rel: GithubRelease, current: string): UpdateInfo | null {
  if (rel.draft || rel.prerelease) return null;
  if (!parseVersion(rel.tag_name) || compareVersions(rel.tag_name, current) <= 0) return null;
  const apks = (rel.assets ?? []).filter((a) => a.name.toLowerCase().endsWith('.apk'));
  const asset = apks.find((a) => /gomitolo/i.test(a.name)) ?? apks[0];
  if (!asset) return null;
  const d = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '');
  return {
    version: rel.tag_name.replace(/^v/, ''),
    notes: cleanNotes(rel.body),
    url: asset.browser_download_url,
    size: asset.size ?? 0,
    sha256: d ? d[1].toLowerCase() : null,
    pageUrl: rel.html_url ?? `${REPO_URL}/releases`,
  };
}

/** Chiede a GitHub l'ultima release. null = nessun aggiornamento (o nessuna release ancora). */
export async function checkForUpdate(current = currentVersion(), doFetch: typeof fetch = fetch): Promise<UpdateInfo | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await doFetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: ctl.signal,
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    return pickUpdate((await res.json()) as GithubRelease, current);
  } finally {
    clearTimeout(timer);
  }
}

interface AppInstallerPlugin {
  downloadAndInstall(o: { url: string; sha256?: string }): Promise<{ status: 'installing' | 'needsPermission' }>;
  addListener(ev: 'progress', cb: (p: { loaded: number; total: number }) => void): Promise<{ remove: () => Promise<void> }>;
}
const AppInstaller = registerPlugin<AppInstallerPlugin>('AppInstaller');

/** Scarica l'APK e apre l'installazione. 'needsPermission' = Android deve prima concedere il permesso. */
export async function installUpdate(info: UpdateInfo, onProgress: (fraction: number) => void): Promise<'installing' | 'needsPermission'> {
  if (!Capacitor.isNativePlatform()) throw new Error('not-native');
  const sub = await AppInstaller.addListener('progress', (p) => onProgress(p.total > 0 ? Math.min(1, p.loaded / p.total) : 0));
  try {
    const r = await AppInstaller.downloadAndInstall({ url: info.url, ...(info.sha256 ? { sha256: info.sha256 } : {}) });
    return r.status;
  } finally {
    void sub.remove();
  }
}
