# Metodo (dal video "Claude Now Does Video (FOR FREE) Thanks To JavaScript" — Chase AI)

## Il principio
Claude non "genera" video: scrive **che cos'è** il video, cioè una funzione `t -> frame`.
60 (o 30) frame al secondo resi da un browser headless, uniti da FFmpeg. L'audio è a sua volta una linea temporale.
Siccome ogni frame è riproducibile, Claude può **guardare** i propri frame e correggere la funzione.

## Livello 1 — Prompt
- Il limite di solito non è lo sforzo/il modello: con un prompt chiaro anche un effort basso produce buoni risultati.
- Un buon brief contiene: **durata**, **tipo** (explainer animato, quiz, show reel, demo prodotto),
  **formato** (16:9 / 9:16 / 1:1), "**in JavaScript**", **audio** (voce/musica/sintetico), **stile**.
- **Storyboard prima del codice**: fotogrammi chiave dei momenti principali, approvati dall'utente.
  Il caso peggiore è un render da 20+ minuti scartato → cicli di ore. Lo storyboard costa secondi.

## Livello 2 — Strumenti e ciclo di verifica
- Playwright = browser headless con cui Claude vede i frame; FFmpeg = unione + audio.
- Due strategie audio:
  1. **audio prima** (consigliata per lezioni): voce registrata/TTS → trascrizione con timestamp → la grafica segue la voce;
  2. grafica prima → audio dopo (musica, effetti).
- Chiusura obbligatoria: *"prima di dire che hai finito estrai un contact sheet, guardalo, correggi, rirenderizza, ripeti"*.

Esempio di prompt "livello 2" (se si lavora senza skill):
> Crea un explainer animato di 45 s in 16:9 su <argomento>, in JavaScript. Ecco la voce `voice.mp3`: sincronizza la grafica
> alla narrazione. Prima mostrami uno storyboard di 6 fotogrammi. Renderizza in MP4 con Playwright e FFmpeg. Prima di
> considerarlo finito estrai un contact sheet con ffmpeg, guardalo, correggi i problemi, rirenderizza e ripeti.

## Livello 3 — Riferimenti
- **Immagine di riferimento**: "inserisci questa immagine" oppure "copia questa estetica" (palette, tratto, tipografia,
  texture, densità). Traducila in un tema: `themeOverrides` + texture + scelte di layout (vedi styles.md).
- **Video di riferimento**: copia la **composizione** (ritmo dei tagli, gerarchia, movimento, transizioni) con contenuti propri.
  Per analizzare un video di riferimento: estrai un contact sheet con `contact_sheet.py <ref.mp4> --n 24` e descrivi
  il pattern (durata media delle inquadrature, tipo di entrate, posizione dei testi) prima di scrivere codice.
- Dove cercare ispirazione: raccolte di video "motion graphics" fatti con Claude, profili di creator su X/Twitter, Dribbble.

## Livello 4 — Skill
Codificare il processo: raccolta richieste → storia/script → storyboard → codice → verifica → consegna,
con stili predefiniti + stili personalizzati da riferimento, e controllo automatico delle dipendenze.
Questa skill è quella codifica, con l'aggiunta dei **profili** per caso d'uso.
