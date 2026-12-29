"""The fifteen kinds of scene. Each function puts its moves on the clock of a Stage; every kind has a wide and an upright (A.tall) layout."""
import re

import numpy as np
from manim import DL, DOWN, DR, LEFT, ORIGIN, RIGHT, UL, UP, UR, Arrow, Create, DashedLine, DashedVMobject, Dot, FadeIn, FadeOut, Flash, GrowArrow, Line, Rectangle, RoundedRectangle, Underline, ValueTracker, VGroup, VMobject, Write, rate_functions as RF

from check import HAIR
from drawings import DRAW, STILL, blinks, box, bubble, clock, fill, ground, man
from stage import N, wide, A, BLUE2, DEEP, DIM, GOLD, INK, NAVY, PALE, RED, STEEL, TONES, T, V, clean, para, read_number, tag


def need(x): return 100 * x / (100 - x)
def minus(s): s = clean(s); return f'−{s}' if s[:1].isdigit() else s
def plus(s): s = clean(s); return f'+{s}' if s[:1].isdigit() else s
def pick(wide, tall): return tall if A.tall else wide
def after(S, t, most, rest=.7): return max(.6, min(most, S.end - t - rest))


def head(S, s, t=None):
    if s.get('label'): S.fade(t if t is not None else S.start, tag(s['label']), .35, shift=RIGHT * .3, hot=False, name='label')


def ghost(S, t, w, h, x, y, edge):
    """The dashed red box that shows how much is gone."""
    m = DashedVMobject(Rectangle(width=w, height=h, stroke_color=RED, stroke_width=2.5).move_to([x, y, 0], aligned_edge=edge), num_dashes=max(20, round((w + h) * 7)))
    S.at(t, lambda: FadeIn(m), .1, 0, cue=False)


def fall_times(S, r):
    """When the bar grows and when it falls: the fall starts with the first of 'to $50' and 'by half'."""
    grow = min(x['t'] for x in (r['hi'], r['lo'], r.get('pct')) if x); first = min(x['t'] for x in (r['lo'], r.get('pct')) if x)
    return grow, max(max(S.start, grow - .1) + .55, first - .3)


# ---------------------------------------------------------------- words and numbers
def words(S, s):
    a = para(s['a'], pick(62, 66), pick(11.6, A.W), lines=pick(3, 5), least=30, h=pick(2.4, 3.2)); y = pick(0, A.cy)
    if not s.get('b'):
        a.move_to([0, y, 0]); S.fade(s['t'], a, .4, shift=UP * .2, name='a')
        S.at(s['t'] + .9, lambda: Create(Line(LEFT * .9, RIGHT * .9, color=GOLD, stroke_width=5).move_to([0, a.get_bottom()[1] - .5, 0])), .5, cue=False); return
    color = TONES[s.get('tone', 'gold')]; b = para(s['b'], pick(78, 80), pick(11.6, A.W), color, lines=pick(3, 5), least=32, h=pick(2.6, 3.2))
    VGroup(a, b).arrange(DOWN, buff=pick(.6, .7)).move_to([0, y, 0])
    S.fade(s['t'], a, .4, shift=UP * .2, name='a'); S.fade(s['tB'], b, .4, scale=.85, name='b')
    S.at(s['tB'] + .5, lambda: Create(Underline(b, color=RED if color != RED else GOLD, buff=.16, stroke_width=6)), .45, cue=False)


def big(S, s):
    color = TONES[s.get('tone', 'gold')]; size, w, y = pick(150, 130), pick(11.4, A.W), pick(.45, 1.4); has = s.get('label') or s.get('endLabel')
    final = T(s['value'], size, color, w=w).move_to([0, y if has else pick(.1, A.cy), 0]); at = final.get_center(); land = s['t']; k = final.height
    under = lambda x: para(x, pick(46, 50), A.W, DIM, lines=pick(1, 3), least=30).move_to([0, at[1] - k / 2 - pick(.75, .65), 0], aligned_edge=UP)
    l1 = under(s['label']) if s.get('label') else None; l2 = under(s['endLabel']) if s.get('endLabel') else None
    if s.get('start'):
        pre, n1, post, dec, unit, comma = read_number(s['value']); pre0, n0, post0, dec0, unit0, comma0 = read_number(s['start'])
        v = ValueTracker(n0); done = ValueTracker(0); shown = ValueTracker(0); d = 0 if unit or unit0 else max(dec, dec0); commas = unit or unit0 or comma or comma0 or '$' in pre
        def draw():
            if not shown.get_value(): return VGroup()
            if done.get_value(): return VGroup(final.copy())
            x = v.get_value(); m = T(s['start'], size, color) if x == n0 else N(f'{pre}{x:,.{d}f}{post}' if commas else f'{pre}{x:.{d}f}{post}', size, color); full = max(wide(s['value'], size), wide(s['start'], size))
            return VGroup(m.scale(min(1, w / max(m.width, full))).move_to(at))
        S.box(draw); S.tween(s['startT'], shown, 1, .01, cue=True, name='start')
        if l1: S.fade(s['startT'], l1, .35, hot=False)
        go = max(max(S.start, s['startT'] - .1) + .45, min(land - .2, land - 2.4)); go = min(go, land + .1); ratio = max(n1, n0, 1) / max(min(n0, n1), 1)
        end = S.tween(go, v, n1, max(.35, land + .25 - go), RF.ease_in_expo if ratio > 50 and n1 > n0 else RF.ease_in_out_cubic, 0); S.tween(end, done, 1, .01, lead=0)
        S.at(end, lambda: Flash(final, color=color, line_length=.4, flash_radius=min(k, 1.6) + w * .16, num_lines=18), .5, 0, cue=False)
        if l2: S.at(end, lambda: ([FadeOut(l1)] if l1 else []) + [FadeIn(l2)], .3, 0, l2, cue=False)
        elif l1: S.at(end, lambda: None, 0, 0, l1, cue=False)
    else:
        S.fade(land, final, .4, scale=.6, name='value')
        if color == GOLD: S.at(land + .25, lambda: Flash(final, color=GOLD, line_length=.35, flash_radius=final.width / 2 + .35, num_lines=16), .55, cue=False)
        l = l1 or l2
        if l: S.fade(land + .25, l, .35, hot=False, cue=False)
        if l1 and l2: S.at(land + 2.2, lambda: [FadeOut(l1), FadeIn(l2)], .35, cue=False)


