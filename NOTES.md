# Gomitolo — note di progetto

Pianificatore 3D di schemi amigurumi per tablet Android. Offline, senza account.
Stack: TypeScript + React + Vite, Three.js (tappa 2), Capacitor (tappa 7), Vitest, IndexedDB (tappa 6).

## Come riprendere
- `npm install`, poi `npm test` (test del nucleo) e `npm run dev` (app nel browser).
- Il nucleo senza interfaccia è in `src/core/`: si sviluppa e si testa tutto lì.
- Simulazione 3D in `src/sim/` (pura, testabile senza browser), vista Three.js in `src/view/`.
- `npm run dev` apre l'app: schermata "Come vuoi iniziare lo schema?" → editor + 3D.
- Debug in sviluppo: `window.__gomitoloViewer` (scena 3D) e `window.__gomitoloFrames` (ultimo
  fotogramma della simulazione per pezzo).
- Struttura: `src/core` schema, `src/sim` forma 3D, `src/view` Three.js, `src/state` progetto e
  cronologia, `src/editor` tastiera e campo del giro, `src/ui` schermate e pannelli, `src/i18n` testi.

## Ambiente (controllato il 2026-12-17)
- Node 24.12, npm 11.7, git 2.51: ok.
- JDK: 21 e 23 in `C:\Program Files\Java\`. `java` nel PATH è il 23; `JAVA_HOME` non è impostata.
  Per Capacitor/Gradle useremo il **JDK 21** (o il JBR incluso in Android Studio).
- **Android SDK in `D:\Android\Sdk`** (installato nella tappa 7 con gli strumenti a riga di comando
  di Google, licenze accettate con l'ok dell'utente): cmdline-tools 24, platforms/android-37.0,
  build-tools/37.0.0, platform-tools 37.0.3 (`adb`). Non è nella cartella utente perché le cartelle
  create dall'app di Claude in %LOCALAPPDATA% restano private a quell'app.
- Gradle 9.8.2 (scaricato dal wrapper), Android Gradle Plugin 9.4.1, JDK 21 (`C:\Program Files\Java\jdk-21`).

## Stato delle tappe
| # | Tappa | Stato |
|---|---|---|
| 1 | Parser, conteggio punti, errori, test | fatta, approvata |
| 2 | Grafo dei punti e vista 3D di un pezzo | fatta, approvata |
| 3 | Editor con tastiera dedicata e layout tablet | fatta, approvata |
| 4 | Parti unite (test di accettazione 3D) | fatta, approvata |
| 5 | Colori (+ nuovo aspetto della lana) | fatta, approvata |
| 6 | Salvataggio ed esportazione | fatta, approvata |
| 7 | APK di debug | fatta, in attesa di prova sul tablet |

## Decisioni prese

### Modello dati (`src/core/types.ts`)
- `Project → Piece[] → Line[]`. Una riga è `part` (inizio di una parte, con il suo tipo di inizio),
  `round` (uno o più giri: `span`, es. R4-6 = 3) o `note`.
- Il giro è salvato come **IR indipendente dalla lingua** (`Instr[]`), più il testo originale `raw`.
  Il testo mostrato si rigenera dall'IR nella lingua scelta: cambiare lingua traduce gli schemi.
  Se il testo non si capisce, `ir = null` e resta `raw` (nulla va perso).
- Un lavoro elementare è `{ st, take, make, n, src }`: sc 1→1, inc 1→2, "3 mb nello stesso punto" 1→3,
  dec 2→1, sc3tog 3→1, anello 0→1. `n = 'rest'` = "in ogni punto / around".
- Sorgenti: giro precedente, anello, ultimo giro della parte N, catenella a ponte lato A / lato B.

### Parser (`normalize.ts`, `parseRound.ts`)
- Un solo parser per tutte le lingue: prima i nomi dei punti diventano token canonici
  (mb/pb/sc → `sc`, aum → `inc`, dim/dism/invdec → `dec`, cat/cad → `ch` ...), poi le frasi
  ("nell'anello", "attorno alla parte 1", "sull'altro lato della catenella", "in ogni punto" ...)
  diventano token speciali, poi una grammatica a discesa ricorsiva.
- Accetta: `6sc`, `sc 18`, `sc x18`, `inc x6`, `6 inc`, `(sc, inc) x6`, `[..] x6`, `*..* x6`,
  `6 volte/veces/times`, `rep from * 5 more times`, `3 sc in next st`, `sc in next 3 st`, `sc2tog`,
  `BLO/asola post./lazada trasera`, `slst to join`, `turn`, `sk 2`, `in 2nd ch from hook`,
  conteggio dichiarato finale `(18)`, `[18 st]`, `= 18`, commenti tra parentesi senza punti.
- Etichette: R/Rnd/Round/Row, G/Giro/Riga, V/Vuelta/Fila; intervalli `4-6`, `4 a 6`, `4 to 6`.
- Riformattazione automatica: unisce lavori uguali consecutivi, srotola ripetizioni banali,
  nel primo giro di una parte ad anello `6 sc` → `6 sc in ring`; il conteggio dichiarato
  sparisce se giusto, resta (con errore) se sbagliato.
- **Etichetta dei giri per lingua: R (inglese), G (italiano), V (spagnolo).** Da confermare.
- Numerazione: automatica in base alla posizione; se il numero scritto è diverso l'editor
  riceve un avviso "rinumerato" (`commitRoundText().notice`).

### Valutazione (`evaluate.ts`)
- Espande lo schema in un **grafo di punti** (`Stitch`: genitori nel giro sotto, punto precedente
  sul filo, flag anello / catenella di base / ponte / catenella iniziale). È la base della vista 3D.
- Conteggio = punti prodotti, esclusi: catenella a ponte (lavorata nello stesso giro) e catenella
  iniziale non lavorata (catenella per girare). Una catenella in mezzo al giro e non lavorata conta
  (es. asole).
- Giro di unione: se un giro lavora su un'altra parte, le parti coinvolte diventano un pezzo unico
  (chiave "1+2"); i giri continuano dal numero più alto + 1.
- Catenella a ponte: lato A percorso al contrario, lato B in avanti (serve al 3D).
- Ovale su catenella di N: 2(N-1)-1 posti (la prima catenella dall'uncinetto ha due lati, l'ultima uno).
- Catenella in righe: N-1 posti (si salta la prima), oppure secondo "nella Na cat dall'uncinetto".
  Le righe si lavorano al contrario rispetto alla precedente.
- Un giro non interpretabile rende "sconosciuto" il conteggio successivo invece di generare errori
  a cascata.

### Modelli (`templates.ts`)
- Sfera S/M/L = massimo 18/24/36 punti; M è esattamente la palla 6,12,18,24,24,24,18,12,6.
- Cilindro: disco + un giro in asola posteriore + giri dritti. Cerchio piatto: solo aumenti.

### Import di testo incollato (`patternText.ts`)
- Riconosce intestazioni di parte: "Part 2", "Gamba 1: 6 mb nell'anello", "Part 1 - Head: magic ring",
  titoli semplici ("Head", "Ears (make 2)", "Ear: magic ring"). Un giro che riparte da 1 apre una nuova parte.
- "Row 1: ch 11, sc in 2nd ch from hook..." diventa un inizio a catenella (ovale se usa l'altro lato).
  **"ch 2, 6 sc in 2nd ch from hook" diventa anello magico** (equivalente; scelta voluta).
- Le righe solo "taglia il filo / fasten off / rematar" sono note che si traducono.
- L'esportazione in testo scrive il conteggio una volta sola, "(12)", e si reimporta identica.

### Vista 3D (tappa 2)
- **Grafo di simulazione** (`sim/graph.ts`): un nodo per punto (le catenelle per girare sono escluse) più
  un nodo virtuale al centro di ogni anello magico. Vincoli di distanza: lungo il giro (larghezza 1),
  verso il genitore (altezza: mb 0,96, mma 1,44, ma 1,92, mbss 0,5), diagonali, rigidità lungo il giro
  (corda del cerchio ideale) e verso il nonno. Superficie di fondo a triangoli con verso coerente.
- **Impaginazione iniziale** (`sim/layout.ts`): giri come "stadi" (cerchio per anello e catenella
  chiusa; due tratti dritti + due semicerchi per l'ovale) con perimetro = punti × larghezza; altezza
  ricavata dalla differenza di raggio (6 aumenti a giro → piatto). Righe e giri dopo un'unione: sopra
  i genitori. Le lunghezze a riposo verso il giro sotto si calibrano sullo spostamento laterale
  ideale letto dall'impaginazione (senza questo il disco si increspa).
- **Rilassamento** (`sim/relax.ts`, PBD Gauss-Seidel con inerzia 0,55) in un Web Worker
  (`sim/relax.worker.ts`), che manda le posizioni a ogni fotogramma e si ferma quando la forma è ferma.
  Repulsione tra punti non collegati (griglia spaziale) contro le compenetrazioni.
- **Imbottitura**: pressione = 1 − ultimo giro / giro più largo (disco e tubo aperti: 0; palla: 0,75).
  Spinge lungo la normale esterna e allunga del 30% × pressione i legami verso il giro sotto, perché
  imbottendo le maglie si aprono in altezza. Senza questo la palla 6..24..6 viene schiacciata (0,66).
- **Ripartenza fluida**: ogni nodo ha una chiave stabile (riga dello schema + giro nella riga +
  posizione); a ogni modifica i punti noti partono da dove erano, i nuovi seguono i vicini; se si
  riconosce meno di metà dei punti si riparte dall'impaginazione pulita. Serve che le righe abbiano
  id stabili (l'editor della tappa 3 li avrà; la pagina di prova usa l'indice della riga).
- **Resa**: `InstancedMesh` di "V" (due capsule) orientate con tangente/su/normale del punto e
  centrate a metà tra il punto e il giro sotto; superficie di fondo più scura; sfondo crema, griglia,
  ombra morbida (PCF). Si disegna solo quando cambia qualcosa. Inquadratura automatica a forma assestata.
- **Comandi**: un dito ruota, due dita spostano e zoomano (OrbitControls). Tocco breve su un punto:
  etichetta "Giro 11 · punto 18 · maglia bassa", il punto si colora e la riga si evidenzia.
- Palette: crema #F6F0E8, inchiostro #3B2F2A, terracotta #C8553D, salvia #5B8C85, filato #E9B48A.
  Icona: gomitolo terracotta (`public/favicon.svg`).

### Editor (tappa 3)
- **Stato**: `state/project.ts` (operazioni pure: aggiungi giro/nota/parte/pezzo, rinomina, mostra/
  nascondi, elimina, intervallo di giri, inizio della parte) + `state/history.ts` (annulla/ripeti a
  istantanee, max 200 passi). Ogni conferma di un giro è un passo; il testo mentre scrivi no.
- **Anteprima mentre scrivi**: il giro in corso viene interpretato a ogni tasto; conteggi subito,
  3D dopo 300 ms di pausa. Il passo nella cronologia si crea con ↵, "Fatto" o toccando un'altra riga.
- **Riga vuota**: un giro appena aggiunto e vuoto mostra il numero ma non conta e non dà errori;
  "Fatto" toglie i giri lasciati vuoti.
- **Tastiera dedicata** (`editor/Keyboard.tsx`, logica in `editor/keys.ts`): cifre; mb aum dim cat
  mbss mma ma (o pb/sc… secondo la lingua); ( ) , x; "in ogni punto"; "anello"; ⌫ (cancella una
  parola intera, si ripete tenendo premuto); ‹ ›; spazio; ↵ (giro successivo, o ne crea uno);
  Fatto; ABC (tastiera di Android, per chi la vuole). Spazi automatici: "6"+"mb" → "6 mb",
  "aum"+"x"+"6" → "aum x6". Il campo è un `<input inputMode="none">`: cursore vero, niente
  tastiera di sistema. I tasti agiscono al pointerdown e non tolgono il fuoco al campo.
- **Intervalli**: l'etichetta (G4-6) non si scrive: sotto il giro attivo c'è "giri − N +".
  Scritta a mano con la tastiera di sistema ("R4-6: 18 sc") funziona comunque.
- **Problemi**: indicatore in basso ("Nessun problema" / "N problemi"); toccandolo porta alla riga
  sbagliata (anche in un altro pezzo) con la spiegazione sotto; tocchi successivi = problema dopo.
- **Pezzi**: schede in alto con nome e occhio (mostra/nascondi). Tocco sulla scheda attiva = rinomina
  o elimina (con conferma, si può annullare). "+ nuovo pezzo" riapre la scelta dell'inizio.
  Nel 3D i pezzi visibili stanno affiancati; ognuno ha la sua simulazione (un Web Worker per pezzo).
- **Parti**: "+ parte da unire" aggiunge "Parte N · anello magico" con un giro vuoto; toccando
  l'intestazione si cambiano nome e inizio (anello, catenella in righe/in tondo, ovale).
- **3D**: tocco su un punto → etichetta, scheda del pezzo e riga evidenziata. Il tocco vale anche sulla
  superficie tra le V (punto più vicino del triangolo). I pezzi piatti si girano col dritto verso l'alto.
  Se il modello cresce o si restringe molto, la camera si reinquadra dolcemente (non mentre lo tocchi).
- **Layout**: orizzontale = schema a sinistra (~34%, richiudibile con l'icona del pannello), 3D a
  destra; verticale = 3D sopra, schema sotto, con il 3D che si riduce quando la tastiera è aperta.
  Pulsanti ≥ 48 px, niente hover né tasto destro. Ctrl+Z / Ctrl+Y sul PC.
- **Lingua**: ingranaggio → Impostazioni (anche sulla schermata iniziale: IT/ES/EN). Si ricorda in
  `localStorage`; il progetto la registra in `project.lang`.

### Parti unite (tappa 4)
- **Impaginazione dell'unione** (`sim/layout.ts`): le parti stanno affiancate lungo x, distanziate
  quanto è lunga la catenella a ponte (raggio calcolato solo dai giri propri di ogni parte). Prima del
  giro di unione ogni parte ruota sul suo asse in modo che il punto da cui parte il lavoro su di essa
  (il primo punto del suo ultimo giro) guardi verso l'altra: così la catenella nasce corta e non
  attraversa una gamba. Senza questo la catenella partiva stirata del 279% e le diagonali, calibrate
  su quella posizione, la tenevano tesa.
- **Orientamento** (`sim/orient.ts`): nella vista ogni pezzo si mostra con l'inizio (giro 1) in
  basso e l'ultimo giro in alto → gambe giù, corpo su. I pezzi piatti (disco, righe) stanno coricati
  con il dritto in su (normale del piano dagli assi principali). Rotazione raggiunta dolcemente.
- **Risultato** (`sim/__tests__/legs.test.ts`): gambe sotto il corpo e verticali (asse > 0,75 verso
  l'alto), separate (nessun punto di una gamba a meno di 1 dall'altra), tondeggianti (sezione del
  giro 5 quasi circolare), vincoli rispettati, nessuna compenetrazione. Il corpo dello schema di
  prova finisce aperto a 36 punti, per questo in cima si vede l'apertura.
- **Editor**: "+ giro di unione" compare quando nel pezzo ci sono almeno due parti non ancora unite
  e inserisce "4 cat, mb attorno alla parte 1, mb in ogni cat, mb attorno alla parte 2, mb sull'altro
  lato delle cat" (modificabile). Toccando l'intestazione della Parte 2: "Copia i giri di Parte 1"
  (sostituisce i giri vuoti, copia anche il tipo di inizio). Con più parti la tastiera mostra una riga
  in più: "parte", "ogni cat", "altro lato".
- Solo in sviluppo: `window.__gomitoloLoad(testo)` carica uno schema scritto come testo nell'editor.

### Colori (tappa 5)
- **Dove stanno** (`core/types.ts`): nelle righe dello schema. `RoundLine.colors` = { "k:i" → #RRGGBB }
  (giro k della riga, punto i nel giro, nell'ordine dei punti prodotti); `PartLine.colors` per la
  catenella di base. I colori restano quando si cambia il testo del giro (anche il numero di punti:
  quelli in più restano senza colore), si annullano con "Annulla" e non dipendono dalla lingua.
- **Selezione** (`state/colors.ts`): chiavi "pezzo|L|riga|k|i" / "pezzo|P|parte|i". Modalità Punto,
  Giro, Parte (la parte del punto toccato: gamba 1, gamba 2 o il corpo unito "1+2"), Tutto.
  Tocco = aggiungi, pressione lunga (520 ms) = togli, sia nel 3D sia sulle righe del pannello.
  "Seleziona tutto" prende tutti i pezzi visibili.
- **Divisione automatica**: se dopo il colore i giri di una riga G4-6 non sono più uguali, la riga si
  divide in gruppi consecutivi uguali (G4 + G5-6, oppure G4 + G5 + G6) e compare l'avviso "Ho diviso
  G4-6 in G4 e G5-6". Le righe nuove ricordano l'origine (`RoundLine.origin`) così la forma 3D non
  riparte da capo.
- **Pannello Colora** (icona tavolozza in alto): modalità, conteggio dei punti selezionati, 16 colori
  rapidi, "Usati di recente" (8, ricordati nel dispositivo), colore libero (selettore + HEX), "Rimuovi
  colore". Toccare un colore lo applica subito alla selezione. Accanto a ogni riga, una barretta con i
  colori usati (a strisce se più d'uno). Nel 3D i punti selezionati hanno un pallino terracotta.

### Aspetto della lana (tappa 5, su richiesta)
- La maglia è fatta di due "chicchi" di filato paffuti (capsule) inclinati a V che si toccano; ogni
  maglia viene scalata sulla distanza reale dal giro sotto e dalle vicine, così il tessuto resta fitto
  anche quando l'imbottitura lo allunga. Il fondo tra le maglie è dello stesso colore ma in ombra.
- Materiale fisico opaco con trama dei capi ritorti (texture generata, niente immagini esterne), un
  rilievo leggero e poca peluria (sheen). Luce d'ambiente morbida (RoomEnvironment), ombre sfumate
  (VSM), tone mapping "Neutral" per non sbiadire i colori. Codice in `view/yarn.ts`.
- La posizione e la rotazione dei pezzi ora arrivano sempre a destinazione (animate nel ciclo di
  disegno), anche quando la simulazione si ferma presto.

### Salvataggio ed esportazione (tappa 6)
- **Archivio** (`storage/db.ts`): IndexedDB "gomitolo", archivi `projects` (il progetto intero) e
  `thumbs` (anteprima JPEG 400×300). Salvataggio automatico 0,7 s dopo ogni modifica ("✓ Salvato" in
  alto), anteprima al massimo ogni 4 s e quando si torna all'elenco. All'avvio si riapre l'ultimo
  progetto aperto (`localStorage gomitolo.last`); dall'elenco si apre, si duplica ("… (copia)"), si
  elimina con conferma (non annullabile), si importa un .json. Senza progetti si parte dalla scelta
  dell'inizio.
- **File .json** (`storage/file.ts`): `{ format: "gomitolo", version: 1, exportedAt, project }`.
  L'importazione controlla ogni riga, ricava di nuovo lo schema interno dal testo se è rovinato,
  dà sempre un id nuovo (non sovrascrive) e rifiuta con un motivo chiaro: non è JSON, non è Gomitolo,
  versione più recente, file danneggiato.
- **PDF** (`export/pdf.ts`, jsPDF, tutto offline): titolo, data, foto del modello (JPEG 1400×1050),
  pezzi con parti, giri (numero di punti a destra, quadratini dei colori), note, "Da controllare" con
  i problemi, legenda delle abbreviazioni nella lingua scelta, numero di pagina. ~150 KB.
- **PNG**: foto 1600×1200 del modello. La foto inquadra tutti i pezzi dalla direzione da cui li stai
  guardando, poi rimette la vista com'era (`SceneViewer.snapshot`).
- **Condivisione** (`platform/share.ts`): menu di condivisione del sistema (Web Share con file) se
  disponibile, altrimenti scaricamento. Nella tappa 7 l'app Android registra la condivisione nativa
  con `registerNativeShare`.

### APK Android (tappa 7)
- **Capacitor 9**: `capacitor.config.ts` (appId `app.gomitolo.planner`, nome Gomitolo, `webDir: dist`),
  progetto nativo in `android/`. minSdk 26 (Android 8.0), target/compile 37.
- **Comando unico**: `npm run apk` (`scripts/build-apk.mjs`): build web → `cap sync android` →
  `gradlew assembleDebug` → copia in `Gomitolo-debug.apk` (ignorato da git). Usa da solo JDK 21 e
  `D:\Android\Sdk` se le variabili non sono impostate; `android/local.properties` punta all'SDK.
  Nota: si chiama gradlew con il percorso completo perché qui `cmd` non cerca nella cartella corrente.
- **Nativo** (`src/platform/native.ts`): nell'app i file esportati si scrivono nella cache
  (Filesystem) e si aprono nel menu Condividi di Android (Share). Nel browser non fa nulla.
- **Android**: icona adattiva vettoriale (gomitolo terracotta su crema, anche monocromatica per Android
  13+), avvio crema con il gomitolo, barre di sistema chiare, `adjustResize` per la tastiera di sistema
  (tasto ABC). **Nessun permesso**: tolto INTERNET, l'app è tutta offline. Rotazione libera.
- **Installazione**: istruzioni in `INSTALLA-SUL-TABLET.md` (senza cavo dal file manager, o con
  `adb install -r`). I progetti vivono solo nell'app: disinstallando si perdono (esportare in .json).

### Feedback 1 dell'utente (dopo la tappa 7): "non si capisce come si fa", "la tastiera non si abbassa"
- **Giri pronti** (`editor/suggest.ts`): sopra la tastiera, i giri più comuni calcolati dal giro
  precedente della stessa parte (primo giro: 6/8/5 mb nell'anello; poi aumenti da 6, tutto dritto,
  diminuzioni da 6, raddoppio/dimezzamento per giri piccoli; catenella e ovale: il primo giro
  classico). Ognuno mostra "→ N punti"; un tocco scrive il giro intero. Testati col valutatore vero.
- **Riga di stato** sopra la tastiera: "= 12 punti" o la spiegazione del problema del giro in corso;
  a giro vuoto una frase guida.
- **Tasti dei punti** con il nome per esteso sotto la sigla (mb/bassa, aum/aumento...).
- **Nascondi tastiera**: lascia una barretta con stato, "Mostra tastiera", "Giro dopo ↵", "Fatto".
  Mentre la tastiera è aperta si nascondono i pulsanti "+ giro…" e la barra problemi (più spazio).
- **Aiuto in 3 passi** nei progetti con meno di 3 giri, finché non si tocca "Ho capito".
- Corretto: tocchi molto rapidi sulla tastiera potevano perdere un tasto (il campo ora tiene il testo
  aggiornato a ogni tasto).

### Feedback 2: resa 3D (forma, punto, sottofondo, materiale) — in attesa di ok
Riferimento dell'utente: amigurumi di lana con V paffute in file, solchi in ombra (solo la lana, non
interfaccia o marchio). Lavoro fatto in quest'ordine:
1. **Forma.** Con "8 mb nell'anello, aum in ogni punto, mb in ogni punto" il pezzo si accartocciava.
   Cause: il centro dell'anello tirava i punti del giro 1 a un'altezza di punto (0,96) mentre 8 punti
   stanno su un raggio di 1,27; anche la rigidità verticale dal centro era sbagliata; nel giro 2 (8→16)
   il raggio cresce più dell'altezza del punto e i "genitori" erano troppo corti; nessun vincolo teneva
   il giro rotondo. Correzioni (`sim/graph.ts`, `sim/layout.ts`): anello e rigidità dal centro calibrati
   sull'impaginazione ideale; genitori allungabili fino a 1,5 h quando il giro deve allargarsi; nuovi
   vincoli **C_HOOP** (corde a 1/2, 1/4, 1/8 di giro) che tengono ogni giro chiuso un anello regolare
   (non sui giri in righe né su quelli delle parti unite). Test: `sim/__tests__/rings.test.ts` (coppa
   8/16/16, coppa alta, anello da 10, palla, disco, tubo): vicini entro il 25% della distanza ideale,
   nessun punto nell'apertura in cima, raggio del giro quasi costante.
   **Vista di debug del grafo**: aprire l'app con `?grafo` nell'indirizzo (o
   `__gomitoloViewer.setDebugGraph(true)` in sviluppo): solo nodi e collegamenti (blu = lungo il filo,
   rosso = verso il giro sotto, viola = anello; `DEBUG_ALL_LINKS` per vedere anche le rigidità).
2. **Punto.** Niente capsule: ogni maglia sono **due gambe** (TubeGeometry lungo una curva che si
   gonfia verso l'esterno, estremità arrotondate) in un InstancedMesh (2 istanze per maglia). Ogni gamba
   va dal suo punto sotto (nelle diminuzioni le due gambe partono dai due punti sotto) all'angolo in
   alto, al 40% della distanza dal punto vicino: le V si aprono a ventaglio negli aumenti e si stringono
   nelle diminuzioni senza buchi. Sovrapposizione: gambe allungate del 22% e spessore 0,29 della
   larghezza (cresce se l'imbottitura allunga la maglia). Faccia sempre verso l'esterno (normale del
   punto); sollevata dove il lavoro si piega (bordo fondo/parete) per non bucare la superficie.
   Bug trovato: la base (tangente, su, normale) era sinistrorsa → si vedeva l'interno dei tubi ("nastri").
   L'ultimo giro di un pezzo imbottito si stringe verso il centro (chiusura a fine lavoro).
3. **Sottofondo.** `view/surface.ts`: la rete dei punti suddivisa due volte con tassellazione di Phong
   (liscia, niente facce piatte), rientrata di 0,2 sotto le maglie, colore del filo più scuro
   (×0,36 lineare ≈ 70% a vista: fa da solco in ombra), visibile anche dentro; nei pezzi imbottiti
   l'ultimo giro è chiuso.
4. **Materiale.** MeshPhysicalMaterial opaco (roughness 0,9), normal map generata dei capi ritorti
   (4 capi, 7 giri per gamba, fibre), leggera variazione di colore nei solchi, poca peluria (sheen);
   ombra di contatto nei colori dei vertici (retro del filo e piede della V); luci un po' più direzionali.
Scatti in `docs/screenshots/` (coppa 8/16/16, palla, disco).

### Aggiornamenti dall'app e progetto open source (dopo la tappa 7)
- Progetto pubblico su https://github.com/nickguti/gomitolo (licenza MIT, `LICENSE`, `NOTICE.md` con la
  firma dell'autore; "Creato da nickguti" nelle Impostazioni, piè di pagina del PDF, avviso in
  `src/main.tsx`, `package.json`, meta della pagina).
- **Aggiornamento dall'app**: `platform/update.ts` chiede a GitHub l'ultima release
  (`api.github.com/repos/nickguti/gomitolo/releases/latest`), confronta il tag (vX.Y.Z) con la versione
  dell'app (`__APP_VERSION__` da package.json). Se è più nuova: finestra con le novità e tasto Aggiorna
  (`ui/UpdateDialog.tsx`, `ui/useUpdater.ts`; controllo automatico 2,5 s dopo l'avvio, solo nell'APK;
  "Più tardi" vale fino alla chiusura dell'app). Il download e l'installazione li fa il plugin nativo
  `AppInstallerPlugin.java` (solo indirizzi https di GitHub, SHA-256 dalla release se c'è, FileProvider,
  intent di installazione; se manca il permesso "installa app" apre la schermata giusta e dice di
  riprovare). Android controlla comunque la firma.
- Permessi aggiunti all'APK: INTERNET (solo controllo/download aggiornamenti) e REQUEST_INSTALL_PACKAGES.
  L'app resta completamente offline per il resto.
- Versione: una sola fonte, `package.json`; `android/app/build.gradle` la legge
  (versionCode = maggiore×10000 + minore×100 + patch, quindi 0.2.0 → 200; la 1 installata prima era 1).
- **Pubblicare**: `npm run release -- patch|minor|major|x.y.z` (`scripts/release.mjs`): legge le novità da
  `CHANGELOG.md` ("## Prossima versione"), esegue tsc e test, alza la versione, costruisce l'APK,
  commit + tag + push, `gh release create` con l'APK. Serve git pulito e `gh` collegato.
- **La chiave di firma è quella di debug** di questo PC (`~/.android/debug.keystore`): va conservata,
  altrimenti gli utenti non possono aggiornare sopra (dovrebbero disinstallare e perdere i progetti).
- Provare la finestra nel browser (solo sviluppo): `/?versione=0.1.0` simula una versione vecchia.
- Test: `platform/__tests__/update.test.ts` (versioni, scelta della release, note, controllo online
  con fetch finto). Il download/installazione nativo non è provato su un dispositivo vero.

### Modo di lavorare
- Subagenti e workflow girano sempre con **Sonnet** (richiesta dell'utente, per la quota).

## Test (`npm test`: 259 test, tutti verdi; `npx tsc -b` pulito)
- `src/storage/__tests__/storage.test.ts` (IndexedDB finto): salva, elenca, ricarica, duplica, elimina;
  .json andata e ritorno con colori, file non validi, schema rovinato ricostruito, nome file pulito.
- `src/export/__tests__/pdf.test.ts`: il PDF si genera e va su più pagine.
- `src/state/__tests__/colors.test.ts`: selezione per punto/giro/parte/tutto, divisione G4-6, colori che
  restano dopo una modifica, rimozione, chiavi 3D stabili dopo la divisione, HEX e recenti.
- `src/sim/__tests__/legs.test.ts`: test di accettazione 3D delle gambe unite.
- `src/state/__tests__/join.test.ts`: test di accettazione fatto come nell'editor (copia giri, giro
  di unione pronto) → 6…18, 44, 40, 36, numeri dei giri 1-6, 1-6, 7-12.
- `src/editor/__tests__/keys.test.ts`: tastiera (spazi automatici, cancella, cursore, tasti per lingua).
- `src/state/__tests__/project.test.ts`: operazioni sul progetto e annulla/ripeti.
- `src/sim/__tests__/shape.test.ts`: grafo (genitori di aumenti/diminuzioni, pressione), disco piatto
  (spessore < 15% del diametro), palla (assi principali ≥ 0,8), cilindro, ovale, niente compenetrazioni,
  ripartenza dalle posizioni precedenti.
- `src/core/__tests__/acceptance.test.ts`: test di accettazione (gambe unite) in inglese, italiano e
  spagnolo; palla; disco; integrità del grafo del giro di unione.
- `src/core/__tests__/syntax.test.ts`: sintassi, riformattazione, andata e ritorno nelle 3 lingue,
  errori, inizi diversi, modelli.
- `src/core/__tests__/review/`: 161 casi trovati dalla revisione avversariale (4 agenti: inglese,
  italiano/spagnolo, valutatore, formattazione). Avevano trovato 49 difetti reali, tutti corretti, tra cui:
  "Rnd 1 - 6 sc" letto come intervallo, "rep from * around", "do not join", "6 sc2tog", "sk 2 sc",
  "(x6)", "dim invisibile", "2° giro", "Dal giro 4 al 6", "ripetere", "fino agli ultimi 2 punti",
  catenella finale "ch 1, turn", numerazione dopo l'unione di parti di lunghezza diversa,
  messaggi italiani ("sulla parte 1", "1 resta non lavorato").

## Problemi aperti
- Aggiornamento dall'app: mai provato su un tablet vero (download, permesso "installa app", conferma di
  Android). Il primo aggiornamento reale sarà la prova: se non parte, installare a mano sopra l'APK vecchio.
- Feedback 2: il corpo delle gambe unite si stringe un po' al centro (i cerchi regolari non valgono
  per i giri delle parti unite, che non sono cerchi). Nel fondo della coppa si vede qualche puntino
  chiaro vicino all'anello. Con pochi punti per giro (palla da 24) le V sono grandi e la palla in
  prospettiva sembra un po' a cipolla; i giri misurati sono simmetrici.
- Feedback 2: prestazioni da verificare sul tablet (2 tubi da ~360 triangoli per maglia + superficie
  suddivisa 16×).
- Tappa 7: l'APK non è ancora stato provato su un tablet vero né su un emulatore (nessuna immagine di
  sistema installata). Da verificare: tastiera dedicata senza tastiera di Android (inputMode none nel
  WebView), prestazioni del 3D, menu Condividi, salvataggio dopo chiusura/riapertura.
- Gradle avvisa di funzioni deprecate (incompatibili con Gradle 10): vengono dal modello di Capacitor.
- Tappa 6: nel browser del PC la condivisione diventa uno scaricamento (Chrome desktop non condivide
  file); il menu Condividi di Android arriva con la tappa 7. Non provato su tablet.
- Tappa 6: il PDF usa il carattere standard Helvetica (accenti italiani e spagnoli ok; simboli rari
  come → vengono sostituiti).
- Tappa 5: dopo una divisione della riga la selezione si svuota (le chiavi dei giri divisi cambiano).
- Tappa 3: le righe non si possono ancora spostare su/giù (si eliminano e si riscrivono).
- Tappa 3: provata nel browser del PC con tocchi simulati; sul tablet vero va verificato che
  `inputMode="none"` tenga chiusa la tastiera di Android dentro Capacitor (tappa 7).
- Tappa 4: la catenella a ponte a forma assestata resta allungata di circa il 20% (la pressione
  dell'imbottitura apre il cavallo); visivamente va bene.
- Tappa 4: "+ giro di unione" unisce due parti alla volta (le prime due non unite); con tre o più
  parti il giro di unione va scritto a mano (funziona, ma non c'è il pulsante pronto).
- Orientamento: "inizio in basso" vale per tutti i pezzi; una testa lavorata dall'alto si vede
  capovolta (in futuro: pulsante per girarla).
- Tappa 2: le catenelle (base dell'ovale, ponte) sono disegnate come V come le altre maglie; la prima
  catenella saltata dell'ovale penzola un po'.
- Tappa 2: il pacchetto JS è ~600 kB per via di Three.js (avviso di Vite, nessun problema offline).
- Etichette per lingua R/G/V: da confermare con l'utente.
- Il parser non gestisce ancora: punti speciali (popcorn, bobble, puff, picot), "2 sc in same st" su
  più giri con conteggi diversi dentro un intervallo, giri di unione con punti contati a mano su una
  sola parte (es. "9 sc on part 1" senza completarla: viene segnalato come errore).
- Un titolo di sezione a una parola che precede direttamente un giro "R1" viene preso come nome
  della parte (voluto), ma frasi brevi tipo "Stuff lightly" senza punto finale potrebbero esserlo
  per sbaglio (le parole d'azione più comuni sono escluse).
