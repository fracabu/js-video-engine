"""Trascrive un audio registrato con faster-whisper e produce la linea temporale per il video.

uso: python -I transcribe.py <audio> <cartella-progetto> [--model small|medium|large-v3] [--lang it] [--prompt "glossario"]

Output nella cartella progetto:
  words.json      {source, duration, words:[{w,s,e}], segments:[{text,s,e}]}  <- letto dal runtime (cue)
  transcript.txt  segmenti con timestamp (per scrivere le scene)
  captions.srt    sottotitoli
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jsv_common import ffmpeg, media_duration, write_srt, write_transcript_txt, write_words  # noqa: E402

DEFAULT_PROMPT = ("Lezione per concorsi pubblici. Costituzione, legge 241 del 1990, decreto legislativo, "
                  "pubblica amministrazione, procedimento amministrativo, articolo, comma, TAR, Consiglio di Stato.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("project")
    ap.add_argument("--model", default="small", help="tiny|base|small|medium|large-v3 (più grande = più preciso e lento)")
    ap.add_argument("--lang", default="it")
    ap.add_argument("--prompt", default=DEFAULT_PROMPT, help="glossario/contesto per migliorare termini tecnici")
    ap.add_argument("--device", default="cpu")
    args = ap.parse_args()

    os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
    import warnings
    warnings.filterwarnings("ignore")
    # PyAV (usato da faster-whisper solo per decodificare) può essere bloccato da Windows Smart App Control:
    # decodifichiamo noi con ffmpeg e passiamo i campioni (16 kHz mono float32) direttamente al modello.
    try:
        import av  # noqa: F401
    except Exception:
        import types
        sys.modules["av"] = types.ModuleType("av")
    import numpy as np
    from faster_whisper import WhisperModel

    audio = Path(args.audio).resolve()
    proj = Path(args.project).resolve()
    proj.mkdir(parents=True, exist_ok=True)
    print(f"Carico modello {args.model} ({args.device})...", flush=True)
    model = WhisperModel(args.model, device=args.device, compute_type="int8" if args.device == "cpu" else "float16")
    pcm = subprocess.run([ffmpeg(), "-v", "error", "-i", str(audio), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    samples = np.frombuffer(pcm, dtype=np.float32)
    segments, info = model.transcribe(samples, language=args.lang, word_timestamps=True, vad_filter=True,
                                      initial_prompt=args.prompt or None, beam_size=5)
    words, segs = [], []
    for seg in segments:
        segs.append({"text": seg.text.strip(), "s": round(seg.start, 3), "e": round(seg.end, 3)})
        for w in seg.words or []:
            t = w.word.strip()
            if t and words and (t[0] in "'’" or words[-1]["w"][-1] in "'’"):  # "l" + "'articolo" -> "l'articolo"
                words[-1]["w"] += t
                words[-1]["e"] = round(w.end, 3)
            elif t:
                words.append({"w": t, "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 2)})
        print(f"  [{seg.start:7.2f}] {seg.text.strip()}", flush=True)
    try:
        source = audio.relative_to(proj).as_posix()
    except ValueError:
        source = str(audio)
    data = {"source": source, "duration": round(media_duration(audio), 3), "language": info.language,
            "words": words, "segments": segs}
    write_words(data, proj / "words.json")
    write_transcript_txt(data, proj / "transcript.txt")
    write_srt(words, proj / "captions.srt")
    low = [w for w in words if w.get("p", 1) < 0.5]
    print(f"\nOK: {len(words)} parole, {len(segs)} segmenti, durata {data['duration']:.1f}s -> {proj / 'words.json'}")
    if low:
        print(f"ATTENZIONE: {len(low)} parole a bassa confidenza (verifica termini giuridici/numeri):")
        print("  " + ", ".join(f"{w['w']}@{w['s']:.1f}s" for w in low[:40]))


if __name__ == "__main__":
    main()
