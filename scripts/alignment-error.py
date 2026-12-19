#!/usr/bin/env python3
"""M0 — how far the production word aligner is from the truth (plan §9, AC8; spec B10).

Runs the REAL production path in explainer/voice_lines.py — human_tts() with whisper_aligner()
(faster-whisper tiny.en + known-script mapping) — but with Edge TTS as the voice, because Edge
reports exact word boundaries: those are the ground truth. Each aligned word start is compared with
Edge's own start for the same word.

    python scripts/alignment-error.py --srt <lf-srt-*.srt> [--sentences 40] [--voice en-US-AndrewNeural] [--out result.json]

Read-only: it writes only the optional --out JSON (and temp audio, deleted). It calls Edge TTS (the
same Microsoft service production uses) with narration that is already public on YouTube.
Limitation: production long videos use Kokoro, whose audio differs; this measures the aligner, not Kokoro.
"""
import argparse
import asyncio
import difflib
import json
import os
import statistics
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "explainer"))
import voice_lines as vl  # noqa: E402  (production code under test)


def srt_text(path):
    lines = []
    for block in open(path, encoding="utf-8").read().replace("\r", "").split("\n\n"):
        rows = [r.strip() for r in block.split("\n") if r.strip()]
        k = next((i for i, r in enumerate(rows) if "-->" in r), None)
        if k is not None:
            lines.append(" ".join(rows[k + 1:]))
    return " ".join(lines)


def decode_f32(mp3, sr=24000):
    import numpy as np
    raw = subprocess.run([vl.FF, "-v", "error", "-i", mp3, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy(), sr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--srt", required=True)
    ap.add_argument("--sentences", type=int, default=40)
    ap.add_argument("--voice", default="en-US-AndrewNeural")
    ap.add_argument("--out")
    a = ap.parse_args()

    sents = vl.split_sentences(srt_text(a.srt))[: a.sentences]
    text = " ".join(sents)
    truth, sizes = [], []
    tmp = tempfile.mkdtemp(prefix="align-")

    def synth(s, speed):
        mp3 = os.path.join(tmp, f"s{len(sizes)}.mp3")
        words = asyncio.run(vl.synth_edge(s, "warm", a.voice, mp3, speed))
        samples, sr = decode_f32(mp3)
        truth.append(words)
        sizes.append(samples.size)
        return samples, sr

    t0 = time.time()
    _, sr, words, matched, total = vl.human_tts(text, synth, vl.whisper_aligner(), base_speed=1.0, mood="warm", lead_ms=120)
    secs = time.time() - t0

    # rebuild each sentence's start exactly as human_tts lays the audio out (lead, sentence, pause, …)
    starts, pos = [], int(sr * 120 / 1000)
    for k, s in enumerate(sents):
        starts.append(pos / sr)
        pos += sizes[k] + (int(sr * vl.pause_after(s) / 1000) if k < len(sents) - 1 else 0)
    true_words = [(w["w"], starts[k] + w["s"]) for k, ws in enumerate(truth) for w in ws]

    sm = difflib.SequenceMatcher(a=[vl.norm(w["w"]) for w in words], b=[vl.norm(t[0]) for t in true_words], autojunk=False)
    errs = []
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            errs.append((words[blk.a + k]["s"] - true_words[blk.b + k][1]) * 1000)
    absd = sorted(abs(e) for e in errs)
    q = lambda p: absd[min(len(absd) - 1, int(round((len(absd) - 1) * p)))] if absd else None
    res = {
        "srt": os.path.basename(a.srt), "voice": a.voice, "sentences": len(sents), "script_words": total,
        "aligner_heard": matched, "heard_ratio": round(matched / total, 3) if total else None,
        "compared_words": len(errs), "median_abs_ms": round(q(0.5), 1) if absd else None, "p90_abs_ms": round(q(0.9), 1) if absd else None,
        "share_over_100ms": round(sum(1 for e in absd if e > 100) / len(absd), 3) if absd else None,
        "median_signed_ms": round(statistics.median(errs), 1) if errs else None,
        "seconds": round(secs, 1), "audio_seconds": round(pos / sr, 1),
    }
    print(json.dumps(res, indent=1))
    if a.out:
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump(res, f, indent=1)


if __name__ == "__main__":
    main()
