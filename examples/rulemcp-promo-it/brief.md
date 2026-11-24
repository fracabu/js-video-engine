# Brief — rulemcp-promo
Data: 2026-11-24
Profilo: explainer-generico · Formato: promo 16:9 · Lingua: italiano, voce Isabella -8%, pnpm letto con preprocessore che dice pi enne pi emme (modulo locale non incluso)

## Obiettivo
Explainer promo NON ufficiale di RuleMCP (github.com/pixu1980/rule-mcp): come funziona, installazione, skill personali,
invito a lasciare una stella e a contribuire. Credito in chiusura: "progetto di Emiliano Pisu (pixu1980) · licenza MIT".

## Fonti (repo letto il 24/11/2026)
README (82 skill, route/serve/validate, nessun LLM), docs/01-getting-started.md (git clone, cd rule-mcp, pnpm setup, wizard),
docs/07-custom-skills.md (esempio my-rules / myco-no-todo, ridotto), docs/22-install-targets.md (claude, codex, cursor, copilot, gemini),
CONTRIBUTING.md (piccole correzioni = PR diretta, label good first issue), LICENSE (MIT, formato REUSE), TRADEMARK.md
(il nome si cita; serve permesso per ciò che implica approvazione -> "non ufficiale").
Esempi inventati: i tre snippet della scena 2 e "a41f9c".

## File
scenes.js condiviso fra IT ed EN (lingua da data.json). Musica: tools/musica_rulemcp.py (sezioni = inizi delle scene).
Consegna: out/final_sfx.mp4 (voce + musica + SFX + sottotitoli). Critica SFX: PASS 8,5.
- 24/11 sera: copertina di 7 s in stile intro cinematografica (corsa sulla griglia, porte = guardrail, titolo RuleMCP + slogan del README); voce spostata di 7 s con tools/sposta_voce.py (audio/voice_cover.mp3, words.json ha 'shift': 7 — non rispostare); musica con la cassa sulla copertina (args 1.8 7.1, mux --music-vol 0.375).
- Critica SFX: EN PASS 8,9; IT FIX 7,0 solo su 'balance' (effetti piccoli 13 dB sotto il resto, 'ok to show'), dopo 6 giri.
