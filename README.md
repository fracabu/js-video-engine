# js-video-engine

**Video animati scritti in JavaScript e renderizzati in MP4.** Gratis, in locale, senza editor video:
lezioni, explainer, quiz, short verticali, mappe mentali.

<p align="center"><img src="docs/mappa-mentale.gif" width="720" alt="Mappa mentale animata con telecamera, resa con js-video-engine"></p>

> *In English:* a small engine that turns JavaScript scenes into MP4 videos. Each frame is a pure function of time
> drawn on a Canvas by headless Chromium (Playwright) and piped into FFmpeg; a voice track (Edge TTS or a recorded
> voice transcribed with Whisper) drives the timing, so elements appear when the narrator names them.
> Docs and comments are in Italian.

---

## L'idea

**Un fotogramma è una funzione del tempo.** In `scenes.js` ogni scena ha una funzione `draw(ctx, S)` che, dato
l'istante `t`, disegna su un canvas lo stato esatto di quel momento. Niente timer, niente stato che si accumula:
stesso `t`, stesso fotogramma. Ne seguono tre cose utili:

- si può **guardare qualsiasi istante** come PNG senza rendere tutto il video (storyboard, contact sheet);
- il render si **divide su più processi** senza differenze tra un pezzo e l'altro;
- la **voce detta i tempi**: ogni elemento entra quando il narratore lo nomina (`at: '@frase detta'`).

```
script.txt ─► Edge TTS ─► voice.mp3 + words.json (tempo di ogni parola)
                 oppure voce registrata ─► Whisper ─┘
                                   │
scenes.js (Canvas 2D) ◄── cue '@frase': gli elementi entrano quando la voce li nomina
   │
   ▼
Chromium headless (Playwright): per ogni t → fotogramma ─► FFmpeg ─► video.mp4
   │
   ▼
mux.py: + voce + musica (abbassata sotto il parlato) + sottotitoli ─► final.mp4
sfx.py: + effetti sonori agli istanti dichiarati in scenes.js (facoltativo)
```

## Requisiti

| Cosa | Perché | Come |
|---|---|---|
| Node.js 20+ | render | `npm install` e poi `npx playwright install chromium` |
| FFmpeg | codifica video e audio | nel `PATH` (Windows: `winget install Gyan.FFmpeg`) |
| Python 3.10+ | voce, mux, strumenti | `pip install edge-tts` |
| facoltativo | trascrivere una voce registrata | `pip install faster-whisper` |
| facoltativo | tavole dello storyboard | `pip install pillow` |

`python scripts/check_deps.py` controlla tutto e stampa i comandi per ciò che manca.

I temi usano font di sistema Windows (Segoe UI, Consolas); su macOS e Linux il browser usa i font di ripiego,
oppure si dichiarano font propri nel tema (`fontFaces`).

## Avvio rapido

```bash
git clone https://github.com/fracabu/js-video-engine && cd js-video-engine
npm install && npx playwright install chromium
python scripts/check_deps.py

# 1. un progetto nuovo, con lo scenes.js d'esempio del formato
python scripts/new_project.py mio-video --root videos --format lezione     # oppure --format short (9:16)

# 2. la voce: scrivi videos/mio-video/script.txt, poi
python scripts/tts_edge.py videos/mio-video/script.txt videos/mio-video --voice it-IT-IsabellaNeural

# 3. guarda prima di rendere
node scripts/render.mjs videos/mio-video --meta              # tempi delle scene e cue trovate
node scripts/render.mjs videos/mio-video --still scenes      # un PNG per scena + storyboard/_board.png
node scripts/render.mjs videos/mio-video --serve             # anteprima con audio: http://127.0.0.1:5173/?play

# 4. render e montaggio finale
node scripts/render.mjs videos/mio-video --workers 4         # -> out/video.mp4
python scripts/mux.py videos/mio-video                       # -> out/final.mp4 (voce a -16 LUFS + sottotitoli)
```

Per provare il motore senza voce: `node scripts/render.mjs examples/mappa-mentale` (30 s, tempi scritti a mano).

## Una scena in poche righe

```js
const { C } = JSV;

JSV.defineVideo({
  width: 1920, height: 1080, fps: 30,
  duration: 'audio',                  // durata = voce + una breve coda
  theme: 'istituzionale',
  scenes: [
    { id: 'titolo', start: 0, draw(ctx, S) {
      C.title(ctx, S, { kicker: 'Lezione 3', title: 'I principi dell\'**azione amministrativa**' });
    } },
    { id: 'punti', start: '@la legalità', draw(ctx, S) {   // la scena parte quando la voce dice "la legalità"
      C.bullets(ctx, S, { x: 160, y: 270, w: 1300, items: [
        { text: 'agisce **solo** nei casi previsti dalla legge', at: '@solo nei casi' },
        { text: '==imparzialità== verso tutti', at: '@l\'imparzialità' },
      ] });
    } },
  ],
});
```