# ---------------------------------------------------------------- falls and bars
def upright_fall(S, r, x, base, H, w, size, row, side=0, percent=True):
    """One bar that falls; the lost part stays as a dashed box with the percent in it. side: room to the right of the bar for a percent that does not fit."""
    u = H / r['hi']['n']; k = r['lo']['n']; v = ValueTracker(0); y = lambda n: base + n * u; grow, down = fall_times(S, r)
    S.box(lambda: VGroup(fill(Rectangle(width=w, height=max(.012, v.get_value() * u)), GOLD).move_to([x, base, 0], aligned_edge=DOWN)))
    S.tween(grow, v, r['hi']['n'], .5, RF.ease_out_cubic, cue=True, name=f'{row}bar')
    S.fade(max(r['hi']['t'], grow + .15), T(r['hi']['text'], size, w=w * 1.7 if side else w * 1.3).move_to([x, y(r['hi']['n']) + size * .0095, 0]), .3, hot=False, name=f'{row}hi')
    ghost(S, down, w, H, x, base, DOWN); S.tween(down, v, k, .65, RF.ease_in_quad, 0)
    gap = H - k * u; tall = size * .0165; inside = k * u >= tall + .25; low = T(r['lo']['text'], size, NAVY if inside else INK, w=w - .24)
    low.move_to([x, y(k) - tall / 2 - .12 if inside else y(k) + tall / 2 + .1, 0]); S.fade(max(r['lo']['t'], down + .4), low, .25, .05, hot=True, name=f'{row}lo')
    if percent and r.get('pct'):
        p = T(minus(r['pct']['text']), size * 1.05, RED, w=w - .24); free = gap - (0 if inside else tall + .15)
        if free >= p.height + .2: p.move_to([x, y(r['hi']['n']) - free / 2, 0])
        else: p = T(minus(r['pct']['text']), size * 1.05, RED, w=max(.9, side)).next_to([x + w / 2, y(r['hi']['n']) - gap / 2, 0], RIGHT, buff=.14)
        S.fade(max(r['pct']['t'], down + .35), p, .3, 0, scale=.7, name=f'{row}pct')
    return y(k), y(r['hi']['n'])


def fall(S, s):
    head(S, s); x, w, base = pick(-3.0, -1.75), pick(2.4, 2.2), pick(-2.6, -1.95); H = pick(4.3 if s.get('label') else 4.9, 4.5 if s.get('label') else 5.0); X = pick(3.0, 1.35); W = pick(6.0, 3.0)
    S.at(S.start, lambda: Create(ground(x - w * .85, x + w * .85, base) if not A.tall else ground(A.L, x + w * .7, base)), .4, 0, cue=False)
    y0, y1 = upright_fall(S, s, x, base, H, w, 46, '', percent=False); pct = s.get('pct')  # its percent stands large beside it
    if pct: S.fade(max(pct['t'], fall_times(S, s)[1] + .1), T(minus(pct['text']), pick(104, 88), RED, w=W).move_to([X, pick(1.0, 2.0), 0]), .45, shift=DOWN * .6, name='pct')
    if s.get('back'):
        t = plus(s['back']['text']); m = re.match(r'^([+−]?[$£€]?[\d.,]+%?)\s*(.*)$', t); num, rest = (m[1], m[2]) if m else (None, t)
        g = VGroup(T(num, pick(110, 84), GOLD, w=W)) if num else VGroup()
        g.add(para(rest or 'to get back', pick(40, 40) if num else 56, W, INK if num else GOLD, lines=3)); g.arrange(DOWN, buff=.28).move_to([X, pick(-1.35, -.75), 0])
        ax = x + w / 2 + pick(.45, .32); S.at(s['back']['t'], lambda: GrowArrow(Arrow([ax, y0, 0], [ax, y1, 0], color=GOLD, buff=0, stroke_width=7, max_tip_length_to_length_ratio=.18)), .6, cue=False)
        S.fade(s['back']['t'], g, .4, scale=.7, name='back')


def lying_fall(S, r, top, h, row):
    """The same fall as a bar that lies down (upright films): label and first amount over it, the second amount in it."""
    W = A.W; u = W / r['hi']['n']; k = r['lo']['n']; v = ValueTracker(0); H = min(.95, h * .42); size = 40; y = top - .62 - H / 2; grow, down = fall_times(S, r)
    lab = T(r['label'], 38, DIM, w=W * .52).move_to([A.L, top - .32, 0], aligned_edge=LEFT); S.fade(grow, lab, .3, hot=False, name=f'{row}label', cue=False)
    S.box(lambda: VGroup(fill(Rectangle(width=max(.012, v.get_value() * u), height=H), GOLD).move_to([A.L, y, 0], aligned_edge=LEFT))); S.tween(grow, v, r['hi']['n'], .5, RF.ease_out_cubic, cue=True, name=f'{row}bar')
    S.fade(max(r['hi']['t'], grow + .15), T(r['hi']['text'], 42, w=W * .42).move_to([A.R, top - .32, 0], aligned_edge=RIGHT), .3, hot=False, name=f'{row}hi')
    ghost(S, down, W, H, A.L, y, LEFT); S.tween(down, v, k, .65, RF.ease_in_quad, 0)
    low = T(r['lo']['text'], size, NAVY); edge = A.L + k * u; inside = k * u >= low.width + .3; gap = W - k * u
    if not inside: low.set_color(INK)
    if not inside and gap < low.width + .3: low.scale_to_fit_width(max(.6, gap - .3))
    low.move_to([edge - .15 if inside else edge + .15, y, 0], aligned_edge=RIGHT if inside else LEFT); S.fade(max(r['lo']['t'], down + .4), low, .25, .05, name=f'{row}lo')
    foot = y - H / 2 - .3
    if r.get('pct'):
        p = T(minus(r['pct']['text']), 42, RED); free = gap - (0 if inside else low.width + .3)
        if free >= p.width + .3: p.move_to([A.R - free / 2, y, 0])
        else: p.scale(.9).move_to([A.R, foot, 0], aligned_edge=RIGHT)
        S.fade(max(r['pct']['t'], down + .35), p, .3, 0, scale=.7, name=f'{row}pct')
    if r.get('back'): S.fade(r['back']['t'], T(plus(r['back']['text']), 36, GOLD).move_to([A.L, foot, 0], aligned_edge=LEFT), .35, shift=RIGHT * .3, name=f'{row}back')


