"""Colours, letters, places and the clock of a Compass film. A Stage is one scene: things to draw, and moves that start at a time."""
import re
from pathlib import Path
from types import SimpleNamespace

import manimpango
import numpy as np
from manim import DOWN, LEFT, RIGHT, UP, FadeIn, Text, VGroup, VMobject, rate_functions as RF, tempconfig
from manim.animation.animation import prepare_animation

HERE = Path(__file__).resolve().parent
NAVY = '#0A1128'; GOLD = '#E8C15A'; PALE = '#F6E3A6'; INK = '#F2EEE3'; RED = '#E2564D'; DIM = '#8C94AD'; STEEL = '#3A4E86'; BLUE2 = '#5B78C4'; DEEP = '#1B2B50'; GREEN2 = '#6FBF8B'
TONES = {'gold': GOLD, 'red': RED, 'ink': INK, 'blue': BLUE2, 'dim': STEEL}
FONT = {'bold': 'Compass Bold', 'text': 'Compass Text'}

# Where things may stand: left, right, bottom, top of the drawing, and the heights of the fixed lines. One unit is 135 px at full size.
WIDE = dict(tall=False, fw=1920 / 135, fh=8.0, L=-6.2, R=6.2, B=-3.1, T=2.9, tag=2.68, note=-3.45, note_size=19)
TALL = dict(tall=True, fw=8.0, fh=1920 / 135, L=-3.0, R=3.0, B=-2.3, T=3.75, tag=3.45, note=-2.55, note_size=22, title=4.85, words=-3.4)
A = SimpleNamespace(**WIDE)


def use(tall):
    A.__dict__.clear(); A.__dict__.update(TALL if tall else WIDE); A.W = A.R - A.L; A.cy = (A.B + A.T) / 2


use(False)


def V(x, y): return np.array([x, y, 0.0])


def load_fonts(fonts, base):
    for name, file in (('bold', 'CompassBold.ttf'), ('text', 'CompassText.ttf')):
        path = Path((fonts or {}).get(name) or HERE / 'fonts' / file)
        if not path.is_absolute(): path = base / path
        if not path.exists(): path = HERE / 'fonts' / file
        if not manimpango.register_font(str(path)): raise SystemExit(f'the font {path} cannot be loaded')


# ---------- letters
_made = {}


def clean(s): return re.sub(r'(?<![\w.,])-(?=[$£€]?\d)', '−', s.strip())


CAP, LEAD = .00983, .0166  # height of a capital letter, and from line to line, for each point of size
STANDS = 'HIEFTLMNPRXhiklmnrxz147', 'ABCDGKOSUVWYZabcdeosuvwt0235689'  # letters that end on the line they stand on (the second row dips a hair)


def _shape(s, bold):
    """The outlines of a text at size 48, kept: a list of points, one for each letter (spaces have none)."""
    if (s, bold) not in _made:
        if len(_made) > 3000: _made.clear()
        with tempconfig({'pixel_width': 30000}):  # Pango breaks a line at the width of the film: never here
            m = Text(s, font=FONT['bold' if bold else 'text'], font_size=48, disable_ligatures=True)
        _made[s, bold] = [g.points.copy() for g in m.submobjects if len(g.points) and np.ptp(g.points[:, :2], axis=0).max() > 1e-6]
    return _made[s, bold]


def _put(shapes, k, color):
    g = VGroup()
    for p in shapes: v = VMobject(fill_color=color, fill_opacity=1, stroke_width=0); v.points = p * k; g.add(v)
    return g


def _foot(m, s, size):
    """Remembers how large the letters are and which one stands on the line, for seat() and mid()."""
    bare = ''.join(s.split()); at = next((bare.index(c) for row in STANDS for c in bare if c in row), None)
    m.foot = m[at] if at is not None and at < len(m) else None; m.size = size; return m


def T(s, size=40, color=INK, bold=True, w=None):
    s = clean(s); m = _put(_shape(s, bold), size / 48, color)
    if w and m.width > w: size *= w / m.width; m.scale(w / m.width)
    return _foot(m, s, size)


def seat(m, x, y, edge=None):
    """Stands a line of text on the line y, so that words beside each other stand level."""
    m.move_to([x, m.get_center()[1], 0], aligned_edge=edge) if edge is not None else m.move_to([x, m.get_center()[1], 0])
    return m.shift(UP * (y - (m if m.foot is None else m.foot).get_bottom()[1]))


