# API — runtime e componenti

## Struttura di `scenes.js`
```js
const { C } = JSV;
JSV.defineVideo({
  width: 1920, height: 1080, fps: 30,     // short: 1080x1920
  duration: 'audio',                       // oppure secondi; 'audio' = durata di words.json + tail (0.6)
  tail: 0.8,
  theme: 'istituzionale',                  // vedi styles.md ; themeOverrides: { accent: '#..' }
  audio: 'audio/voice.mp3',                // solo per l'anteprima --serve ?play
  images: { logo: 'assets/logo.png' },
  transition: 0.35,                        // dissolvenza tra scene (s); per scena: transition: 0
  scenes: [
    { id: 'intro', start: 0, draw(ctx, S) { ... } },
    { id: 'norma', start: '@articolo novantasette', end: 40, note: '...', draw(ctx, S) { ... } },
  ],                                       // end opzionale = start della scena successiva
  overlays: [(ctx, S) => C.captions(ctx, S), (ctx, S) => C.progress(ctx, S)],
  background: (ctx, S) => {...},           // opzionale: sostituisce lo sfondo del tema
});
```

## Oggetto `S` passato a `draw`
| campo | significato |
|---|---|
| `S.t` / `S.lt` | tempo globale / locale alla scena (s) |
| `S.dur`, `S.p` | durata scena, progresso 0..1 |
| `S.W`, `S.H`, `S.vertical` | dimensioni logiche |
| `S.theme` | colori/font: `bg bg2 ink muted accent accent2 ok bad card cardInk marker font fontTitle fontMono` |
| `S.T(x)` | converte numero locale o `'@frase'` in secondi locali |
| `S.pr(at, d=0.6, easing='outCubic')` | progresso animazione 0..1 |
| `S.rng()` | casuale deterministico (seed per scena) |
| `S.boil(fps)` | intero che cambia `fps` volte/s (effetto disegnato a mano) |
| `S.words` | contenuto di words.json |
| `S.img.chiave` | immagine precaricata |
| `JSV.cue('frase', {n, end, offset})` | tempo globale di una frase pronunciata |
| `JSV.ease.*` | linear inQuad outQuad inOutQuad outCubic inOutCubic outQuint outBack outElastic |

`at` nei componenti accetta numero (s locali alla scena) **o** `'@frase'`.

## Componenti (`C.nome(ctx, S, opts)`)
| componente | opzioni principali | uso didattico |
|---|---|---|
| `title` | kicker, title, subtitle, at, y, size | apertura lezione |
| `chapter` | num, title, subtitle, at | cambio capitolo |
| `text` | text, x, y, w, size, weight, family('font'/'fontTitle'), align, color, mode('words'/'fade'/'type'/'none'), at, dur, lh | qualsiasi testo; ritorna `{h}` |
| `layout` | come text, senza disegnare | misurare altezze prima di impaginare |
| `bullets` | items[str or {text,at,marker,color,dim}], x,y,w, size, step, marker('num'/'dot'/'check'/'cross') | elenchi, requisiti |
| `norm` | ref, text, title, x,y,w, at, size | **citazione di articolo** |
| `callout` | text, label, kind('info'/'warning'/'ok'), icon, x,y,w, at | trappola d'esame, nota bene |
| `map` | nodes[{id,label,x,y,kind('root'/'node'/'leaf'/'ok'/'bad'),w,at,highlight}], edges[{from,to,label,at,curve,dash}], step | mappe concettuali (x,y = centro nodo) |
| `flow` | steps[{label,sub,at,num}], x,y,w, dir('h'/'v'), step, highlightLast | iter procedimentali, fasi |
| `pyramid` | levels[{label,sub,at,color,highlight}], x(centro), y, w, h | gerarchia delle fonti |
| `timeline` | events[{date,label,at}], x,y,w (o h se verticale), dir | storia normativa, scadenze |
| `quiz` | question, options[], optionsAt[] (cue per opzione), correct, label, countdown(s), countdownAt, revealAt, explanation, ref, y — con `revealAt` e senza `countdown` il countdown riempie la pausa tra l'ultima opzione e la rivelazione | quiz a risposta multipla; ritorna `{revealAt}` |
| `badge` | text, x,y, align, fill, color, size, at | etichette, riferimenti |
| `icon` | name(check cross warning doc scale building person clock book bulb question gavel calendar), x,y(centro), size, color, at | |
| `arrow` | x1,y1,x2,y2, at, d, curve, color, width, dash | collegamenti |
| `underline` / `marker` | x,y,w,(h), at, d, color | enfasi su testo già disegnato |
| `counter` | from,to, x,y, at, d, prefix, suffix, size | numeri (giorni, percentuali) |
| `image` | key, x,y,w,h, fit('contain'/'cover'), at | loghi, foto, screenshot |
| `panel` | x,y,w,h, fill, stroke, shadow, radius | contenitore nello stile del tema |
| `lowerThird` | title, sub, at, dur/until | nome docente, fonte |
| `captions` | y, size, maxChars, bg, activeColor | didascalie karaoke (da words.json) |
| `progress` | top, h, chapters[tempi o '@frase'] | barra avanzamento |
| `brand` | text, top | marchio del canale |

