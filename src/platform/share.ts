// Condivisione dei file esportati. Nel browser: menu di condivisione del sistema se c'è (Web Share),
// altrimenti scaricamento. Nell'app Android (tappa 7) si userà il menu Condividi nativo.

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

type NativeShare = (blob: Blob, filename: string, title: string) => Promise<ShareResult>;
let nativeShare: NativeShare | null = null;

/** L'app Android registra qui il proprio modo di condividere (Capacitor). */
export function registerNativeShare(fn: NativeShare) { nativeShare = fn; }

export async function shareFile(blob: Blob, filename: string, title: string): Promise<ShareResult> {
  if (nativeShare) return nativeShare(blob, filename, title);
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // se la condivisione fallisce si scarica
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Blob([out], { type: mime });
}
