// Nell'app Android (Capacitor): i file esportati si scrivono nella cache dell'app e si passano
// al menu Condividi di Android. Nel browser questo modulo non fa nulla.

import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { registerNativeShare } from './share';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function setupNative() {
  if (!Capacitor.isNativePlatform()) return;
  registerNativeShare(async (blob, filename, title) => {
    const data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({ path: `export/${filename}`, data, directory: Directory.Cache, recursive: true });
    try {
      await Share.share({ title, dialogTitle: title, files: [written.uri] });
      return 'shared';
    } catch (e) {
      // l'utente ha chiuso il menu senza scegliere
      if (String((e as Error)?.message ?? e).toLowerCase().includes('cancel')) return 'cancelled';
      throw e;
    }
  });
}
