---
name: js-video
description: >-
  Video animati scritti in JavaScript e renderizzati in MP4 (Playwright + FFmpeg), gratis e in locale: lezioni,
  explainer, quiz, short verticali, mappe mentali. La voce (TTS Edge o registrata e trascritta con Whisper) fa da
  linea del tempo; storyboard da approvare e verifica sui contact sheet prima del render. Trigger: "fai un video su X",
  "video lezione", "short o reel", "quiz video", "anima questo schema".
---

# js-video — video con Claude + JavaScript

**Idea chiave**: un video è una *funzione del tempo*. `scenes.js` descrive cosa disegnare al tempo `t`;
Chromium headless (Playwright) disegna ogni frame, FFmpeg li unisce con l'audio. Stesso `t` ⇒ stesso frame,
quindi ogni fotogramma si può rigenerare e **guardare** (PNG) per verificarlo prima di rendere tutto.

```
SKILL = cartella di questa skill (la radice della repo js-video-engine)
engine/      runtime.js (tempo, cue, temi)  components.js (blocchi grafici)  mindmap.js  index.html  examples/
scripts/     check_deps.py new_project.py transcribe.py tts_edge.py render.mjs contact_sheet.py mux.py compose.py sfx.py
tools/       controlla_copione.py controlla_cue.py copione_a_script.py tavole_storyboard.py monta_clip.py monta_avatar.py ...
profiles/    <caso-d'uso>.md          references/  prompting.md formats.md styles.md components.md qa-checklist.md
```
Esegui Python con `python -I` e gli script per percorso assoluto; la cartella del video non contiene codice di tool.

## Fasi (seguile in ordine, non saltare lo storyboard)

### 0 · Setup (una volta per sessione)
`python -I "$SKILL/scripts/check_deps.py"` → se segna `[!!]` proponi i comandi stampati e, con l'ok dell'utente, eseguili.

### 1 · Raccolta richieste
Leggi il **profilo** giusto in `profiles/` (`explainer-generico.md`, oppure uno nuovo copiato da `_TEMPLATE.md`).
Poi chiedi solo ciò che non è già chiaro:
- formato: lezione 16:9 · short 9:16 · quiz · mappa/schema (vedi `references/formats.md`)
- fonte audio: **voce registrata** (file) · TTS Edge (testo → voce) · nessuna voce (solo grafica + didascalie)
- argomento, pubblico, durata indicativa
- stile/tema (`references/styles.md`) ed eventuali riferimenti (da imitare nella *composizione*, non nel contenuto)

Crea il progetto: `python -I "$SKILL/scripts/new_project.py" <slug> --root videos --format lezione|short [--audio <file>]`
e compila `brief.md`.

### 2 · Audio = linea temporale
- Voce registrata: `python -I "$SKILL/scripts/transcribe.py" <audio> <progetto> [--model medium]`
  → `words.json`, `transcript.txt`, `captions.srt`. Leggi le parole a **bassa confidenza** stampate e correggi
  in `words.json` i termini sbagliati (numeri, sigle): le didascalie mostrano quel testo.
- TTS: scrivi il testo parlato in `<progetto>/script.txt`, mostralo all'utente, controllalo con
  `python -I "$SKILL/tools/controlla_copione.py" <progetto>/script.txt`, poi
  `python -I "$SKILL/scripts/tts_edge.py" <progetto>/script.txt <progetto> --voice it-IT-IsabellaNeural`.
  Con un preprocessore di pronuncia (`--preprocessor` o `JSV_TTS_PREPROCESSOR`) la voce legge la forma parlata e le
  didascalie mostrano il testo originale: **le cue si scrivono nella forma parlata** di `transcript.txt`.
- Nessuna voce: tempi a mano (`duration: <secondi>`), ritmo ~ 2.5 parole/s di testo a schermo.

### 3 · Struttura
Leggi `transcript.txt` e dividi in scene. Scrivi in `brief.md` la tabella scene: id, inizio/fine (o frase-cue),
contenuto, componenti. Ogni concetto detto ⇒ un elemento che appare **quando viene pronunciato** (`at: '@frase esatta'`).
Una scena = un'idea; 6–20 s per scena nelle lezioni, 2–6 s negli short.

### 4 · Storyboard (approvazione obbligatoria prima del render)
Scrivi `<progetto>/scenes.js` partendo dall'esempio del formato (API in `references/components.md`).
- `node "$SKILL/scripts/render.mjs" <progetto> --meta` → controlla che i tempi delle scene coprano l'audio
- `python -I "$SKILL/tools/controlla_cue.py" <progetto>` → cue mancanti o fuori dalla loro scena
- `node "$SKILL/scripts/render.mjs" <progetto> --still scenes` → un PNG per scena + `storyboard/_board.png`
Guarda tu stesso `_board.png` e correggi i difetti evidenti; poi mostralo all'utente e chiedi conferma.
Iterare qui costa secondi; dopo il render costa minuti.