def falls(S, s):
    head(S, s); rows = s['rows']; n = len(rows)
    if A.tall:
        top = A.tag - .75 if s.get('label') else A.T; h = min(2.3, (top - A.B) / n)
        return [lying_fall(S, r, top - i * h, h, f'row {i + 1} ') for i, r in enumerate(rows)]
    base = -2.0; xs = {2: (-2.9, 2.3), 3: (-4.4, -.2, 4.0), 4: (-5.1, -1.8, 1.5, 4.8)}[n]; w = {2: 2.2, 3: 1.9, 4: 1.7}[n]
    S.at(S.start, lambda: Create(ground(-6.4, 6.4, base)), .3, 0, cue=False)
    for i, (r, x) in enumerate(zip(rows, xs)):
        grow, _ = fall_times(S, r); S.fade(grow, T(r['label'], 32, DIM, w=3.1).move_to([x, base - .4, 0]), .3, hot=False, cue=False)
        upright_fall(S, r, x, base, 3.6, w, 38, f'row {i + 1} ', side=1.3)
        if r.get('back'): S.fade(r['back']['t'], T(plus(r['back']['text']), 34, GOLD, w=3.0).move_to([x, base - .95, 0]), .35, shift=UP * .2, name=f'row {i + 1} back')


def bars(S, s):
    head(S, s, s.get('t')); rows = s['rows']; n = len(rows); most = max(r['n'] for r in rows); marked = any(r.get('hl') for r in rows)
    color = lambda r: GOLD if r.get('hl') or not marked else BLUE2
    if A.tall:
        top = A.tag - .75 if s.get('label') else A.T; h = min(2.2, (top - A.B) / n); H = min(1.0, h * .45)
        for i, r in enumerate(rows):
            y0 = top - i * h; y = y0 - .66 - H / 2; v = ValueTracker(0); L = r['n'] / most * A.W; val = T(r['value'], 44, NAVY if color(r) == GOLD else INK); inside = L >= val.width + .35
            S.fade(r['t'], T(r['text'], 38, w=A.W).move_to([A.L, y0 - .32, 0], aligned_edge=LEFT), .3, shift=RIGHT * .2, hot=False, name=f'row {i + 1}')
            S.box(lambda v=v, y=y, r=r: VGroup(fill(Rectangle(width=max(.05, v.get_value()), height=H), color(r)).move_to([A.L, y, 0], aligned_edge=LEFT))); S.tween(r['t'], v, L, .7, RF.ease_out_cubic)
            if not inside: val.set_color(INK)
            S.fade(r['t'] + .3, val.move_to([A.L + L - .17 if inside else A.L + L + .17, y, 0], aligned_edge=RIGHT if inside else LEFT), .3, cue=False)
        return
    base = -2.2; H = 3.9 if s.get('label') else 4.4; step = {2: 5.0, 3: 4.1, 4: 3.15}[n]; w = {2: 2.4, 3: 2.1, 4: 1.7}[n]; S.at(S.start, lambda: Create(ground(-6.3, 6.3, base)), .3, 0, cue=False)
    for i, r in enumerate(rows):
        x = (i - (n - 1) / 2) * step; v = ValueTracker(0); h = r['n'] / most * H
        S.box(lambda v=v, x=x, r=r: VGroup(fill(Rectangle(width=w, height=max(.03, v.get_value())), color(r)).move_to([x, base, 0], aligned_edge=DOWN)) if v.get_value() > 0 else VGroup()); S.tween(r['t'], v, max(h, .03), .7, RF.ease_out_cubic, cue=True, name=f'row {i + 1}')
        S.fade(r['t'], para(r['text'], 32, step - .3, DIM if not r.get('hl') else GOLD, lines=2, least=24).move_to([x, base - .2, 0], aligned_edge=UP), .3, hot=False, cue=False)
        S.fade(r['t'] + .35, T(r['value'], 48, w=step - .3).move_to([x, base + h + .4, 0]), .3, cue=False)


