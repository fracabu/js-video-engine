"""Effetti sonori REGISTRATI su un video js-video, con Real SFX (Clipwing).

  python -I "$SKILL/scripts/sfx.py" <progetto>                  # video senza voce: out/video.mp4 -> out/final.mp4
  python -I "$SKILL/scripts/sfx.py" <progetto> --voce           # dopo mux.py: out/final.mp4 -> out/final_sfx.mp4, SFX sotto la voce
  python -I "$SKILL/scripts/sfx.py" <progetto> --plan           # solo la scelta dei suoni, niente render

Gli eventi stanno in scenes.js: defineVideo({ sfx: [{ t, type, g?, len?, n? }] }) (o una funzione che li restituisce),
calcolati dalle stesse costanti dell'animazione. Lo script li legge con render.mjs --meta e chiama Real SFX:
from_cues.py (suoni dalla libreria + controllo di sincronia sull'immagine), mix.py, critique.py, review.py.
Tutto il lavoro va in <progetto>/sfx/: eventi.json, cues.json, critica.md, verifica.txt, review.png, sync_N.png.

SINCRONIA: va giudicata su sfx/sync_N.png (render.mjs --sfx-sheet): per ogni accento i fotogrammi esatti a -0,1 / 0 / +0,1 s.
Il controllo automatico di Real SFX sui "cambi d'immagine" NON vede le scritte in dissolvenza (lo dichiara la sua
documentazione per le animazioni morbide): sui nostri video il suo avviso è solo indicativo.
verify.py controlla invece che ogni suono sia davvero piazzato sul suo t: se fallisce, esce con codice 2.

Real SFX (Clipwing, tool di terzi da installare a parte): cartella indicata da --real-sfx o dalla variabile REAL_SFX_DIR.
La libreria di suoni è quella registrata nel suo config.json (setup.py add-library ..., poi build_index.py);
si allarga con suoni CC0 (per esempio da Openverse), in cartelle nominate per tipo: whoosh, impact, pop, click, chime, riser...
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_REAL_SFX = Path(".")


def run(cmd, cwd=None, env=None, check=True):
    p = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = (p.stdout or "") + (p.stderr or "")
    if check and p.returncode != 0:
        sys.exit(f"ERRORE ({p.returncode}) in {' '.join(str(c) for c in cmd[:3])} ...\n{out[-3000:]}")
    return p.returncode, out


def leggi_meta(progetto: Path):
    node = shutil.which("node") or "node"
    _, out = run([node, str(HERE / "render.mjs"), str(progetto), "--meta"])
    i = out.find("{")
    if i < 0:
        sys.exit("render.mjs --meta non ha restituito JSON:\n" + out[-2000:])
    meta, _ = json.JSONDecoder().raw_decode(out[i:])
    return meta


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("progetto")
    ap.add_argument("--voce", action="store_true", help="il video ha voce/musica: parte da out/final.mp4 e abbassa gli SFX sotto il parlato")
    ap.add_argument("--video", help="video di partenza (default out/video.mp4, con --voce out/final.mp4)")
    ap.add_argument("--out", help="video finale (default out/final.mp4, con --voce out/final_sfx.mp4)")
    ap.add_argument("--plan", action="store_true", help="mostra solo quali suoni andrebbero dove")
    ap.add_argument("--voice-depth", choices=["light", "normal", "deep"], default="normal",
                    help="con --voce: quanto Real SFX abbassa gli effetti mentre si parla (light ~-4 dB, normal ~-9, deep ~-24). "
                         "Se la critica segnala 'audibility' bassa per click e pop: light")
    ap.add_argument("--lufs", type=float, default=-16.0, help="volume percepito del file finale (default -16, come mux.py)")
    ap.add_argument("--livella-ruoli", action="store_true",
                    help="lascia a Real SFX il livellamento percepito per ruolo. Default spento: valgono i g di scenes.js "
                         "(con il livellamento f5 restava a -21 LUFS, senza arriva a -16)")
    ap.add_argument("--real-sfx", default=os.environ.get("REAL_SFX_DIR") or str(DEFAULT_REAL_SFX))
    ap.add_argument("--extra", nargs=argparse.REMAINDER, default=[], help="opzioni passate a from_cues.py (es. --kind bead=click)")
    a = ap.parse_args()

    prog = Path(a.progetto).resolve()
    rs = Path(a.real_sfx)
    if not (rs / "scripts" / "from_cues.py").exists():
        sys.exit(f"Real SFX non trovato in {rs} (imposta REAL_SFX_DIR o --real-sfx)")
    video = Path(a.video).resolve() if a.video else prog / ("out/final.mp4" if a.voce else "out/video.mp4")
    out = Path(a.out).resolve() if a.out else prog / ("out/final_sfx.mp4" if a.voce else "out/final.mp4")
    if not video.exists():
        sys.exit(f"manca il video di partenza: {video} (render.mjs prima{', poi mux.py' if a.voce else ''})")
    if video == out:
        sys.exit("--video e --out coincidono: scegli un'uscita diversa")

    meta = leggi_meta(prog)
    eventi = meta.get("sfx")
    if not eventi:
        sys.exit("scenes.js non dichiara effetti: aggiungi sfx: [{ t, type, ... }] in JSV.defineVideo (vedi SKILL.md, Effetti sonori)")

    work = prog / "sfx"
    work.mkdir(exist_ok=True)
    (work / "eventi.json").write_text(json.dumps(eventi, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(eventi)} eventi da scenes.js -> sfx/eventi.json")

    env = dict(os.environ, PYTHONUTF8="1")
    py = sys.executable
    S = rs / "scripts"

    # 1. suoni dalla libreria + controllo di sincronia sull'immagine
    _, log1 = run([py, str(S / "from_cues.py"), str(work / "eventi.json"), "--video", str(video),
                   "--out", str(work / "cues.json"), "--ui", "library", *a.extra], cwd=rs, env=env)
    for r in (r for r in log1.splitlines() if r.strip()):
        if r.startswith(("WARN sync", "VERDICT")):
            print("  (indicativo, non vede le dissolvenze) " + r[:160])
        elif r.startswith(("WARN", "declared", "routes", "thinned", "note")):
            print("  " + r)

    # 2. mix
    stem = work / "film_sfx.mp4"
    mix = [py, str(S / "mix.py"), str(work / "cues.json"), "--out", str(stem), "--target-lufs", str(a.lufs)]
    if not a.livella_ruoli:
        mix.append("--no-level-roles")
    if a.voce:
        mix += ["--voice-safe", "--voice-depth", a.voice_depth]
    if a.plan:
        _, log = run(mix + ["--plan"], cwd=rs, env=env)
        print(log[-6000:])
        return
    _, log2 = run(mix, cwd=rs, env=env)
    for r in log2.splitlines():
        if r.startswith(("WARN", "loudness", "cues:")):
            print("  " + r)
    resolved = work / "film_sfx_resolved_cues.json"
    wav = work / "film_sfx_sfx_track.wav"

    # 3. critica, verifica dei tempi, immagine di controllo
    _, crit = run([py, str(S / "critique.py"), str(resolved), str(wav)], cwd=rs, env=env, check=False)
    (work / "critica.md").write_text(crit, encoding="utf-8")
    vcode, ver = run([py, str(S / "verify.py"), str(resolved), str(wav)], cwd=rs, env=env, check=False)
    (work / "verifica.txt").write_text(ver, encoding="utf-8")
    run([py, str(S / "review.py"), str(resolved), str(wav), "--out", str(work / "review.png")], cwd=rs, env=env, check=False)

    node = shutil.which("node") or "node"
    _, log3 = run([node, str(HERE / "render.mjs"), str(prog), "--sfx-sheet", "--scale", "0.3"], check=False)
    fogli = [r.strip() for r in log3.splitlines() if r.strip().endswith(".png")]

    out.parent.mkdir(parents=True, exist_ok=True)
    # il mix di Real SFX non porta con sé la traccia sottotitoli di mux.py: la si riprende dal video di partenza
    sys.path.insert(0, str(HERE))
    from jsv_common import ffmpeg as _ffmpeg, ffprobe as _ffprobe
    ffprobe, ffmpeg = _ffprobe(), _ffmpeg()
    _, subs = run([ffprobe, "-v", "error", "-select_streams", "s", "-show_entries", "stream=index", "-of", "csv=p=0", str(video)], check=False)
    if subs.strip():
        run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(stem), "-i", str(video),
             "-map", "0:v", "-map", "0:a", "-map", "1:s", "-c", "copy", str(out)])
    else:
        shutil.copyfile(stem, out)

    esito = next((r for r in crit.splitlines() if r.startswith("**")), "critica: vedi sfx/critica.md")
    print(f"\n{esito}")
    print(f"suoni sul loro t (verify.py): {'ok' if vcode == 0 else 'PROBLEMI, vedi sfx/verifica.txt'}")
    print(f"video: {out}\ncritica: {work / 'critica.md'}")
    print("SINCRONIA CON L'IMMAGINE, da guardare (Read) prima di consegnare: il fotogramma '>' deve mostrare l'elemento appena comparso:")
    for f in fogli:
        print("  " + f)
    if vcode != 0:
        sys.exit(2)


if __name__ == "__main__":
    main()
