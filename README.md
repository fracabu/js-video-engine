# js-video-engine

Video animati scritti in **JavaScript** e renderizzati in **MP4**, gratis e in locale.

L'idea è una sola: **un fotogramma è una funzione del tempo**. In `scenes.js` ogni scena ha una funzione
`draw(ctx, S)` che, dato l'istante `t`, disegna su un canvas lo stato esatto di quel momento. Niente timer né stato
che si accumula: stesso `t`, stesso fotogramma. Per questo si può guardare qualsiasi istante senza rendere tutto il
video, rifare solo i fotogrammi cambiati e dividere il render su più processi.

```
script.txt ─► Edge TTS ─► voice.mp3 + words.json (tempo di ogni parola)
                                   │
scenes.js (Canvas 2D) ◄── cue '@frase' (gli elementi entrano quando la voce li nomina)
   │
   ▼
Chromium headless (Playwright): per ogni t → PNG ─► FFmpeg ─► video.mp4
   │
   ▼
mux.py: + voce + musica (abbassata sotto il parlato) + sottotitoli ─► final.mp4
sfx.py: + effetti sonori registrati agli istanti dichiarati in scenes.js (facoltativo)
```

Regola del motore: dentro `scenes.js` niente `Math.random()`, `Date.now()`, `setTimeout`, `requestAnimationFrame`.
Il caso c'è, ma deterministico (`S.rng()`, `JSV.hash()`).

## Requisiti

- Node.js 20+ e `npm install` (Playwright), poi `npx playwright install chromium`
- FFmpeg nel PATH
- Python 3.10+ con `pip install edge-tts` (voce) e, facoltativo, `faster-whisper` (trascrizione di una voce registrata)
- `python scripts/check_deps.py` controlla tutto e stampa i comandi che mancano

I font di sistema usati negli esempi (Segoe UI, Consolas) sono quelli di Windows; su altri sistemi il browser usa i
font di ripiego, oppure si dichiarano font propri nel tema (`fontFaces`).

## Uso

```bash
python scripts/new_project.py mio-video --root videos --format lezione   # crea la cartella con scenes.js d'esempio
# scrivi videos/mio-video/script.txt, poi la voce:
python scripts/tts_edge.py videos/mio-video/script.txt videos/mio-video --voice it-IT-IsabellaNeural
node scripts/render.mjs videos/mio-video --meta            # tempi delle scene e cue trovate
node scripts/render.mjs videos/mio-video --still scenes    # un PNG per scena + storyboard/_board.png
node scripts/render.mjs videos/mio-video --serve           # anteprima con audio: http://127.0.0.1:5173/?play
node scripts/render.mjs videos/mio-video --workers 4       # render finale -> out/video.mp4
python scripts/mux.py videos/mio-video --music audio/music.wav   # -> out/final.mp4
```

API di scene e componenti: `references/components.md`. Temi: `references/styles.md`. Controlli prima della
consegna: `references/qa-checklist.md`.

## Esempio: i promo di RuleMCP

`examples/rulemcp-promo-it` ed `examples/rulemcp-promo-en` sono l'explainer **non ufficiale** di
[RuleMCP](https://github.com/pixu1980/rule-mcp) (progetto di Emiliano Pisu, licenza MIT): un solo `scenes.js` per le due
lingue, che legge la lingua da `data.json`. Ci sono solo i sorgenti; audio e video si rigenerano:

```bash
python scripts/tts_edge.py examples/rulemcp-promo-en/script.txt examples/rulemcp-promo-en --voice en-US-AndrewNeural --rate=-4% --no-preprocess
python tools/sposta_voce.py examples/rulemcp-promo-en 7          # la voce parte dopo i 7 s di copertina
python tools/musica_rulemcp.py examples/rulemcp-promo-en/audio/music.wav 89.8 12.86 45.24 53.52 70.12 74.06 1.8 7.1
node scripts/render.mjs examples/rulemcp-promo-en --workers 4
python scripts/mux.py examples/rulemcp-promo-en --music examples/rulemcp-promo-en/audio/music.wav --music-vol 0.375
```

I tempi passati a `musica_rulemcp.py` sono gli inizi delle scene (`render.mjs --meta`): se la voce cambia, vanno
ricalcolati. La musica è sintetizzata da codice (numpy), senza campioni.

## Note

- **Effetti sonori** (`scripts/sfx.py`): si appoggia a Real SFX (Clipwing), un tool di terzi da installare a parte
  (`--real-sfx` o `REAL_SFX_DIR`) con una libreria di suoni propria. Senza, il resto della pipeline funziona.
- **Voce**: Edge TTS usa le voci neurali Microsoft tramite il servizio online di Edge.
- **Pronuncia italiana**: `tts_edge.py` accetta un preprocessore facoltativo (`--preprocessor`), un modulo con
  `preprocess_italian(text)`. Utile per sigle che la voce legge male (es. "pnpm" → "pi enne pi emme").

## Licenza

MIT, vedi [LICENSE](LICENSE).
