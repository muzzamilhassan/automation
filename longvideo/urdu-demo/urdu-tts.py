# Urdu narration for the demo: TTS from URDU SCRIPT (correct pronunciation), while the
# captions show ROMAN URDU ("kya haal hain apka") — the owner's instruction, 2026-12-09.
#
# Input  (stdin or argv[1]): JSON [{ i, urdu, roman }]
# Output (stdout):           JSON [{ i, audio, ms, words: [{ w, t0, t1 }] }]
#   audio = path relative to explainer/public ; words = ROMAN words with Urdu timings
#
# Both texts must have the SAME number of space-separated words, so word k of the Urdu line
# maps to word k of the Roman line. Words are matched by index, never by content.
import asyncio, json, os, sys
import edge_tts

VOICE = os.environ.get("URDU_VOICE", "ur-PK-AsadNeural")   # male, Pakistani Urdu
REL_DIR = os.environ.get("URDU_DIR", "urdu-demo")
PUB = os.path.join("explainer", "public", REL_DIR)
os.makedirs(PUB, exist_ok=True)


def words_of(t):
    return [w for w in str(t).split() if w]


async def synth(item):
    i = item["i"]
    urdu = item["urdu"].strip()
    roman = words_of(item.get("roman") or "")
    urdu_words = words_of(urdu)
    if len(roman) != len(urdu_words):
        raise SystemExit(
            f"line {i}: urdu has {len(urdu_words)} words but roman has {len(roman)} — "
            f"they must match 1:1\n  urdu : {urdu}\n  roman: {item.get('roman')}"
        )
    name = f"line-{i:02d}.mp3"
    path = os.path.join(PUB, name)
    comm = edge_tts.Communicate(urdu, VOICE, boundary="WordBoundary")
    bounds = []
    with open(path, "wb") as f:
        async for ch in comm.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                bounds.append(ch)
    if not bounds:
        raise SystemExit(f"line {i}: no word boundaries came back")
    # WordBoundary offsets are 100-ns ticks relative to the start of the audio
    words = []
    for k, b in enumerate(bounds):
        t0 = b["offset"] / 10000.0
        t1 = (b["offset"] + (b.get("duration") or 0)) / 10000.0
        disp = roman[k] if k < len(roman) else b.get("text", "")
        words.append({"w": disp, "t0": round(t0, 1), "t1": round(t1, 1)})
    ms = round(bounds[-1]["offset"] / 10000.0 + (bounds[-1].get("duration") or 0) / 10000.0, 0)
    return {"i": i, "audio": f"{REL_DIR}/{name}", "ms": int(ms), "words": words}


async def main():
    raw = open(sys.argv[1], encoding="utf-8").read() if len(sys.argv) > 1 else sys.stdin.read()
    items = json.loads(raw)
    out = []
    for it in items:
        out.append(await synth(it))
        print(f"[urdu-tts] line {it['i']}: {out[-1]['ms']} ms, {len(out[-1]['words'])} words", file=sys.stderr)
    json.dump(out, sys.stdout, ensure_ascii=False)


asyncio.run(main())
