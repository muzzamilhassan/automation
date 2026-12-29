"""Draws one part of a Compass film with Manim.

    python film.py <job.json> <part key> [--media_dir DIR] [--check]

Writes <out>/<key>.mp4, silent and exactly `dur` long. Exit code 0 when the film is good, 2 when the job is wrong, 1 on any other error.
Manim makes the shapes and the moves; this file keeps the clock itself, so that moves may overlap and each one starts at its word.
"""
import argparse
import json
import sys
import tempfile
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from check import check_job, is_num  # noqa: E402

CARD, FADE = 1.45, .28


def first_cue(x):
    """The first spoken moment of a scene."""
    if isinstance(x, dict): return min([v for k, v in x.items() if k in CUES and is_num(v)] + [first_cue(v) for v in x.values() if isinstance(v, (dict, list))], default=1e9)
    return min([first_cue(v) for v in x], default=1e9) if isinstance(x, list) else 1e9


CUES = ('t', 'tB', 'startT', 'gainT', 'hotT', 'bigT')


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('job'); ap.add_argument('key'); ap.add_argument('--media_dir'); ap.add_argument('--check', action='store_true')
    a = ap.parse_args(); file = Path(a.job).resolve(); job = json.loads(file.read_text(encoding='utf-8')); part, bad, warn = check_job(job, a.key)
    for w in warn: print(f'WARN {w}')
    if bad: print('\n'.join(f'WRONG {b}' for b in bad), file=sys.stderr); return 2
    if a.check: print('ok'); return 0
    out = Path(job['out']); out = out if out.is_absolute() else file.parent / out; out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f'compass-{a.key}-', ignore_cleanup_errors=True) as tmp: draw(job, part, out / f'{a.key}.mp4', Path(a.media_dir or tmp), file.parent)
    return 0


def draw(job, part, target, media, base):
    import av
    import numpy as np
    from manim import DOWN, UP, Create, FadeIn, FadeOut, Line, Rectangle, Scene, VGroup, config, tempconfig
    from kinds import FIRST, KIND
    from stage import A, DIM, GOLD, INK, Stage, T, load_fonts, mid, note, para, use, wide

    use(bool(job.get('tall'))); w, h, fps, dur = int(job['width']), int(job['height']), job['fps'], part['dur']; load_fonts(job.get('fonts'), base); media.mkdir(parents=True, exist_ok=True)
    if abs(w / h - A.fw / A.fh) > .01: raise SystemExit(f'{w}x{h} is not the shape of a {"tall" if A.tall else "wide"} film')
    with tempconfig(dict(pixel_width=w, pixel_height=h, frame_width=A.fw, frame_height=A.fh, media_dir=str(media), verbosity='ERROR', progress_bar='none')):
        for d in ('text_dir', 'tex_dir'): config.get_dir(d).mkdir(parents=True, exist_ok=True)
        cam = Scene().renderer.camera

        # the ground: navy with a light middle, gold frame, brand; an upright film has its title here too
        y, x = np.mgrid[0:h, 0:w]; r = np.clip(np.hypot((x - w / 2) / (w * .62), (y - h * .42) / (h * .8)), 0, 1)[..., None]
        ground = np.full((h, w, 4), 255, np.uint8); ground[..., :3] = np.clip(np.array([25, 42, 88]) * (1 - r) + np.array([8, 13, 32]) * r + np.random.default_rng(1).uniform(-1.2, 1.2, (h, w, 3)), 0, 255)
        brand = T(job['brand'].upper(), 17 if not A.tall else 22, GOLD); fixed = VGroup(Rectangle(width=A.fw - .52, height=A.fh - .5, stroke_color=GOLD, stroke_width=1.2, stroke_opacity=.28), brand)
        brand.move_to([-A.fw / 2 + .55 + brand.width / 2, A.fh / 2 - .55 - brand.height / 2, 0] if not A.tall else [0, 6.0, 0])
        if A.tall: fixed.add(para(part['title'], 54, A.W, INK, lines=2, least=34).move_to([0, A.title, 0]))
        cam.pixel_array[:] = ground; cam.capture_mobjects([fixed]); ground = cam.pixel_array.copy()

        # when each scene comes: just before its first spoken part, so the old picture stays until there is something new
        card = CARD if part.get('title') and not A.tall else 0; starts = []; tops = part['scenes']
        for i, s in enumerate(tops):
            t = min(first_cue({k: v for k, v in s.items() if k not in ('from', 'to')}), s['to']) - .1; t = max(card, starts[-1] + .4 if starts else card, min(t, max(s['from'], t - FIRST.get(s['kind'], 0)) if s['kind'] != 'path' else s['from'])); starts.append(0 if A.tall and not i and s['kind'] == 'path' else t)
        ends = starts[1:] + [dur]; frames = round(dur * fps); late = []

        def play_card():
            st = Stage(Scene(), 0, card); num = T(str(part['number']), 150, GOLD).move_to([0, 1.0, 0]) if part.get('number') is not None else None
            ti = para(part['title'], 60, 11.5, INK, lines=2); up = (len(ti.lines) - 1) * .5; ti.move_to([0, -.42 + up if num else .35 + up, 0], aligned_edge=UP); num = num.shift(UP * up) if num else None; ln = Line([-1.1, 0, 0], [1.1, 0, 0], color=GOLD, stroke_width=4).move_to([0, ti.get_bottom()[1] - .45, 0]); g = [m for m in (num, ti, ln) if m is not None]
            st.at(0, lambda: ([FadeIn(num, scale=.7)] if num else []) + [FadeIn(ti, shift=UP * .25), Create(ln)], .45, 0); st.at(card - .3, lambda: [FadeOut(m) for m in g], .28, 0); return st

        def scene(i):
            s = tops[i]; st = Stage(Scene(), starts[i], ends[i]); KIND[s['kind']](st, s); words = s.get('note') or ''; must = {'path': 'a sketch, not the exact price', 'paper': 'a drawing'}.get(s['kind'])
            if must and must not in words.lower(): words = f'{must} · {words}' if words else must
            if words: st.at(starts[i], lambda: FadeIn(note(words)), .4, 0, cue=False)
            late.extend((i + 1, s['kind'], *x) for x in st.late); return st

        says = Captions(part.get('words') or [], A, T, mid, wide, GOLD, INK, VGroup) if A.tall else None
        target.parent.mkdir(parents=True, exist_ok=True); half = target.with_suffix('.part.mp4')
        with av.open(str(half), 'w', options={'movflags': '+faststart'}) as box:
            film = box.add_stream('libx264', rate=Fraction(fps).limit_denominator(1001), options={'crf': '16', 'preset': 'veryfast'}); cc = film.codec_context; cc.width, cc.height, cc.pix_fmt = w, h, 'yuv420p'
            now, st = -2, play_card() if card else None; picture = None; last = None; frame = None
            if st: now = -1
            for f in range(frames):
                t = f / fps; i = max([k for k, x in enumerate(starts) if x <= t + 1e-6], default=-1 if card else -2)
                if i != now: now = i; st = scene(i)
                changed = st.step(t) if st else picture is None
                if changed or picture is None:
                    cam.pixel_array[:] = ground
                    if st: cam.capture_mobjects(st.scene.mobjects)
                    picture = cam.pixel_array.copy()
                go = ends[now] if now >= 0 else None; k = 1.0
                if go is not None and not (now == len(tops) - 1 and A.tall): k = max(0, min(1, (go - 1 / fps - t) / FADE))
                c = says.at(t) if says else None; state = (k, c)
                if changed or state != last or frame is None:
                    a = picture
                    if k < 1: a = (ground + (picture.astype(np.float32) - ground) * k).round().astype(np.uint8)
                    if c is not None: cam.pixel_array[:] = a; cam.capture_mobjects([says.mob(c)]); a = cam.pixel_array
                    frame = av.VideoFrame.from_ndarray(np.ascontiguousarray(a[..., :3]), format='rgb24').reformat(format='yuv420p'); last = state
                frame.pts = f
                for p in film.encode(frame): box.mux(p)
            for p in film.encode(): box.mux(p)
        half.replace(target)
    for n, kind, name, by in late: print(f'LATE {part["key"]} scene {n} ({kind}) {name}: {by:.2f}s')
    print(f'ok {target} {frames} frames')