def mid(m, x, y, edge=None):
    """The same, with the middle of its capital letters at y (of all its lines, if it has more than one)."""
    return seat(m, x, y + (LEAD * (len(getattr(m, 'lines', [m])) - 1) - CAP) * m.size / 2, edge)


def N(s, size=40, color=INK, w=None):
    """A number that is counting: put together from single letters, so a new number costs nothing."""
    x, out = 0, []; first = lambda p: p[:, 0].min(); zero = first(_shape('00', True)[1]) - first(_shape('00', True)[0])
    for c in clean(s):
        if c == ' ': x += .5 * zero; continue
        a, b, z = _shape(f'0{c}0', True); at = np.array([first(a) + zero, a[:, 1].min(), 0]); out.append(b - at + np.array([x, 0, 0])); x += first(z) - first(a) - zero
    m = _put(out, size / 48, color); m.move_to([0, 0, 0])
    if w and m.width > w: size *= w / m.width; m.scale(w / m.width)
    return _foot(m, clean(s), size)


def wide(s, size, bold=True):
    """How wide a line of text is, without making it."""
    one = lambda x: max(p[:, 0].max() for p in _shape(x, bold)) - min(p[:, 0].min() for p in _shape(x, bold)); w = s.split()
    return (sum(map(one, w)) + (len(w) - 1) * (one('n n') - one('nn'))) * size / 48 * 1.01


def para(s, size, w, color=INK, lines=3, least=22, bold=True, left=False, h=None):
    """The text on up to `lines` lines, as big as fits (never above `size`)."""
    words = clean(s).split()
    while True:
        out = ['']
        for word in words:
            longer = f'{out[-1]} {word}'.strip()
            if out[-1] and wide(longer, size, bold) > w: out.append(word)
            else: out[-1] = longer
        fits = len(out) <= lines and all(wide(x, size, bold) <= w for x in out) and (not h or len(out) * size * .0175 <= h)
        if fits or size <= least: break
        size -= 2
    if len(out) > 1:  # no single short word alone on the last line
        a = out[-2].split()
        while len(a) > 1 and wide(f'{a[-1]} {out[-1]}', size, bold) < wide(' '.join(a[:-1]), size, bold): out[-1] = f'{a.pop()} {out[-1]}'; out[-2] = ' '.join(a)
    if h and size * (CAP + LEAD * (len(out) - 1)) > h: size = h / (CAP + LEAD * (len(out) - 1))
    size *= min(1, w / max(wide(x, size, bold) for x in out)); m = VGroup(); m.lines = []
    for i, x in enumerate(out):
        line = seat(T(x, size, color, bold), 0, -i * LEAD * size, LEFT if left else None); m.lines.append(line); m.add(*line.submobjects)
    m.rows, m.size, m.foot = out, size, m.lines[0].foot; m.center()
    return m


def same(texts, size, w, color=INK, lines=1, least=22, left=False, h=None):
    """Some texts of one kind, all in one size: the size of the one that needs the smallest."""
    ws = w if isinstance(w, (list, tuple)) else [w] * len(texts)
    size = min([size] + [para(x, size, a, lines=lines, least=least, left=left, h=h).size for x, a in zip(texts, ws)])
    return [para(x, size, a, color, lines=lines, least=least, left=left, h=h) for x, a in zip(texts, ws)]


def tag(s):
    """The line over a drawing (upright films: one or two lines, from the top of the drawing down)."""
    if A.tall: return para(s, 44, A.W, lines=2, least=34).move_to([0, A.T - .12, 0], aligned_edge=UP)
    return mid(T(s, 40, w=A.W), A.L + .1, A.tag, LEFT)


def note(s):
    if not A.tall: return mid(T(s, A.note_size, DIM, False, w=A.W), 0, A.note)
    m = para(s, A.note_size, A.W, DIM, lines=3, least=18, bold=False); m.move_to([0, A.note, 0])
    return m.shift(UP * max(0, A.words + .42 - m.get_bottom()[1]))  # never into the spoken words


# ---------- the numbers inside a text
UNIT = {'thousand': 1e3, 'million': 1e6, 'billion': 1e9, 'trillion': 1e12, 'k': 1e3, 'm': 1e6, 'b': 1e9, 't': 1e12}