Utilità: `C.alpha(ctx, a, fn)`, `C.pop(ctx, cx, cy, scala, fn)`, `C.rrect`, `C.hexA(hex, a)`, `C.mix(h1, h2, p)`, `C.font(theme, size, weight, family)`, `C.roughLine/roughRect`.

## Pattern utili
```js
// Elemento che appare quando viene detto e sparisce dopo
const a = S.pr('@buon andamento', 0.5) * (1 - S.pr('@imparzialità', 0.4));
C.alpha(ctx, a, () => C.icon(ctx, S, { name: 'check', x: 1600, y: 500, p: 1 }));

// Impaginazione verticale con altezze misurate
let y = 200;
y += C.text(ctx, S, { text: 'Titolo', x: 120, y, size: 64 }).h + 40;
y += C.norm(ctx, S, { ref: 'Art. 3 L. 241/90', text: '...', x: 120, y, w: 1680, at: 1 }).h + 40;

// Componente personalizzato (in fondo a scenes.js)
C.myThing = (ctx, S, o) => { const p = S.pr(o.at, 0.6); /* disegna con ctx */ };
```

## Mappa mentale animata + telecamera (`engine/mindmap.js`)
Si carica con `include: ['mindmap.js']`. Albero orizzontale (radice a sinistra, rami curvi, un colore per ramo,
pulsante ">" che gira quando i figli si aprono); i rami si allargano mentre si aprono, la telecamera zooma e si sposta.
```js
const MAPPA = { at: 0.4, tree: { label: 'L. 241/1990', ref: 'procedimento', open: '@sette capitoli', children: [
  { id: 'partecipazione', label: 'Partecipazione', ref: 'artt. 7-13', open: '@comunicazione di avvio', children: [...] } ] },
  camera: [ { at: 0, fit: 'root', zoom: 1.7 }, { at: '@sette capitoli', fit: 'all', d: 1.8 }, { at: '@partecipazione', fit: 'partecipazione' } ],
  focus:  [ { at: '@partecipazione', id: 'partecipazione' }, { at: '@riepilogo', id: null } ],
  view: { x: 90, y: 70, w: 1740, h: 880 } };   // zona di schermo da usare (es. lasciare libero l'angolo dell'avatar)
JSV.defineVideo({ include: ['mindmap.js'], sfx: () => C.mindmapSfx(MAPPA, 0), scenes: [{ start: 0, draw(ctx, S) { C.mindmap(ctx, S, MAPPA); } }] });
```
- `open` del nodo = quando compaiono i figli (cue sulla frase); senza `open` si aprono da soli 0,6 s dopo il padre; `open: false` = mai.
- `fit`: `'all'`, `'root'`, un id (nodo + figli; `deep: true` = tutto il ramo) o una lista di id. L'inquadratura è calcolata
  sulla disposizione a fine movimento (`fitAt` per forzarla). `maxZoom` (default 1,7) evita primi piani sgranati.
- La vista d'insieme con tutti i rami aperti rende il testo piccolo: usarla come inquadratura di passaggio (2-3 s), la lettura
  si fa negli zoom sui rami. Per un primo piano su una foglia inquadrare anche il padre (`fit: ['padre', 'foglia']`).
- `C.camera(ctx, S, {keys: [{at, x, y, zoom, d}]}, () => {...})` = la stessa telecamera per qualsiasi altro disegno.
- `C.mindmapSfx(MAPPA, inizioScena)` = eventi sonori (pop sui nodi, whoosh sui movimenti) calcolati dagli stessi tempi, per `sfx.py`.
- Esempio completo, senza voce: `examples/mappa-mentale/`.