# ---------------------------------------------------------------- curves
def recover(S, s):
    pts = sorted(s['points'], key=lambda p: p['loss']); top = max([p['loss'] for p in pts] + ([s['run']['to']] if s.get('run') else [])); xm = min(100, max(20, top * 1.07)); ym = need(top) * pick(1.17, 1.13)
    o = V(pick(-5.2, -2.35), pick(-2.25, -1.2)); W = pick(11.2, 5.3); H = pick(4.75, 4.6); P = lambda x, y: o + V(x / xm * W, y / ym * H)
    step = next(k for k in (5, 10, 25, 50, 100, 200, 500, 1000) if ym / k <= 5.2); ticks = [k for k in range(step, int(ym) + 1, step)]; f = pick(1, 1.15)
    ax = VGroup(Line(o, o + RIGHT * W, color=DIM, stroke_width=3), Line(o, o + UP * H, color=DIM, stroke_width=3)); grid = VGroup(*[Line(P(0, k), P(xm, k), color=STEEL, stroke_width=1.6) for k in ticks]); tl = VGroup(*[T(f'{k:,}%', 22, DIM, False, w=pick(.95, .68)).next_to(P(0, k), LEFT, buff=.12) for k in ticks])
    ty = T('Gain you need to get back', 30 * f, GOLD, False).move_to(o + V(.15 if not A.tall else -.6, H + .3), aligned_edge=LEFT); tx = T('How far it falls', 30 * f, INK, False).move_to(o + V(0, pick(-.8, -1.08)), aligned_edge=LEFT)
    S.at(S.start, lambda: [Create(ax), Create(grid), FadeIn(tl), FadeIn(ty), FadeIn(tx)], .7, 0, cue=False)
    if not s.get('note'): S.at(S.start, lambda: FadeIn(T('gain = loss ÷ (100% − loss)', pick(20, 24), DIM, False).move_to(o + V(W, pick(-.8, -1.08)), aligned_edge=RIGHT)), .6, 0, cue=False)
    placed = []; low = []; dim = VGroup(); clash = lambda m, l: any(abs(m.get_center()[0] - q.get_center()[0]) < (m.width + q.width) / 2 + .1 and abs(m.get_center()[1] - q.get_center()[1]) < (m.height + q.height) / 2 + .1 for q in l)
    for p in pts:
        k, y = p['loss'], need(p['loss']); name = f'loss {k:g} '; a, b = P(k, 0), P(k, y)
        l = T(f'−{k:g}%', 32 * f, RED).next_to(a, DOWN, buff=.13)
        if clash(l, low): l.shift(DOWN * .36)
        low.append(l); d0 = Dot(a, .07, color=RED); S.at(p['t'], lambda l=l, d0=d0: [FadeIn(l, shift=RIGHT * .3), FadeIn(d0)], .35, hot=l, name=name)
        share = y / ym; g = T(f'+{round(y):,}%', (38 if share < .18 else 48 if share < .6 else 58) * pick(1, .95), GOLD)
        g.move_to(b + V(.08, .16), aligned_edge=DR)
        if g.get_left()[0] < o[0] + .1: g.move_to([o[0] + .1, g.get_center()[1], 0], aligned_edge=LEFT)
        for _ in range(30):
            if not clash(g, placed): break
            g.shift(UP * .1)
        placed.append(g); stem = Line(a, b, color=GOLD, stroke_width=7, stroke_opacity=.55); dot = Dot(b, .12, color=GOLD); dot.save_state(); dot.move_to(a); rt = .35 if share < .3 else .55 if share < .7 else .8
        S.at(p['gainT'], lambda stem=stem, dot=dot, b=b: [Create(stem), dot.animate.move_to(b)], rt, name=f'{name}gain'); S.at(p['gainT'], lambda dot=dot: S.add(dot), 0, .11, cue=False)
        S.fade(p['gainT'] + rt * .6, g, .25, scale=.7, cue=False); dim.add(stem, g)
    if s.get('run'):
        t = ValueTracker(0); r = s['run']; curve = lambda: [P(x, need(x)) for x in np.linspace(0, max(.01, t.get_value()), 90)]
        def draw():
            x = t.get_value()
            if x <= 0: return VGroup()
            q = P(x, need(x)); return VGroup(VMobject(stroke_color=INK, stroke_width=8).set_points_as_corners(curve()), Dot(q, .26, color=INK, fill_opacity=.25), Dot(q, .13, color=INK))
        def read():
            x = t.get_value()
            if x <= 0: return VGroup()
            m = VGroup(VGroup(T('fall', 44, RED), N(f'{round(x)}%', 44, RED)).arrange(RIGHT, buff=.18, aligned_edge=DOWN), VGroup(T('need', 44, GOLD), N(f'+{round(need(round(x))):,}%', 44, GOLD)).arrange(RIGHT, buff=.18, aligned_edge=DOWN)).arrange(DOWN, buff=.18, aligned_edge=LEFT); return VGroup(*m.move_to([o[0] + .5, o[1] + H * .8, 0], aligned_edge=LEFT))
        S.box(draw); S.box(read); S.at(r['t'], lambda: [x.animate.set_opacity(.3 if isinstance(x, Line) else .55) for x in dim if x in S.scene.mobjects or any(x is y for y in S.scene.mobjects)], .4, cue=False)
        S.tween(r['t'], t, r['to'], after(S, r['t'], 4.6), RF.ease_in_out_sine, cue=True, name='run')


SHAPE = {
    'three-dips': [(0, 0), (.086, .11), (.138, .23), (.185, .08), (.285, .32), (.362, .48), (.414, .3), (.517, .55), (.603, .68), (.66, .46), (.767, .71), (.88, .81), (1, 1)],
    'climb': [(0, 0), (.1, .1), (.17, .07), (.3, .27), (.38, .22), (.5, .43), (.6, .5), (.67, .45), (.8, .72), (.88, .78), (1, 1)],
    'crash': [(0, .48), (.1, .6), (.17, .56), (.3, .82), (.38, 1), (.44, .7), (.49, .76), (.58, .2), (.65, .28), (.75, .06), (.86, .12), (1, .08)],
    'slow-back': [(0, .52), (.08, .66), (.15, .92), (.21, .42), (.25, .5), (.32, .05), (.42, .16), (.5, .12), (.6, .34), (.68, .3), (.8, .62), (.88, .7), (1, 1)],
    'bubble': [(0, .04), (.15, .09), (.27, .14), (.37, .26), (.45, .46), (.52, .74), (.58, 1), (.63, .72), (.67, .8), (.75, .28), (.82, .34), (.9, .1), (1, .07)],
    'flat': [(0, .5), (.1, .58), (.2, .48), (.32, .56), (.43, .45), (.55, .55), (.66, .47), (.77, .57), (.88, .49), (1, .54)],
}


