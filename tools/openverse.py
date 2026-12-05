"""Cerca e scarica immagini o audio con licenza libera da Openverse (api.openverse.org), con i crediti.

Uso:
  python tools/openverse.py audio "whoosh" --out sfx-libreria/whoosh --n 8 --max-dur 2
  python tools/openverse.py image "biblioteca antica" --out videos/X/img --n 5 --licenze by,cc0
  python tools/openverse.py audio "pop" --solo-elenco          # mostra i risultati senza scaricare

Licenze: per default solo cc0 e pdm (pubblico dominio), che non chiedono attribuzione.
Con --licenze by,by-sa servono i crediti nella descrizione del video: lo script li scrive
in <out>/CREDITI.txt (righe pronte da incollare) e <out>/crediti.json (tutti i campi).
Le licenze NC e ND non sono ammesse: non vanno bene per un canale e per materiale ritagliato o montato.

Senza chiave l'API restituisce al massimo 240 risultati per ricerca.
L'audio di Freesound arriva come anteprima MP3 di buona qualità, non come file originale.
La licenza è quella dichiarata da chi ha caricato il file: per un elemento centrale del video
aprire la pagina d'origine (campo "pagina" in crediti.json) e controllarla.
"""
import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.openverse.org/v1"
UA = "video-gen-openverse/1.0"
AMMESSE = {"cc0", "pdm", "by", "by-sa"}


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def scarica(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        dest.write_bytes(r.read())


def slug(s, n=40):
    s = re.sub(r"[^A-Za-z0-9]+", "-", s or "").strip("-").lower()
    return s[:n] or "senza-titolo"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("tipo", choices=["audio", "image"])
    ap.add_argument("query")
    ap.add_argument("--out", help="cartella di destinazione")
    ap.add_argument("--n", type=int, default=6, help="quanti file scaricare (default 6)")
    ap.add_argument("--licenze", default="cc0,pdm", help="tra cc0,pdm,by,by-sa (default cc0,pdm)")
    ap.add_argument("--max-dur", type=float, help="solo audio: durata massima in secondi")
    ap.add_argument("--min-dur", type=float, help="solo audio: durata minima in secondi")
    ap.add_argument("--fonte", help="es. freesound, jamendo, wikimedia, flickr")
    ap.add_argument("--prefisso", default="", help="testo davanti al nome file (es. 'whoosh ')")
    ap.add_argument("--solo-elenco", action="store_true", help="mostra i risultati senza scaricare")
    a = ap.parse_args()

    lic = [x.strip() for x in a.licenze.split(",") if x.strip()]
    vietate = [x for x in lic if x not in AMMESSE]
    if vietate:
        sys.exit(f"licenze non ammesse: {vietate} (ammesse: {sorted(AMMESSE)})")
    if not a.solo_elenco and not a.out:
        sys.exit("serve --out (oppure --solo-elenco)")

    scelti, pagina = [], 1
    while len(scelti) < a.n and pagina <= 12:
        q = {"q": a.query, "license": ",".join(lic), "page_size": 20, "page": pagina, "mature": "false"}
        if a.fonte:
            q["source"] = a.fonte
        dati = get_json(f"{API}/{a.tipo}/?{urllib.parse.urlencode(q)}")
        ris = dati.get("results", [])
        if not ris:
            break
        for r in ris:
            if a.tipo == "audio":
                dur = (r.get("duration") or 0) / 1000
                if a.max_dur and (not dur or dur > a.max_dur):
                    continue
                if a.min_dur and dur < a.min_dur:
                    continue
                r["_dur"] = dur
            scelti.append(r)
            if len(scelti) >= a.n:
                break
        if pagina >= dati.get("page_count", 1):
            break
        pagina += 1
        time.sleep(0.5)

    if not scelti:
        sys.exit("nessun risultato con questi filtri")

    if a.solo_elenco:
        for r in scelti:
            dur = f"{r['_dur']:.2f}s " if a.tipo == "audio" else ""
            print(f"{r['license']:6} {dur}{r.get('source',''):10} {r.get('title','')[:50]} | {r.get('foreign_landing_url','')}")
        return

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    cred_json = out / "crediti.json"
    crediti = json.loads(cred_json.read_text(encoding="utf-8")) if cred_json.exists() else []
    gia = {c["id"] for c in crediti}
    nuove_righe = []
    for r in scelti:
        if r["id"] in gia:
            continue
        url = r["url"]
        est = Path(urllib.parse.urlparse(url).path).suffix.lower() or (".mp3" if a.tipo == "audio" else ".jpg")
        nome = f"{a.prefisso}{slug(r.get('title'))}_{r['id'][:8]}{est}"
        try:
            scarica(url, out / nome)
        except Exception as e:  # file sparito o fonte che rifiuta: si salta
            print(f"saltato {r.get('title')}: {e}", file=sys.stderr)
            continue
        crediti.append({
            "id": r["id"], "file": nome, "titolo": r.get("title"), "autore": r.get("creator"),
            "licenza": r["license"], "versione": r.get("license_version"), "url_licenza": r.get("license_url"),
            "fonte": r.get("source"), "pagina": r.get("foreign_landing_url"), "durata_s": r.get("_dur"),
            "attribuzione": r.get("attribution"),
        })
        if r["license"] in ("by", "by-sa"):
            nuove_righe.append(r.get("attribution") or f"{r.get('title')} di {r.get('creator')} ({r['license']})")
        print(f"ok {r['license']:6} {nome}")
        time.sleep(0.3)

    cred_json.write_text(json.dumps(crediti, ensure_ascii=False, indent=1), encoding="utf-8")
    if nuove_righe:
        with open(out / "CREDITI.txt", "a", encoding="utf-8") as f:
            f.write("\n".join(nuove_righe) + "\n")
    print(f"{len(crediti)} file in {out} (crediti.json)" + (" + CREDITI.txt da citare" if nuove_righe else ""))


if __name__ == "__main__":
    main()
