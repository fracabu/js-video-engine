# Checklist di verifica (contact sheet / fotogrammi)

Guarda `out/sheet.png` o i PNG con Read. Per ogni difetto annota tempo + scena, correggi `scenes.js`, rirenderizza solo
i fotogrammi interessati (`--still t1,t2`) prima del contact sheet completo.

## Impaginazione
- [ ] Nessun testo tagliato ai bordi o fuori dai box; nessuna sovrapposizione tra elementi.
- [ ] Margini sicuri rispettati (16:9: 120px lato; 9:16: fascia y 230–1480 per i contenuti, didascalie a ~1545).
- [ ] Didascalie non coprono contenuti importanti (zona didascalie libera).
- [ ] Gerarchia chiara: un solo punto focale per fotogramma.
- [ ] Testo leggibile: dimensione ≥ 30px (16:9) / ≥ 44px (9:16), contrasto sufficiente sullo sfondo/texture.

## Tempo e sincronia
- [ ] Ogni elemento appare quando viene **nominato** (controlla con `--still` a cue−0.2 s e cue+0.5 s).
- [ ] Nessuna scena "vuota" (solo sfondo) per più di 0.5 s, salvo voluto. Il primo fotogramma non è vuoto
      (diventa la miniatura di anteprima in molti player).
- [ ] Quiz: la rivelazione coincide con la frase della risposta; il countdown termina lì.
- [ ] Ultima scena resta visibile fino alla fine dell'audio (`--meta`: ultima `end` ≥ durata audio).
- [ ] Ritmo: nessuna scena statica > 12 s (lezione) / > 3 s (short).

## Contenuto (profilo concorsi)
- [ ] Riferimenti normativi a schermo identici a quelli detti/forniti; formato coerente ("Art. 3, c. 1, L. 241/1990").
- [ ] Nessun numero, data o articolo inventato; i dubbi sono elencati in `brief.md` → "Da verificare".
- [ ] Ortografia italiana e accenti corretti (é/è, perché, più, già).
- [ ] Didascalie: termini tecnici trascritti correttamente (correggi `words.json` se Whisper ha sbagliato).

## Tecnico (file finale)
- [ ] `ffprobe out/final.mp4`: risoluzione, fps, durata ≈ audio, traccia audio aac, sottotitoli mov_text.
- [ ] Nessun avviso console nell'output di render.mjs.
