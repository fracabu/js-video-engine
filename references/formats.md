# Formati

| formato | risoluzione | fps | durata | note |
|---|---|---|---|---|
| Lezione | 1920×1080 | 30 | 3–10 min | capitoli, barra di avanzamento, didascalie |
| Short / Reel / TikTok | 1080×1920 | 30 (60 se movimento intenso) | 20–60 s | aggancio nei primi 2 s |
| Quiz (standalone) | 16:9 o 9:16 | 30 | 15–25 s per domanda | countdown 5 s (short) / 8–10 s (lezione) |
| Mappa / schema | 16:9 | 30 | 30–120 s | costruzione progressiva, un nodo per frase |
| Quadrato (feed) | 1080×1080 | 30 | 15–60 s | testo grande, margini 80px |

## Lezione 16:9
- Margini sicuri: 120px ai lati, 90px sopra/sotto. Didascalie a y ≈ H−120: non mettere contenuti sotto y = 900.
- Testo: titoli 56–72px, corpo 38–48px, mai sotto 30px. Massimo ~35 parole a schermo per scena.
- Ritmo: un cambio visivo ogni 4–8 s (nuovo elemento, evidenziazione, scena). Le scene statiche > 12 s annoiano:
  aggiungi evidenziazioni sincronizzate alle parole chiave.
- Struttura tipica: titolo (4–6 s) → capitolo → contenuti → quiz → riepilogo → chiusura con invito all'azione.

## Short 9:16
- **Area sicura**: lascia liberi i primi ~230px in alto e gli ultimi ~420px in basso (UI di TikTok/Reels), 120px a destra.
  Contenuto principale nella fascia y 250–1450. Didascalie a y ≈ 0.80·H (≈1545px): i contenuti devono finire entro y ≈ 1480.
- Testo enorme: 72–100px per i titoli, 46–60px per il corpo, max 12–15 parole a schermo.
- Aggancio entro 2 s (domanda, numero, contraddizione). Durata ideale 25–45 s.
- Cambio visivo ogni 1.5–3 s. Chiusura con invito all'azione (segui / commenta / salva).

## Quiz
- Mostra domanda → opzioni una alla volta (0.25–0.35 s) → countdown → rivelazione (verde + spunta, altre attenuate) →
  spiegazione con riferimento normativo.
- Con la voce: la rivelazione deve coincidere con la frase "la risposta corretta è…" → `revealAt: '@risposta corretta'`,
  e il countdown deve finire lì (`countdownAt` = revealAt − countdown).
- Serie di quiz in una lezione: una scena per domanda, `label: 'Domanda 3/10'`.

## Mappe e schemi
- Costruzione progressiva: ogni nodo appare quando viene nominato (`at: '@nome del nodo'`).
- Max 7–9 nodi per schermata; per schemi più grandi dividi in due scene o usa `highlight` per guidare l'occhio.
- Coordinate: x,y sono il **centro** del nodo; lascia ≥ 80px tra i box.
- Iter procedimentali → `C.flow`; gerarchie → `C.pyramid` o `C.map` ad albero; cronologie → `C.timeline`.