def read_number(s):
    """'$5.5 million' -> before, 5500000, after, decimals, has a unit, has a comma"""
    s = clean(s); m = re.search(r'(\d[\d,]*(?:\.\d+)?)(?:\s*(thousand|million|billion|trillion|[KMBT])\b)?', s, re.I)
    raw = m[1].rstrip(','); unit = UNIT[m[2].lower()] if m[2] else 1
    return s[:m.start()], float(raw.replace(',', '')) * unit, s[m.end():], len(raw.split('.')[1]) if '.' in raw else 0, bool(m[2]), ',' in raw


# ---------- one scene
class Stage:
    def __init__(self, scene, start, end):
        self.scene, self.start, self.end = scene, start, end
        self.events, self.active, self.boxes, self.hot, self.late, self.tweens = [], [], [], [], [], []
        self.now = start; self.busy_until = start; self.pulses = 0; self.dirty = True

    # --- building
    def add(self, *mobs): self.scene.add(*mobs)

    def at(self, t, make, rt=.4, lead=.1, hot=None, cue=True, name=''):
        """At `lead` seconds before `t`, start the animations that make() gives (or a list of them)."""
        go = max(self.start, t - lead)
        if cue and go - t > .35: self.late.append((name, go - t))
        self.events.append((go, len(self.events), make, rt, hot))
        return go

    def fade(self, t, mob, rt=.35, lead=.1, shift=None, scale=None, hot=True, name='', cue=True):
        kw = {}
        if shift is not None: kw['shift'] = shift
        if scale is not None: kw['scale'] = scale
        self.at(t, lambda: FadeIn(mob, **kw), rt, lead, mob if hot else None, name=name, cue=cue)
        return mob

    def tween(self, t, tracker, to, rt=1.0, ease=RF.ease_in_out_cubic, lead=.1, cue=False, name=''):
        go = self.at(t, lambda: None, 0, lead, cue=cue, name=name)
        self.tweens.append([go, go + rt, tracker, None, to, ease])
        return go + rt

    def box(self, draw, live=False):
        """Something drawn again from trackers whenever a number moves; live: drawn again on every frame."""
        b = VGroup(); b.draw, b.live = draw, live
        self.boxes.append(b); self.scene.add(b)
        return b

    # --- running
    def _begin(self, anim, t0, rt):
        anim = prepare_animation(anim); anim._setup_scene(self.scene); anim.begin()
        self.active.append((anim, t0, max(rt, 1e-3)))

    def step(self, now):
        """Moves everything to `now`; returns True when the picture changed."""
        self.now = now; changed = self.dirty; self.dirty = False
        for e in sorted((x for x in self.events if x[0] <= now + 1e-6), key=lambda x: x[:2]):
            made = e[2]()
            for a in made if isinstance(made, (list, tuple)) else [made] if made is not None else []: self._begin(a, e[0], e[3])
            if e[4] is not None: self.hot.append(e[4])
            self.busy_until = max(self.busy_until, e[0] + e[3]); changed = True
        self.events = [x for x in self.events if x[0] > now + 1e-6]
        moving = False
        for tw in self.tweens:
            a, b, tracker, first, to, ease = tw
            if now + 1e-6 < a: continue
            if first is None: tw[3] = first = tracker.get_value()
            k = min(1, (now - a) / max(b - a, 1e-3)); tracker.set_value(first + (to - first) * ease(k)); moving = True
            self.busy_until = max(self.busy_until, b)
            if k >= 1 - 1e-9: tw[0] = None
        self.tweens = [x for x in self.tweens if x[0] is not None]
        self._breathe(now)
        for a in list(self.active):
            anim, t0, rt = a; k = min(1, (now - t0) / rt); anim.interpolate(k); changed = True
            if k >= 1 - 1e-9: anim.finish(); anim.clean_up_from_scene(self.scene); self.active.remove(a)
        for b in self.boxes:
            if b.live or moving or changed or not b.submobjects:
                b.submobjects = list(b.draw().submobjects); changed = changed or b.live
        return changed or moving

    def _breathe(self, now):
        """No drawing stands still for long (CD5): after 2.6 quiet seconds something on screen swells a little."""
        coming = min([x[0] for x in self.events] + [self.end])
        if self.active or now - self.busy_until < 2.6 or coming - now < 1.1: return
        shown = {id(x) for m in self.scene.mobjects for x in m.get_family()}
        seen = [m for m in self.hot if id(m) in shown]
        if not seen: return
        m = seen[-1 - self.pulses % len(seen)]; self.pulses += 1
        self._begin(m.animate(rate_func=RF.there_and_back).scale(1.07 if m.width < 5 else 1.035), now, 1.0); self.busy_until = now + 1.0
