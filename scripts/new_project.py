"""Crea la cartella di un nuovo video.

uso: python -I new_project.py <slug> [--root ./videos] [--format lezione|short] [--audio file.mp3] [--profile explainer-generico]

Crea: <root>/<slug>/{brief.md, scenes.js (dall'esempio del formato), audio/, assets/, storyboard/, out/}
"""
import argparse
import datetime
import shutil
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
SKILL = Path(__file__).resolve().parent.parent
EXAMPLES = {"lezione": "lezione-16x9.scenes.js", "short": "short-quiz-9x16.scenes.js"}

BRIEF = """# Brief — {slug}
Data: {date}
Profilo: {profile}
Formato: {fmt}

## Obiettivo didattico
- Argomento:
- Pubblico / materia:
- Cosa deve saper fare lo spettatore alla fine:

## Audio
- Fonte: (registrato / edge-tts / nessuno)
- File:
- Durata:

## Stile
- Tema: istituzionale
- Riferimenti:

## Struttura (scene con tempi)
| # | id | inizio | fine | contenuto | componenti |
|---|----|--------|------|-----------|------------|

## Da verificare (riferimenti normativi, numeri, date)
-

## Registro revisioni
-
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slug")
    ap.add_argument("--root", default="videos")
    ap.add_argument("--format", default="lezione", choices=sorted(EXAMPLES))
    ap.add_argument("--audio", default=None)
    ap.add_argument("--profile", default="explainer-generico", help="nome di un file in profiles/ (solo annotato nel brief)")
    a = ap.parse_args()
    proj = Path(a.root).resolve() / a.slug
    if (proj / "scenes.js").exists():
        raise SystemExit(f"Esiste già: {proj} (non sovrascrivo)")
    for d in ("audio", "assets", "storyboard", "out"):
        (proj / d).mkdir(parents=True, exist_ok=True)
    shutil.copy(SKILL / "engine" / "examples" / EXAMPLES[a.format], proj / "scenes.js")
    (proj / "brief.md").write_text(BRIEF.format(slug=a.slug, date=datetime.date.today().isoformat(), profile=a.profile, fmt=a.format), encoding="utf-8")
    if a.audio:
        src = Path(a.audio).resolve()
        shutil.copy(src, proj / "audio" / src.name)
        print(f"Audio copiato in {proj / 'audio' / src.name}")
    print(f"Progetto creato: {proj}")


if __name__ == "__main__":
    main()
