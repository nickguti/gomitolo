# Installare Gomitolo sul tablet Android

Serve Android 8.0 o più recente. L'APK è "di debug": firmato con la chiave di prova di chi lo
pubblica, va bene per uso personale ma non per il Play Store.

## Installare (la prima volta)

1. Dal tablet apri **https://github.com/nickguti/gomitolo/releases/latest**.
2. Scarica il file **`Gomitolo-vX.Y.Z.apk`** e toccalo (dalle notifiche o dall'app *File → Download*).
3. La prima volta Android chiede di **consentire l'installazione da questa fonte** (il browser o l'app
   File): tocca *Impostazioni*, attiva **"Consenti da questa fonte"** e torna indietro.
4. Tocca **Installa**. Se compare un avviso di Play Protect ("app non riconosciuta"), tocca
   *Altri dettagli → Installa comunque*: succede con tutte le app non scaricate dal Play Store.
5. Trovi **Gomitolo** tra le app, con l'icona del gomitolo terracotta.

## Aggiornare

**Dall'app, senza scaricare niente a mano.** Quando viene pubblicata una versione nuova, aprendo
Gomitolo (con la rete attiva) compare **"Nuova versione disponibile"** con le novità:

1. Tocca **Aggiorna**: l'app scarica l'aggiornamento (qualche MB).
2. Alla prima volta Android chiede il permesso di installare app **da Gomitolo**: attiva
   *"Consenti da questa fonte"*, torna nell'app e tocca di nuovo *Aggiorna*.
3. Android mostra la conferma: tocca **Installa**. L'app si riapre aggiornata e **i progetti restano**.

Se hai scelto *Più tardi*, il controllo si ripete alla prossima apertura. Puoi anche controllare
subito da **Impostazioni → Controlla aggiornamenti** (o dalla schermata iniziale).

Se l'aggiornamento non parte, scarica a mano l'ultimo APK dalla pagina delle release e installalo
**sopra** quello che hai: i progetti restano (non disinstallare prima l'app: si perderebbero).

## Per chi sviluppa: installare con cavo e `adb`
1. Sul tablet: *Impostazioni → Info tablet* → tocca **7 volte "Numero build"**, poi in
   *Opzioni sviluppatore* attiva **Debug USB** e accetta la richiesta quando colleghi il cavo.
2. Dal PC, nella cartella del progetto (dopo `npm run apk`):

```powershell
adb devices
adb install -r Gomitolo-debug.apk
```

`-r` aggiorna l'app se è già installata, senza perdere i progetti, purché l'APK sia firmato con la
stessa chiave (vedi [docs/SVILUPPO.md](docs/SVILUPPO.md), "La chiave di firma").
