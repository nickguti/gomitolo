# 🧶 Gomitolo

**Pianificatore 3D di schemi amigurumi all'uncinetto, per tablet Android.** Scrivi lo schema giro per
giro e il pezzo si costruisce in 3D mentre scrivi; unisci le parti (due gambe → un corpo), colora i
punti, esporta in PDF. Tutto **offline**: niente account, abbonamenti o server.

| Coppa 8/16/16 | Palla | Disco |
|---|---|---|
| ![coppa](docs/screenshots/coppa-8-16-16.jpg) | ![palla](docs/screenshots/palla.jpg) | ![disco](docs/screenshots/disco.jpg) |

## Cosa fa
- **Schema scritto giro per giro**, con una tastiera pensata per l'uncinetto (mb, aum, dim, cat…) e
  giri già pronti da toccare (aumenti, dritto, diminuzioni). Conta i punti di ogni giro e segnala gli errori.
- **3D in tempo reale**: ogni punto è una "V" di lana fatta di due fili, sopra una superficie liscia dello
  stesso colore. 6 aumenti a giro → disco piatto; 6, 12, 18, 24, 24, 24, 18, 12, 6 → palla.
- **Parti unite**: due gambe lavorate a parte si uniscono con un giro di unione e diventano un solo corpo.
- **Colori** per punto, giro o parte.
- **Esporta**: PDF dello schema (con immagine 3D), immagine PNG, file `.json` per salvare o spostare il progetto.
- **Tre lingue**: italiano, spagnolo, inglese (lo schema si può scrivere in una e leggere in un'altra).
- **Aggiornamenti dall'app**: quando c'è una versione nuova compare il tasto *Aggiorna*.

## Installare sul tablet
1. Apri la pagina delle **[release](https://github.com/nickguti/gomitolo/releases/latest)** dal tablet.
2. Scarica `Gomitolo-vX.Y.Z.apk` e aprilo (Android chiede di consentire l'installazione da questa fonte).
3. Dalle versioni successive, quando ne esce una nuova **l'app te lo dice da sola**: tocchi *Aggiorna* e
   confermi l'installazione. I progetti restano dove sono.

Più dettagli in [INSTALLA-SUL-TABLET.md](INSTALLA-SUL-TABLET.md).

## Pubblicare una nuova versione (per chi mantiene il progetto)
1. Scrivi le novità in `CHANGELOG.md`, sotto `## Prossima versione` (una per riga, con `- `).
2. Salva tutto con git (`git add -A && git commit`).
3. Esegui:
   ```powershell
   npm run release -- patch     # oppure minor, major, o una versione esatta come 1.4.2
   ```
   Lo script controlla tipi e test, aumenta la versione, costruisce l'APK, crea il tag e la release su
   GitHub con l'APK allegato. Chi ha l'app vede l'aggiornamento alla prossima apertura.

> **Importante: la chiave di firma.** Android installa un aggiornamento solo se l'APK è firmato con la
> stessa chiave della versione già installata. L'APK ufficiale è firmato con la chiave di debug di chi
> pubblica (`~/.android/debug.keystore`): **conservane una copia sicura**. Se la perdi, gli utenti
> dovranno disinstallare l'app (perdendo i progetti non esportati) prima di installare la nuova.
> Un fork firmato con un'altra chiave non può aggiornare l'APK ufficiale, e viceversa.

## Costruire dal codice
Servono Node 20+, JDK 21 e l'Android SDK (solo per l'APK).

```powershell
npm install
npm run dev        # versione web su http://localhost:5173 (per provare nel browser)
npm test           # test (Vitest)
npx tsc -b         # controllo dei tipi
npm run apk        # costruisce Gomitolo-debug.apk (usa JAVA_HOME e ANDROID_HOME)
```

Nel browser il 3D, il parser e l'editor funzionano come sull'app; gli aggiornamenti e la condivisione
nativa solo nell'APK. Per vedere il grafo di simulazione (nodi e collegamenti) aggiungi `?grafo` all'indirizzo.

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

Stack: TypeScript, React, Vite, Three.js, Capacitor, Vitest. Note di sviluppo, decisioni e problemi
aperti in [NOTES.md](NOTES.md).

## Contribuire
Segnalazioni e proposte sono benvenute nelle [issue](https://github.com/nickguti/gomitolo/issues).
Prima di una pull request: `npm test` e `npx tsc -b` devono passare.

## Autore e licenza
Ideato e creato da **[nickguti](https://github.com/nickguti)** — progetto originale:
<https://github.com/nickguti/gomitolo>.

Licenza **MIT** (vedi [LICENSE](LICENSE)): puoi usare, modificare e ridistribuire il codice,
mantenendo l'avviso di copyright. Se ne fai una copia o una versione derivata, cita il progetto
originale e l'autore, e usa un nome e un'icona diversi ([NOTICE.md](NOTICE.md)).

---

## English summary
**Gomitolo** is an offline 3D planner for amigurumi crochet patterns (Android tablet app). Write a
pattern round by round and the piece is built in 3D as you type; join parts (two legs → one body),
color stitches, export to PDF. No accounts, subscriptions or servers. The app checks this
repository's [releases](https://github.com/nickguti/gomitolo/releases) and offers a one-tap update
when a new version is published. MIT licensed — © 2026 nickguti; if you fork it, please credit the
original project and use a different name and icon.
