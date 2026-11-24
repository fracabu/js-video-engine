# Stili (temi del runtime)

| tema | aspetto | quando usarlo |
|---|---|---|
| `istituzionale` (default concorsi) | carta avorio, blu istituzionale + oro, serif nei titoli | lezioni di diritto, tono autorevole e sobrio |
| `lavagna` | lavagna verde, gesso, tratto a mano | ripasso informale, "spiegazione alla lavagna" |
| `cut-paper` | carta ritagliata, ombre piene sfalsate, colori caldi | explainer amichevoli, temi storici |
| `sketchbook` | taccuino a puntini, linee a mano "vibranti" | appunti, mappe concettuali leggere |
| `risograph` | stampa risograph: rosa fluo + blu, grana, sfalsamento | short social con forte personalità |
| `cross-hatch` | incisione/tratteggio, serif, rosso scuro | storia delle istituzioni, Costituzione |
| `dark-tech` | scuro, griglia, ciano/magenta, bagliore | informatica, digitale PA, codice dell'amministrazione digitale |

Modifiche puntuali: `themeOverrides: { accent: '#0B6E4F', fontTitle: 'Cambria, serif' }`.

## Creare uno stile da un riferimento (immagine o video)
1. Guarda il riferimento (Read sull'immagine; per un video: `contact_sheet.py ref.mp4 --n 16`).
2. Estrai: palette (sfondo, inchiostro, 1–2 accenti, colori ok/errore), tipografia (serif/sans/a mano, peso),
   texture (carta, grana, griglia, nessuna), forma dei contenitori (raggio, bordo, tipo di ombra),
   linguaggio del movimento (entrate pop/elastiche vs dissolvenze lente; ritmo dei tagli).
3. Aggiungi il tema in `scenes.js`:
```js
JSV.themes.mioStile = Object.assign({}, JSV.themes.istituzionale, {
  bg: '#..', bg2: '#..', ink: '#..', accent: '#..', accent2: '#..', texture: 'grain', shadow: 'paper', rough: false, radius: 4,
});
JSV.defineVideo({ theme: 'mioStile', ... });
```
   texture: `paper | fibers | grain | chalk | dots | grid | hatch | none` · shadow: `soft | paper | misreg | glow | hatch | none` · `rough: true` = bordi a mano.
4. Rendi 3 fotogrammi (`--still`) e confrontali affiancati al riferimento prima di procedere.
5. Copia la *composizione e l'estetica*, mai loghi, personaggi o testi protetti del riferimento.

## Font
Il render usa i font installati in Windows (Segoe UI, Georgia, Segoe Print, Arial Black, Consolas, Trebuchet MS).
Per un font personalizzato: metti il .woff2/.ttf in `<progetto>/assets/` e aggiungi in cima a `scenes.js`:
```js
const f = new FontFace('Titillium', 'url(assets/TitilliumWeb-Bold.ttf)'); document.fonts.add(f); f.load();
```
poi `themeOverrides: { fontTitle: 'Titillium, sans-serif' }` (il runtime attende `document.fonts.ready`).