def path(S, s):
    pts = SHAPE[s['shape']]; X0, X1 = pick((-5.9, 5.9), (-2.95, 2.95)); Y0, Y1 = pick((-2.1, 2.0), (-1.2, 2.9)); P = lambda q: V(X0 + q[0] * (X1 - X0), Y0 + q[1] * (Y1 - Y0)); xs, ys = zip(*pts); on = lambda a: (a, float(np.interp(a, xs, ys)))
    base = pick(-3.05, -2.1); S.at(S.start, lambda: Create(ground(pick(-6.2, A.L), pick(6.2, A.R), base)), .5, 0, cue=False); p = ValueTracker(0); steep = lambda a, b: s['shape'] != 'flat' and b[1] < a[1]
    def draw():
        x = p.get_value(); g = VGroup(); line = [pts[0]]; red = None
        for a, b in zip(pts, pts[1:]):
            if a[0] >= x: break
            b = b if b[0] <= x else on(x); r = steep(a, b)
            if red is not None and r != red: g.add(VMobject(stroke_color=RED if red else GOLD, stroke_width=8).set_points_as_corners([P(q) for q in line])); line = [a]
            line.append(b); red = r
        if len(line) > 1: g.add(VMobject(stroke_color=RED if red else GOLD, stroke_width=8).set_points_as_corners([P(q) for q in line]))
        q = P(on(x)); return g.add(Dot(q, .24, color=INK, fill_opacity=.22), Dot(q, .11, color=INK))
    S.box(draw); marks = sorted(s.get('marks', []), key=lambda m: m['t']); now, x = S.start, 0
    for m in marks:  # the pen reaches a mark when it is spoken
        if m['at'] > x + 1e-6: arrive = max(now + .25, m['t'] + .1); S.tween(now, p, m['at'], arrive - now, RF.ease_in_out_sine, 0); now, x = arrive, m['at']
    if x < 1: S.tween(now + .05, p, 1, after(S, now, 1.2 + 3.2 * (1 - x)), RF.ease_in_out_sine, 0)
    curve = np.array([P(on(a)) for a in np.linspace(0, 1, 260)]); used = []
    for m in sorted(marks, key=lambda m: m['at']):
        a = m['at']; q = P(on(a)); near = [on(max(0, a - .04))[1], on(min(1, a + .04))[1]]; dip = on(a)[1] < min(near) + 1e-9 and 0 < a; falling = dip or near[1] < near[0]
        l = para(m['text'], pick(42, 40), pick(4.2, 2.7), TONES[m.get('tone') or ('red' if falling and s['shape'] != 'flat' else 'gold')], lines=pick(1, 2), least=30); best = None
        for d in (.2, .45, .75, 1.1, 1.5, 2.0):
            for v in ([DOWN, DR, RIGHT, DL, UL, UP, UR, LEFT] if dip else [UP, UL, UR, DR, DOWN, LEFT, RIGHT, DL]):
                z = l.copy().next_to(q, v, buff=d); x0, x1, y0, y1 = z.get_left()[0], z.get_right()[0], z.get_bottom()[1], z.get_top()[1]
                move = max(0, A.L - x0) - max(0, x1 - A.R); x0 += move; x1 += move; z.shift(RIGHT * move); g = .14
                bad = int(np.sum((curve[:, 0] > x0 - g) & (curve[:, 0] < x1 + g) & (curve[:, 1] > y0 - g) & (curve[:, 1] < y1 + g))) + 200 * sum(x0 < b1 + .2 and x1 > b0 - .2 and y0 < b3 + .1 and y1 > b2 - .1 for b0, b1, b2, b3 in used) + 400 * (y0 < base + .1 or y1 > A.T + pick(0, .35))
                if best is None or bad + d < best[0]: best = (bad + d, z, (x0, x1, y0, y1))
        z = best[1]; used.append(best[2]); dot = Dot(q, .13, color=INK); far = np.linalg.norm(z.get_center() - q) > z.height / 2 + z.width / 2 + .9
        S.at(m['t'], lambda z=z, dot=dot: [FadeIn(z, scale=.7), FadeIn(dot)], .3, 0, z, name=f'mark "{m["text"]}"')
        if far: S.at(m['t'], lambda z=z, q=q: Create(DashedLine(q, z.get_edge_center(DOWN if z.get_center()[1] > q[1] else UP), color=DIM, stroke_width=2.5)), .3, 0, cue=False)


# ---------------------------------------------------------------- lists, papers, people
def list_(S, s):
    head(S, s, s.get('t')); rows = s['rows']; n = len(rows); top = pick(1.95 if s.get('label') else 2.6, A.tag - .8 if s.get('label') else A.T); bottom = pick(-3.0, A.B); h = min(pick(1.15, 1.5), (top - bottom) / n); y0 = (top + bottom + h * n) / 2 if not s.get('label') else top
    for i, r in enumerate(rows):
        y = y0 - (i + .5) * h; hot = r.get('hl'); w = pick(10.6, 5.35); m = para(r['text'], pick(48, 46), w, GOLD if hot else INK, lines=pick(1, 2), least=pick(26, 28), left=True, h=None if not A.tall else h * .92)
        x = pick(-5.2, A.L + .62); m.move_to([x, y, 0], aligned_edge=LEFT); b = fill(Rectangle(width=.2, height=.2), GOLD).rotate(np.pi / 4).move_to([x - .42, y, 0])
        S.at(r['t'], lambda m=m, b=b: [FadeIn(m, shift=RIGHT * .35), FadeIn(b, scale=.3)], .35, hot=m, name=f'row {i + 1}')
        if i < n - 1 and not A.tall: S.at(r['t'] + .3, lambda y=y: Create(Line([-5.7, y - h / 2, 0], [5.7, y - h / 2, 0], color=STEEL, stroke_width=1.5, stroke_opacity=.7)), .5, cue=False)


def quote(S, s):
    text = clean(s['text']).strip('“”"'); q = para(f'“{text}”', pick(56, 52), pick(11.4, A.W), lines=pick(5, 9), least=28, left=not A.tall, h=pick(3.9, 4.6)); by = para(s['by'], pick(30, 34), A.W, GOLD, lines=pick(1, 3), least=24)
    VGroup(q, by).arrange(DOWN, buff=.6).move_to([0, pick(-.1, A.cy), 0]); S.at(s['t'], lambda: Write(q), max(1.2, min(3.2, len(text) / 45)), name='quote'); S.fade(s['t'] + .3, by, .5, cue=False)
    if s.get('hot'):
        bare = lambda x: x.replace(' ', ''); i = len(bare(text[:text.index(clean(s['hot']))])) + 1; n = len(bare(clean(s['hot'])))
        S.at(max(s['hotT'], s['t'] + 1.0), lambda: [m.animate.set_color(RED) for m in q[i:i + n]], .35, hot=VGroup(*q[i:i + n]), cue=False, name='hot')