class Captions:
    """The spoken words of an upright film: a few at a time, the current one gold."""
    def __init__(self, words, A, T, mid, wide, gold, ink, group):
        self.A, self.T, self.mid, self.gold, self.ink, self.group, self.made = A, T, mid, gold, ink, group, {}; self.words = words; self.rows = []; row = []
        for i, w in enumerate(words):
            row.append(i); text = ' '.join(words[k]['w'] for k in row); ends = w['w'].rstrip('"”’\'')[-1:] in '.?!,;:'; nxt = words[i + 1] if i + 1 < len(words) else None
            if nxt is None or len(text) + 1 + len(nxt['w']) > 18 or len(row) == 4 or (ends and (len(row) > 1 or w['w'][-1:] in '.?!')) or nxt['t0'] - w['t1'] > .5: self.rows.append(row); row = []
        self.size = max(50, min([62] + [62 * A.W / wide(' '.join(words[k]['w'] for k in r), 62) for r in self.rows]))  # one size in the whole film

    def at(self, t):
        for n, row in enumerate(self.rows):
            end = self.words[self.rows[n + 1][0]]['t0'] if n + 1 < len(self.rows) else 1e9
            if self.words[row[0]]['t0'] - .06 <= t < min(end - .06, self.words[row[-1]]['t1'] + .7): return n, max([k for k, i in enumerate(row) if self.words[i]['t0'] - .06 <= t], default=0)
        return None

    def mob(self, state):
        if state not in self.made:
            n, now = state; row = [self.words[i]['w'] for i in self.rows[n]]; m = self.T(' '.join(row), self.size, self.ink, w=self.A.W); i = 0
            for k, word in enumerate(row):
                size = len(word.replace(' ', ''))
                if k == now: self.group(*m[i:i + size]).set_color(self.gold)
                i += size
            self.made[state] = self.mid(m, 0, self.A.words)
        return self.made[state]


if __name__ == '__main__': sys.exit(main())