### 5 · Render + ciclo di verifica
1. Contact sheet senza codificare: `render.mjs <progetto> --sheet 24` (o `--sheet scenes`) → leggi `out/sheet.png`.
   Per momenti specifici: `--still 12.5,13,13.5` → `out/stills/`.
2. Applica `references/qa-checklist.md`; correggi `scenes.js`; ripeti (massimo ~3 giri, poi riassumi i difetti residui).
3. Anteprima veloce opzionale: `render.mjs <progetto> --scale 0.5 --fps 15 --out out/preview.mp4`.
4. Render finale: `render.mjs <progetto> --workers 4` → `out/video.mp4`.
5. Anteprima con audio in tempo reale: `render.mjs <progetto> --serve` → `http://127.0.0.1:5173/?play`.

### 6 · Consegna
`python -I "$SKILL/scripts/mux.py" <progetto> [--music <file> --music-vol 0.1]` → `out/final.mp4` (voce normalizzata
−16 LUFS, sottotitoli incorporati). Verifica con `python -I "$SKILL/scripts/contact_sheet.py" <progetto>/out/final.mp4 --n 12`
e `ffprobe`. Riepiloga: durata, risoluzione, scene, percorsi dei file, punti da verificare.

### Effetti sonori (facoltativo)
Gli eventi si dichiarano in `scenes.js`, calcolati dalle stesse costanti dell'animazione:
`defineVideo({ sfx: () => [...] })` con `{ t, type, g?, len?, n? }` (`t` accetta anche `'@frase'`).
Tipi: `whoosh` `thump` `hit` `pop` `tick` `click` `key` `chime` `success` `riser` `drop`.
Il tempo giusto è quando l'elemento **si vede**, non quando inizia l'animazione.
`scripts/sfx.py` li piazza con Real SFX (tool di terzi da installare a parte) e una libreria di suoni CC0
(`tools/openverse.py` per scaricarne).

## Regole del motore (importanti)
- **Determinismo**: niente `Math.random()`, `Date.now()`, `setTimeout`, `requestAnimationFrame` in `scenes.js`.
  Usa `S.rng()` (seed per scena), `S.lt` (tempo locale), `S.pr(at, durata, easing)`; tratto a mano: `S.boil(8)`.
- Coordinate logiche fisse (1920×1080 o 1080×1920); `--scale` cambia solo la risoluzione di uscita.
- Testo ricco nei componenti: `**grassetto accento**`, `==evidenziatore==`, `\n` a capo.
- Cue: `'@frase'` deve combaciare con parole consecutive di `words.json` (accenti e punteggiatura ignorati).
  Se una cue non è trovata il render si ferma con un errore chiaro.
- Un errore in `scenes.js` appare nell'output di `render.mjs` con lo stack: leggilo, non tirare a indovinare.
- Le immagini si dichiarano in `images: { chiave: 'assets/file.png' }` e si disegnano con `C.image`.
- **Mappe mentali animate** (zoom e panoramiche): `include: ['mindmap.js']`, vedi `references/components.md`
  ed `examples/mappa-mentale/`.
- Componenti nuovi: in fondo a `scenes.js` (o copia `components.js` nel progetto: i file del progetto hanno la precedenza).

## Livello sopra clip esterne (video girati o generati con l'AI)
- `transparent: true` in `defineVideo`: niente fondo né texture.
- `data.json` accanto a `scenes.js` (facoltativo) → `JSV.data`, caricato prima di `scenes.js`.
- `render.mjs <progetto> --alpha` → `out/overlay.mov` (PNG con alfa).
- `python -I "$SKILL/scripts/compose.py" <progetto> --base <base.mp4> [--loudnorm]`: sovrappone il livello alla base.
- `tools/monta_clip.py` (clip a tutto schermo nelle pause) e `tools/monta_avatar.py` (avatar in un riquadro).

## Lezioni del metodo (vedi `references/prompting.md`)
1. Il limite raramente è lo sforzo: è il prompt. Specifica durata, tipo, formato, audio, stile.
2. **Storyboard prima del codice**: evita cicli di rigenerazione da ore.
3. Audio prima, grafica dopo: la voce detta i tempi.
4. Verifica sempre i propri frame (contact sheet) prima di dichiarare finito.
5. Riferimenti: si copia la *composizione e lo stile*, mai il contenuto.