- `S.lt` è il tempo locale della scena, `S.pr(at, durata, easing)` l'avanzamento di un'animazione, `S.rng()` il caso
  deterministico.
- Testo ricco nei componenti: `**accento**`, `==evidenziatore==`, `\n` per andare a capo.
- **Regola del motore**: dentro `scenes.js` niente `Math.random()`, `Date.now()`, `setTimeout`, `requestAnimationFrame`.
- Una cue deve combaciare con parole consecutive della trascrizione (`transcript.txt`); maiuscole, accenti e
  punteggiatura non contano, ma una parola con l'apostrofo è una parola sola: la voce dice "l'imparzialità",
  quindi la cue è `'@l\'imparzialità'`, non `'@imparzialità'`. Una cue che non si trova ferma il render con un errore
  chiaro, invece di sbagliare i tempi in silenzio; `tools/controlla_cue.py` le controlla tutte prima.

API completa: [`references/components.md`](references/components.md).

## Cosa c'è dentro

```
engine/        runtime.js     tempo, scene, cue, temi, transizioni
               components.js  titoli, elenchi, norme, schemi, quiz, timer, sottotitoli, badge, immagini...
               mindmap.js     mappa mentale ad albero con telecamera (zoom e panoramiche)
               examples/      scenes.js d'esempio: lezione 16:9 e short quiz 9:16
scripts/       render.mjs     render, storyboard, contact sheet, anteprima, livello trasparente
               tts_edge.py    voce con Edge TTS + tempo di ogni parola
               transcribe.py  voce registrata → words.json con faster-whisper
               mux.py         voce + musica + sottotitoli → final.mp4
               compose.py     livello trasparente sopra un video di base
               sfx.py         effetti sonori agli istanti dichiarati in scenes.js
               new_project.py, check_deps.py, contact_sheet.py
tools/         strumenti di produzione (vedi sotto)
dashboard/     monitor locale dei progetti e dei render
references/    componenti, formati, stili, checklist di controllo, consigli di prompting
profiles/      profili per caso d'uso (pubblico, tono, struttura): _TEMPLATE.md, explainer-generico.md
examples/      progetti completi (solo sorgenti)
SKILL.md       istruzioni per usare il motore come skill di Claude Code
```

### Temi

`istituzionale` · `lavagna` · `cut-paper` · `sketchbook` · `risograph` · `cross-hatch` · `dark-tech`.
Un tema è un oggetto di colori, font, texture, raggio e ombre: se ne aggiunge uno in `runtime.js` o si passa un
oggetto direttamente a `theme`. Vedi [`references/styles.md`](references/styles.md).

### Le opzioni di `render.mjs`

| Opzione | Cosa fa |
|---|---|
| `--meta` | durata, tempi delle scene, cue ed eventi sonori in JSON |
| `--still scenes` | un PNG per scena in `storyboard/` più il mosaico `_board.png` |
| `--still 12.5,13,13.5` | fotogrammi a tempi precisi in `out/stills/` |
| `--sheet 24` / `--sheet scenes` | contact sheet con i tempi, senza codificare il video |
| `--serve` | anteprima nel browser con l'audio (clic = play/pausa, frecce = ±2 s) |
| `--scale 0.5 --fps 15` | anteprima veloce a bassa risoluzione |
| `--range a:b` | solo un tratto del video |
| `--workers 4` | pagine Chromium in parallelo |
| `--alpha` | livello trasparente (`transparent: true`) in `out/overlay.mov`, da sovrapporre a una clip con `compose.py` |

### Strumenti (`tools/`)