def paper(S, s):
    news = s['look'] == 'newspaper'; w, h = pick((8.0, 6.0), (5.7, 6.05)); mid = V(0, pick(-.1, .75)); red = '#B8322A'; rows = s.get('rows', []); a = .012 if news else -.012; L, R = -w / 2 + .5, w / 2 - .5; g = VGroup(Rectangle(width=w, height=h, fill_color='#F3E9D2', fill_opacity=1, stroke_width=0)); top = h / 2
    gray = lambda x0, x1, y: Line(V(x0, y), V(x1, y), color='#b3a98f', stroke_width=4)
    if news:
        g.add(T('THE DAILY PAPER', 26, NAVY, w=R - L).move_to([0, top - .38, 0]), Line(V(L, top - .66), V(R, top - .66), color=NAVY, stroke_width=3), Line(V(L, top - .73), V(R, top - .73), color=NAVY, stroke_width=1.5))
        title = para(s['title'], pick(54, 52), R - L, NAVY, lines=2, least=30, h=1.5).move_to([0, top - .95, 0], aligned_edge=UP); y = title.get_bottom()[1] - .3
    else:
        title = para(s['title'], pick(42, 42), R - L, NAVY, lines=2, least=28, left=True).move_to([L, top - .45, 0], aligned_edge=UL); y = title.get_bottom()[1] - .28; g.add(Line(V(L, y), V(L + 1.6, y), color=red, stroke_width=3)); y -= .12
    foot = -h / 2 + .35; g.add(title); n = len(rows); step = min(.95, (y - foot - (.0 if n > 3 else .7)) / n) if n else 0; items = []
    for i, r in enumerate(rows):
        yy = y - (i + .5) * step - .05; val = T(r['value'], 40, red if re.match(r'^[−-]', clean(r['value'])) else NAVY, w=2.2).move_to([R, yy, 0], aligned_edge=RIGHT) if r.get('value') else None
        m = para(r['text'], pick(36, 34), R - L - (val.width + .35 if val else 0), NAVY, lines=2 if step > .85 else 1, least=20, left=True).move_to([L, yy, 0], aligned_edge=LEFT); items.append(VGroup(*[x for x in (m, val) if x is not None]))
    y -= n * step + .15; cols = 3 if news and not A.tall else 2 if news else 1; cw = (R - L - .3 * (cols - 1)) / cols; r = np.random.default_rng(4)
    while y - .12 > foot: [g.add(gray(L + c * (cw + .3), L + c * (cw + .3) + cw * (1 if r.random() < .8 else .6), y - .12)) for c in range(cols)]; y -= .3
    whole = VGroup(g, *items).move_to(mid).rotate(a); S.at(s['t'], lambda: FadeIn(g, shift=UP * 1.2) if not news else FadeIn(g, scale=1.2), .45, name='paper')
    S.at(s['t'], lambda: None, 0, 0, title, cue=False)
    for i, (r, m) in enumerate(zip(rows, items)): S.fade(r['t'], m, .35, shift=RIGHT * .3, name=f'row {i + 1}')


def talk(S, s):
    ppl = s['people']; n = len(ppl); xs = pick({1: (0,), 2: (-3.0, 3.0), 3: (-4.2, 0, 4.2)}, {1: (0,), 2: (-1.55, 1.55), 3: (-2.05, 0, 2.05)})[n]; k = pick(1.25, {1: 1.6, 2: 1.12, 3: .8}[n]); foot = pick(-2.45, A.B + .3); suits = ['#22355F', '#6b2f3a', '#2f5a4a']; ties = [RED, GOLD, BLUE2]; hairs = ['#3B2E28', '#8a5a2b', '#D5D5D5']
    says = sorted(s['say'], key=lambda x: x['t']); up = ValueTracker(0); S.tween(s['t'], up, 1, .4, RF.ease_out_cubic, cue=True, name='people')
    def draw():
        t = S.now - S.start; g = VGroup()
        for i, (p, x) in enumerate(zip(ppl, xs)):
            line = next((q for q in says if q['who'] == i and 0 <= S.now - q['t'] < .4 + len(q['text']) * .055), None); mouth = abs(np.sin((S.now - line['t']) * 9)) if line else 0
            m = man(hair=HAIR.get(p.get('hair'), p.get('hair') or hairs[i]), suit=suits[i], tie=ties[i], hat=bool(p.get('hat')), mood=p['mood'] * 1.3, blink=blinks(t, i * 1.1), talk=mouth).scale(k, about_point=V(0, 0))
            g.add(m.shift(V(x, foot + 1.5 * k - (1 - up.get_value()) * .5 + .025 * np.sin(2 * t + i)))); m.set_opacity(up.get_value()) if up.get_value() < 1 else None
        return g if up.get_value() > 0 else VGroup()
    S.box(draw, live=True); S.at(s['t'], lambda: FadeIn(box(pick({1: 5, 2: 10, 3: 12.4}[n], A.W), .28, 0, foot - .1, '#7a5a3a')), .35, cue=False)
    room = pick({1: 9.0, 2: 5.3, 3: 3.7}[n], A.W - .7); shown = {}; y = foot + (3.0 if any(p.get('hat') for p in ppl) else 2.65) * k + pick(.45, .5)
    for q in says:
        x = xs[q['who']]; txt = para(q['text'], pick(36, 46), room - .6, NAVY, lines=pick({1: 2, 2: 2, 3: 3}[n], 3), least=24); half = txt.width / 2 + .3; cx = min(max(x, A.L + half), A.R - half) if not A.tall else np.clip(x, A.L + half, A.R - half) if half * 2 < A.W else 0
        b = bubble(txt, x - cx if A.tall and abs(x - cx) > .1 else -.35); b.shift(V(cx, 0) - V(txt.get_center()[0], 0)); b.shift(UP * (y - b[1].get_bottom()[1])); key = 0 if A.tall or n == 1 else q['who']; old = shown.get(key); shown[key] = b
        S.at(q['t'], lambda b=b, old=old: ([FadeOut(old, run_time=.15)] if old else []) + [FadeIn(b, shift=UP * .2)], .3, hot=b, name=f'say "{q["text"][:16]}"')


