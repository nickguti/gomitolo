# Per chi sviluppa

## Costruire dal codice
Servono Node 20+, JDK 21 e l'Android SDK (solo per l'APK).

```powershell
npm install
npm run dev        # versione web su http://localhost:5173 (per provare nel browser)
npm test           # test (Vitest)
npx tsc -b         # controllo dei tipi
npm run apk        # costruisce Gomitolo-debug.apk (usa JAVA_HOME e ANDROID_HOME)
```

Nel browser il 3D, il parser e l'editor funzionano come nell'app; gli aggiornamenti e la condivisione
nativa solo nell'APK. Per vedere il grafo di simulazione (nodi e collegamenti) aggiungi `?grafo`
all'indirizzo. Per provare la finestra di aggiornamento in sviluppo, `?versione=0.1.0` simula una versione vecchia.

## Pubblicare una nuova versione
1. Scrivi le novità in `CHANGELOG.md`, sotto `## Prossima versione` (una per riga, con `- `): sono
   quelle che gli utenti leggono nella finestra di aggiornamento.
2. Salva tutto con git (`git add -A && git commit`).
3. Esegui:
   ```powershell
   npm run release -- patch     # oppure minor, major, o una versione esatta come 1.4.2
   ```
   Lo script controlla tipi e test, aumenta la versione, costruisce l'APK, crea il tag e la release su
   GitHub con l'APK allegato. Chi ha l'app vede l'aggiornamento alla prossima apertura.

La versione ha una sola fonte, `package.json`; Android la legge da lì
(`versionCode = maggiore×10000 + minore×100 + patch`).

### La chiave di firma
Android installa un aggiornamento solo se l'APK è firmato con la stessa chiave della versione già
installata. L'APK ufficiale è firmato con la chiave di debug di chi pubblica
(`~/.android/debug.keystore`): **conservane una copia sicura**. Se la perdi, gli utenti dovranno
disinstallare l'app (perdendo i progetti non esportati) prima di installare la nuova. Un fork firmato con
un'altra chiave non può aggiornare l'APK ufficiale, e viceversa.

## Come è fatto
| Cartella | Contenuto |
|---|---|
| `src/core` | Parser tollerante IT/ES/EN → rappresentazione neutra → grafo dei punti (con conteggi e problemi) |
| `src/sim` | Simulazione della forma (vincoli di distanza in un Web Worker), orientamento |
| `src/view` | Vista 3D con Three.js: punti a V, superficie liscia, colori, selezione |
| `src/editor`, `src/ui` | Editor dello schema, tastiera, pannelli, finestre |
| `src/state`, `src/storage` | Progetto con annulla/ripeti, salvataggio in IndexedDB, import/export |
| `src/platform` | Condivisione e aggiornamenti dall'app (Capacitor) |
| `android/` | Progetto Android (Capacitor 9) con il plugin `AppInstaller` per l'aggiornamento |

Stack: TypeScript, React, Vite, Three.js, Capacitor, Vitest. Decisioni, stato dei lavori e problemi
aperti sono in [NOTES.md](../NOTES.md).

## Contribuire
Segnalazioni e proposte nelle [issue](https://github.com/nickguti/gomitolo/issues). Prima di una pull
request: `npm test` e `npx tsc -b` devono passare.