| Strumento | A cosa serve |
|---|---|
| `controlla_copione.py` | controlla `script.txt` prima della voce: Markdown, simboli, abbreviazioni e sigle che la voce leggerebbe male, frasi troppo lunghe, durata stimata |
| `controlla_cue.py` | verifica che ogni cue di `scenes.js` esista in `words.json` e cada dentro la sua scena |
| `copione_a_script.py` | estrae la colonna "Voce" da un copione in tabella (`copione.md`) e scrive `script.txt`, con le pause dei quiz |
| `sposta_voce.py` | fa partire la voce qualche secondo dopo, per una copertina iniziale senza parlato |
| `tavole_storyboard.py` | impagina lo storyboard in tavole 2×7 da stampare o condividere |
| `monta_clip.py` | inserisce clip esterne (girate o generate con l'AI) a tutto schermo nelle pause della narrazione |
| `monta_avatar.py` | avatar parlante in un riquadro fisso, con il livello js-video trasparente sopra |
| `openverse.py` | cerca e scarica immagini e suoni con licenza libera da Openverse, con i crediti pronti |
| `musica_rulemcp.py` | musica di sottofondo sintetizzata da codice (numpy) sugli inizi delle scene |

### Dashboard

`node dashboard/server.mjs` → `http://127.0.0.1:5180`. Elenca i progetti in `videos/` con la fase raggiunta
(brief, copione, audio, storyboard, render, consegna), l'avanzamento dei render in corso con la stima del tempo che manca, e i
processi attivi. Se si usa Claude Code mostra anche i token della sessione (prezzi facoltativi in `dashboard/config.json`).
Non ha dipendenze.

## Usarlo con Claude Code

La repo è anche una skill di [Claude Code](https://claude.com/claude-code): `SKILL.md` descrive il metodo
(brief → voce → scene → storyboard da approvare → verifica sui contact sheet → render → montaggio).

```bash
git clone https://github.com/fracabu/js-video-engine ~/.claude/skills/js-video
cd ~/.claude/skills/js-video && npm install && npx playwright install chromium
```

Poi basta chiedere, per esempio, *"fai un video di 2 minuti che spiega X, voce Edge, formato 16:9"*. Claude scrive
`scenes.js`, guarda i fotogrammi che rende e corregge prima del render finale.

Per un caso d'uso proprio (pubblico, tono, struttura delle scene) si copia `profiles/_TEMPLATE.md`.

## Esempi

| Cartella | Cosa mostra |
|---|---|
| `examples/mappa-mentale/` | mappa mentale con telecamera, senza voce (è la GIF in cima) |
| `engine/examples/lezione-16x9.scenes.js` | lezione con quasi tutti i componenti: capitoli, norme, elenchi, flussi, piramide, mappa, quiz |
| `engine/examples/short-quiz-9x16.scenes.js` | short verticale: domanda, countdown, risposta, spiegazione |
| `examples/rulemcp-promo-it`, `-en` | promo bilingue con copertina, terminale animato, musica sintetizzata |

I promo in `examples/rulemcp-promo-*` sono un explainer **non ufficiale** di
[RuleMCP](https://github.com/pixu1980/rule-mcp) (progetto di [Emiliano Pisu](https://github.com/pixu1980), licenza MIT): un solo `scenes.js` per
le due lingue, che legge la lingua da `data.json`. Ci sono solo i sorgenti; audio e video si rigenerano:

```bash
python scripts/tts_edge.py examples/rulemcp-promo-en/script.txt examples/rulemcp-promo-en --voice en-US-AndrewNeural --rate=-4% --no-preprocess
python tools/sposta_voce.py examples/rulemcp-promo-en 7          # la voce parte dopo i 7 s di copertina
python tools/musica_rulemcp.py examples/rulemcp-promo-en/audio/music.wav 89.8 12.86 45.24 53.52 70.12 74.06 1.8 7.1
node scripts/render.mjs examples/rulemcp-promo-en --workers 4
python scripts/mux.py examples/rulemcp-promo-en --music examples/rulemcp-promo-en/audio/music.wav --music-vol 0.375
```

I tempi passati a `musica_rulemcp.py` sono gli inizi delle scene (`render.mjs --meta`): se la voce cambia, vanno
ricalcolati.

## Note

- **Voce**: Edge TTS usa le voci neurali Microsoft attraverso il servizio online di Edge, quindi serve la connessione.
  Nel testo `[pausa 5]` inserisce 5 secondi di silenzio, `[en]...[/en]` fa leggere un pezzo alla voce inglese.
- **Pronuncia italiana**: `tts_edge.py` accetta un preprocessore facoltativo (`--preprocessor` o la variabile
  `JSV_TTS_PREPROCESSOR`), cioè un modulo con `preprocess_italian(text)` e `_ACCENTI`, per numeri in lettere, sigle e
  accenti. La voce legge la forma trasformata, i sottotitoli mostrano il testo originale.
- **Effetti sonori** (`scripts/sfx.py`): si appoggia a Real SFX (Clipwing), uno strumento di terzi da installare a
  parte (`--real-sfx` o `REAL_SFX_DIR`) con una libreria di suoni propria. Senza, il resto funziona.
- **Tempi di render**: con 4 worker un video di 10 minuti a 30 fps richiede circa 15-30 minuti su un portatile.

## Licenza

MIT, vedi [LICENSE](LICENSE).