# ---------------------------------------------------------------- years, shares, many, pictures
def live(S, name, x, y, size, t, cue=True, tag_=''):
    """One small drawing at a place, from the time t; it keeps moving if it can."""
    f = DRAW[name]; k = size / 3.4; in_ = ValueTracker(0); S.tween(t, in_, 1, .4, RF.ease_out_back, cue=cue, name=tag_)
    if name in STILL: S.at(t + .4, lambda: None, 0, cue=False)
    def draw():
        a = in_.get_value()
        if a <= .02: return VGroup()
        sway = 1 + (.018 * np.sin(1.7 * (S.now - t)) if name in STILL else 0)
        return VGroup(*f(max(0, S.now - t + .1)).scale(k * a * sway, about_point=V(0, 0)).shift(V(x, y)))
    return S.box(draw, live=True)


def years(S, s):
    a, b = s['fromYear'], s['toYear']; n = b - a + 1; cols = pick(5 if n <= 25 else 6, 5 if n <= 25 else 6) if n > 5 else n; rows = -(-n // cols); big_ = s.get('big')
    c = min(pick(1.02, 1.05), pick(5.5, 4.4 if big_ else 5.6) / rows - .12, pick(6.4 if big_ else 11, A.W) / cols - .12) if n > 5 else min(pick(1.15, 1.08), A.W / cols - .12)
    cells = VGroup(*[VGroup(RoundedRectangle(width=c, height=c, corner_radius=.1, fill_color=DEEP, fill_opacity=1, stroke_color=STEEL, stroke_width=2), T(str(a + i), 27, INK, w=c * .72)) for i in range(n)])
    for i, m in enumerate(cells): m.move_to([(i % cols) * (c + .12), -(i // cols) * (c + .12), 0])
    cells.move_to([pick(-3.0 if big_ else 0, 0), pick(-.15, 3.75 - (rows * (c + .12) - .12) / 2 if big_ else A.cy), 0])
    if not A.tall and not big_: cells.shift(LEFT * 2.2); live(S, 'clock', 3.6, -.15, 3.6, s['t'], False)
    S.at(s['t'], lambda: FadeIn(cells), .25, lead=.2, name='years'); end = max(s['t'] + 1.0, min(s['bigT'] + .4 if big_ else S.end - .8, s['t'] + max(2.5, n * .28), S.end - .5)); paint = ValueTracker(0); S.tween(s['t'] + .15, paint, n, end - s['t'], RF.linear, lead=0); gold = VGroup(*[VGroup(RoundedRectangle(width=c, height=c, corner_radius=.1, fill_color=GOLD, fill_opacity=1, stroke_color=GOLD, stroke_width=2), T(str(a + i), 27, NAVY, w=c * .72)).move_to(m) for i, m in enumerate(cells)])
    def draw():
        x = paint.get_value(); return VGroup(*[gold[i] for i in range(int(x))], *([gold[int(x)].copy().set_opacity(x % 1)] if 0 < x % 1 and int(x) < n else []))
    S.at(s['t'] + .1, lambda: S.box(draw) and None or None, 0, 0, cue=False)
    if big_: S.fade(s['bigT'], T(big_, pick(100, 92), GOLD, w=pick(5.2, 3.9)).move_to([pick(3.5, -.95), pick(1.35, -1.35), 0]), .4, scale=.7, name='big'); live(S, 'clock', pick(3.5, 2.15), pick(-1.3, -1.35), pick(2.7, 1.55), s['t'], False)


def share(S, s):
    parts = s['parts']; colors = [TONES[p['tone']] if p.get('tone') else (GOLD, BLUE2, STEEL)[i] for i, p in enumerate(parts)]; loss = s.get('loss'); text = lambda p: p['text'] if re.search(rf'\b{p["pct"]:g}\s?%', p['text']) else f'{p["text"]} {p["pct"]:g}%'; ink = lambda c: NAVY if c == GOLD else INK; shade = lambda c: {STEEL: DIM, BLUE2: '#9DB2EA'}.get(c, c)
    if A.tall:
        x, w = -1.95, 2.1; y1, y0 = 3.6, -.75 if loss else -1.95; H = y1 - y0; S.at(S.start, lambda: Create(Rectangle(width=w, height=H, stroke_color=DIM, stroke_width=3).move_to([x, (y0 + y1) / 2, 0])), .4, 0, cue=False); y = y1; ms = []
        for i, p in enumerate(parts):
            h = H * p['pct'] / 100; v = ValueTracker(0); S.box(lambda v=v, y=y, i=i: VGroup(fill(Rectangle(width=w, height=max(.001, v.get_value())), colors[i]).move_to([x, y, 0], aligned_edge=UP))); S.tween(p['t'], v, h, .55, RF.ease_out_cubic, cue=True, name=f'part {i + 1}')
            m = VGroup(T(f'{p["pct"]:g}%', 60, shade(colors[i])), para(re.sub(rf'\s*\b{p["pct"]:g}\s?%\s*', ' ', p['text']).strip() or 'of it', 38, 3.5, INK, lines=2, left=True)).arrange(DOWN, buff=.14, aligned_edge=LEFT); ms.append(m.move_to([-.55, y - h / 2, 0], aligned_edge=LEFT)); y -= h
        for _ in range(60):  # texts keep a little room between them
            for a, b in zip(ms, ms[1:]):
                o = b.get_top()[1] + .28 - a.get_bottom()[1]
                if o > 0: a.shift(UP * o / 2); b.shift(DOWN * o / 2)
            if ms[0].get_top()[1] > y1 + .1: ms[0].shift(DOWN * (ms[0].get_top()[1] - y1 - .1))
            if ms[-1].get_bottom()[1] < y0 - .1: ms[-1].shift(UP * (y0 - .1 - ms[-1].get_bottom()[1]))
        for p, m in zip(parts, ms): S.fade(p['t'] + .2, m, .3, shift=RIGHT * .2, cue=False)
        if loss: _eat(S, loss, lambda k: Rectangle(width=w, height=max(.001, H * k)).move_to([x, y1, 0], aligned_edge=UP)); S.at(loss['t'], lambda: None, 0, cue=False); g = VGroup(T(f'−{loss["pct"]:g}%', 66, RED), para(loss['text'], 40, 3.75, INK, lines=2, least=26, left=True)).arrange(RIGHT, buff=.3); g.scale(min(1, A.W / g.width)).move_to([A.L, -1.55, 0], aligned_edge=LEFT); S.fade(loss['t'], g, .35, shift=UP * .3, name='loss')
        return
    W, H, yy = 11.4, 1.9, .45; x = -W / 2; S.at(S.start, lambda: Create(Rectangle(width=W, height=H, stroke_color=DIM, stroke_width=3).move_to([0, yy, 0])), .4, 0, cue=False); out = []
    for i, p in enumerate(parts):
        w = W * p['pct'] / 100; v = ValueTracker(0); S.box(lambda v=v, x=x, i=i: VGroup(fill(Rectangle(width=max(.001, v.get_value()), height=H), colors[i]).move_to([x, yy, 0], aligned_edge=LEFT))); S.tween(p['t'], v, w, .55, RF.ease_out_cubic, cue=True, name=f'part {i + 1}')
        m = para(text(p), 46, max(.5, w - .5), ink(colors[i]), lines=2, least=30, h=H - .3)
        if m.width <= w - .4 and wide(max(m.rows, key=len), 30) <= w - .35: m.move_to([x + w / 2, yy, 0])
        else: m = T(text(p), 38, shade(colors[i])); m.move_to([np.clip(x + w / 2, -W / 2 + m.width / 2, W / 2 - m.width / 2), yy + H / 2 + .42, 0]); out.append(m)
        S.fade(p['t'] + .2, m, .3, cue=False); x += w
    for a, b in zip(out, out[1:]):
        if a.get_right()[0] + .3 > b.get_left()[0]: b.shift(UP * .62)
    if loss:
        _eat(S, loss, lambda k: Rectangle(width=max(.001, W * k), height=H).move_to([-W / 2, yy, 0], aligned_edge=LEFT)); g = VGroup(T(f'−{loss["pct"]:g}%', 78, RED), T(loss['text'], 48, INK)).arrange(RIGHT, buff=.5); g.scale(min(1, W / g.width)).move_to([-W / 2, -1.7, 0], aligned_edge=LEFT); S.fade(loss['t'], g, .35, shift=DOWN * .3, name='loss')


def _eat(S, loss, rect):
    """The loss eats the bar from its first part on: red, with the dark ground showing through."""
    k = ValueTracker(0); S.box(lambda: VGroup(rect(k.get_value()).set_fill('#3a1420', .93).set_stroke(RED, 5)) if k.get_value() > 0 else VGroup()); S.tween(loss['t'], k, loss['pct'] / 100, .7, RF.ease_in_out_cubic)


def many(S, s):
    n = s['count']; base = pick(-2.6, -1.95); H = pick(3.7, 4.2); pitch = min(pick(1.35, 1.1), pick(11.6, A.W) / n); w = pitch * .74; one, all_ = s.get('one'), s.get('all'); hit = round(n * .62); r = np.random.default_rng(7); left = r.permutation(np.linspace(.42, .68, n)); left[hit] = .28; up = [ValueTracker(0) for _ in range(n)]
    x = lambda i: (i - (n - 1) / 2) * pitch; S.at(S.start, lambda: Create(ground(x(0) - w, x(n - 1) + w, base)), .3, 0, cue=False)
    S.box(lambda: VGroup(*[fill(Rectangle(width=w, height=max(.01, v.get_value() * H)), PALE if one and i == hit and S.now > one['t'] else GOLD).move_to([x(i), base, 0], aligned_edge=DOWN) for i, v in enumerate(up)]))
    for i, v in enumerate(up): S.tween(s['t'] + i * .05, v, 1, .5, RF.ease_out_cubic, cue=i == 0, name='bars')
    y = base + H + pick(.75, .6); old = None
    if one: ghost(S, one['t'], w, H, x(hit), base, DOWN); S.tween(one['t'], up[hit], .5, .7, RF.ease_in_quad); old = para(one['text'], pick(50, 48), A.W, PALE, lines=pick(1, 2)).move_to([0, y, 0], aligned_edge=DOWN).shift(DOWN * .2); S.fade(one['t'], old, .35, name='one')
    if all_:
        [S.tween(all_['t'], v, k, 1.0, RF.ease_in_quad) for v, k in zip(up, left)]; m = para(all_['text'], pick(50, 48), A.W, RED, lines=pick(1, 2)).move_to([0, y, 0], aligned_edge=DOWN).shift(DOWN * .2)
        S.at(all_['t'], lambda: ([FadeOut(old)] if old and old in S.scene.mobjects else []) + [FadeIn(m)], .35, hot=m, name='all')


def picture(S, s):
    items = s['items']; n = len(items)
    for i, it in enumerate(items):
        lab = it.get('label')
        if A.tall and n > 1:  # one under the other, the words beside the drawing
            h = 6.0 / n; y = 3.8 - (i + .5) * h; size = min(h * .92, 2.7); x = -1.6 if lab else (0, -.6, .6)[i] if n == 3 else 0
            if lab: S.fade(it['t'] + .15, para(lab, 46, 3.05, lines=3, least=28, left=True).move_to([.05, y, 0], aligned_edge=LEFT), .3, shift=RIGHT * .3, cue=False)
        elif A.tall:
            x, y, size = 0, 1.45, 4.5
            if lab: S.fade(it['t'] + .15, para(lab, 54, A.W, lines=2).move_to([0, -1.6, 0]), .3, cue=False)
        else:
            step = {1: 0, 2: 5.6, 3: 4.2}[n]; x = (i - (n - 1) / 2) * step; size = {1: 4.6, 2: 3.9, 3: 3.2}[n]; y = .35 if lab else 0
            if lab: S.fade(it['t'] + .15, T(lab, {1: 52, 2: 46, 3: 38}[n], w=step - .3 if step else 11).move_to([x, y - size / 2 - .55, 0]), .3, shift=UP * .2, cue=False)
        live(S, it['draw'], x, y, size, it['t'], tag_=it['draw'])


KIND = dict(words=words, big=big, fall=fall, falls=falls, bars=bars, recover=recover, path=path, list=list_, quote=quote, paper=paper, talk=talk, years=years, share=share, many=many, picture=picture)
FIRST = {'recover': .55, 'path': 99, 'fall': .2, 'falls': .2, 'bars': .2, 'share': .3, 'many': .2}  # seconds the empty chart may come before its first word
