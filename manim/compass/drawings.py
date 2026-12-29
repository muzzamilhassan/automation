"""The small drawings. Each one is about 3 wide and 3 high around the middle; moving ones take the time in seconds."""
import numpy as np
from manim import PI, UP, ArcBetweenPoints, Circle, Dot, Ellipse, Line, Polygon, Rectangle, RoundedRectangle, VGroup, VMobject

from stage import BLUE2, DEEP, DIM, GOLD, GREEN2, INK, NAVY, PALE, RED, STEEL, V

YELLOW = '#F2C75C'


def fill(m, color, o=1): return m.set_fill(color, o).set_stroke(width=0)
def box(w, h, x, y, color, o=1): return fill(Rectangle(width=w, height=h), color, o).move_to([x, y, 0])
def ground(x0, x1, y): return Line([x0, y, 0], [x1, y, 0], color=DIM, stroke_width=3)


def house(t=0):
    return VGroup(Rectangle(width=2, height=1.4, fill_color=DEEP, fill_opacity=1, stroke_color=GOLD, stroke_width=3).move_to([0, -.2, 0]),
                  fill(Polygon(V(-1.3, .5), V(1.3, .5), V(0, 1.45)), GOLD), box(.45, .8, -.4, -.5, GOLD, .9), box(.45, .45, .45, -.1, YELLOW)).scale(1.25)


def bank(t=0):
    return VGroup(fill(Polygon(V(-1.4, .7), V(1.4, .7), V(0, 1.45)), BLUE2), *[box(.26, 1.35, x, -.08, INK, .92) for x in (-1, -.33, .33, 1)], box(2.8, .2, 0, -.85, BLUE2)).scale(1.15)


def mill(t=0):
    edge = dict(fill_color=DEEP, fill_opacity=1, stroke_color=GOLD, stroke_width=3)
    b = Polygon(*[V(*q) for q in [(-3, -1.5), (-3, .5), (-1.9, 1.2), (-1.9, .5), (-.8, 1.2), (-.8, .5), (.3, 1.2), (.3, .5), (1.4, 1.2), (1.4, -1.5)]], **edge)
    c = Polygon(V(2, -1.5), V(2.12, 2.1), V(2.62, 2.1), V(2.75, -1.5), **edge)
    w = VGroup(*[box(.42, .42, -2.55 + i * .7, -.95 + j * .65, YELLOW, .95 if (i * 5 + j * 3) % 7 else .25) for i in range(6) for j in range(2)])
    smoke = VGroup(*[fill(Circle(.12 + .3 * a), DIM, .4 * (1 - a)).move_to([2.37 + .5 * a + .08 * np.sin(9 * a + i), 2.25 + .6 * a, 0]) for i in range(5) for a in [(t * .35 + i / 5) % 1]])
    return VGroup(smoke, c, b, w, ground(-3.4, 3.4, -1.5)).scale(.62, about_point=V(0, 0))


def man(hair='#3B2E28', suit='#22355F', mood=0, skin='#D9B48F', hat=False, tie=RED, blink=0, talk=0):
    body = VMobject(fill_color=suit, fill_opacity=1, stroke_width=0).set_points_smoothly([V(-1.25, -1.5), V(-1.05, -.55), V(-.35, -.28), V(.35, -.28), V(1.05, -.55), V(1.25, -1.5)]); body.add_line_to(V(-1.25, -1.5))
    shirt = fill(Polygon(V(-.24, -.3), V(0, -.85), V(.24, -.3)), INK); knot = fill(Polygon(V(-.07, -.42), V(.07, -.42), V(.1, -1.3), V(0, -1.45), V(-.1, -1.3)), tie)
    g = VGroup(body, shirt, knot, fill(Circle(.62), skin).move_to([0, .32, 0]), _cap(hair), *_face(mood, blink, talk))
    if hat: g.add(*_hat())
    return g


def _cap(hair): return ArcBetweenPoints(V(.64, .42), V(-.64, .42), angle=PI * 1.02, fill_color=hair, fill_opacity=1, stroke_width=0)


def _hat(): return box(1.75, .13, 0, .68, '#4a3a2f'), fill(RoundedRectangle(width=1.08, height=.52, corner_radius=.13), '#4a3a2f').move_to([0, .95, 0])


def _face(mood, blink, talk, lips='#5a2b22'):
    eyes = VGroup(*[fill(Ellipse(width=.11, height=max(.02, .11 * (1 - blink))), NAVY).move_to([x, .27, 0]) for x in (-.22, .22)])
    if talk > .05: mouth = fill(Ellipse(width=.26, height=.05 + .13 * talk), lips).move_to([0, -.05, 0])
    else: mouth = ArcBetweenPoints(V(-.2, -.02), V(.2, -.02), angle=.9 * mood if abs(mood) > .02 else .02, color=lips, stroke_width=5)
    return eyes, mouth


def woman(hair='#3B2E28', suit='#6b2f3a', mood=0, skin='#D9B48F', hat=False, tie=GOLD, blink=0, talk=0):
    """As man(): hair to the shoulders (grey hair in a bun), a round neckline and a necklace in the colour `tie`."""
    body = VMobject(fill_color=suit, fill_opacity=1, stroke_width=0).set_points_smoothly([V(-1.12, -1.5), V(-.95, -.62), V(-.34, -.32), V(.34, -.32), V(.95, -.62), V(1.12, -1.5)]); body.add_line_to(V(-1.12, -1.5))
    shade = '#C2966F'; neck = VGroup(box(.32, .3, 0, -.32, shade), fill(ArcBetweenPoints(V(-.4, -.35), V(.4, -.35), angle=PI * .8), shade)); beads = VGroup(*[fill(Circle(.035), tie).move_to([.29 * np.sin(a), -.32 - .24 * np.cos(a), 0]) for a in np.linspace(-1.25, 1.25, 9)])
    if hair.upper() == '#D5D5D5': back = VGroup(fill(Circle(.3), hair).move_to([0, 1.12, 0])) if not hat else VGroup()
    else: back = VGroup(fill(RoundedRectangle(width=1.48, height=1.58, corner_radius=.6), hair).move_to([0, .17, 0]))
    fringe = fill(Polygon(V(-.62, .44), V(.62, .44), V(.6, .16), V(.42, .4), V(-.42, .4), V(-.6, .16)), hair)  # frames the face
    g = VGroup(back, body, neck, beads, fill(Circle(.62), skin).move_to([0, .32, 0]), _cap(hair), fringe, *_face(mood, blink, talk, '#a63d3a'))
    if hat: g.add(*_hat())
    return g


def blinks(t, shift=0): return max(0, 1 - abs((t + shift) % 3.1 - .1) / .1)


def person(t=0): return man(mood=.6, blink=blinks(t)).scale(1.2, about_point=V(0, 0)).shift(UP * (.1 + .03 * np.sin(2 * t)))


def lady(t=0): return woman(mood=.6, blink=blinks(t)).scale(1.2, about_point=V(0, 0)).shift(UP * (.1 + .03 * np.sin(2 * t)))


def calendar(t=0):
    n = int(t * 1.6) % 21; g = VGroup(fill(RoundedRectangle(width=2.7, height=2.8, corner_radius=.16), INK), fill(RoundedRectangle(width=2.7, height=.75, corner_radius=.16), RED).move_to([0, 1.02, 0]), box(2.7, .3, 0, .8, RED))
    g.add(*[box(.12, .4, x, 1.42, DIM) for x in (-.7, .7)])
    return g.add(*[box(.24, .3, -1.02 + i * .34, .32 - j * .55, GOLD if j * 7 + i == n else '#b9b6ad' if j * 7 + i > n else '#8a8f9f') for j in range(3) for i in range(7)])


def light(t=0):
    on = 0 if t % 6 < 1.6 else 2  # green, then red; never yellow
    g = VGroup(RoundedRectangle(width=1.35, height=3.4, corner_radius=.24, fill_color='#141d3a', fill_opacity=1, stroke_color=DIM, stroke_width=4))
    for i, (y, c) in enumerate(((-1.05, GREEN2), (0, YELLOW), (1.05, RED))):
        if i == on: g.add(fill(Circle(.62), c, .18).move_to([0, y, 0]))
        g.add(fill(Circle(.44), c, 1 if i == on else .13).move_to([0, y, 0]))
    return g


def coins(t=0):
    g = VGroup()
    for x, n in ((-1.05, 3), (0, 6), (1.05, 4)):
        for k in range(n):
            late = max(0, 1 - (t * 5 - k * .8))
            if late > 1.6: continue
            y = -1.35 + .3 * k + 1.6 * late ** 2
            g.add(fill(Ellipse(width=.96, height=.36), '#B8923A').move_to([x, y - .09, 0]), Ellipse(width=.96, height=.36, fill_color=GOLD, fill_opacity=1, stroke_color='#B8923A', stroke_width=2).move_to([x, y, 0]))
    c = (t - 1.6) % 2.4  # one more coin keeps falling on the tall pile
    if t > 1.6 and c < 1.6: y = .45 + 1.5 * max(0, 1 - c / .55) ** 2; g.add(fill(Ellipse(width=.96, height=.36), '#B8923A', min(1, (1.6 - c) * 3)).move_to([0, y - .09, 0]), fill(Ellipse(width=.96, height=.36), GOLD, min(1, (1.6 - c) * 3)).move_to([0, y, 0]))
    return g


_r = np.random.default_rng(3); _RX, _RP = np.linspace(-1.35, 1.35, 26), _r.permutation(26) / 26


def rain(t=0):
    cloud = VGroup(*[fill(Circle(r), STEEL).move_to([x, y, 0]) for x, y, r in ((-.95, .8, .5), (-.3, 1.05, .68), (.5, .98, .6), (1.05, .78, .45))], box(2.1, .55, .03, .58, STEEL))
    fall = VGroup(*[Line(V(x, y), V(x - .05, y - .24), color=BLUE2, stroke_width=4, stroke_opacity=min(1, (y + 1.6) * 2)) for x, p in zip(_RX, _RP) for y in [.4 - ((p + t * .9) % 1) * 1.95]])
    return VGroup(fall, cloud)


def umbrella(t=0):
    top = lambda x: -.05 + np.sqrt(max(0, 1 - (x / 1.4) ** 2)) if abs(x) < 1.42 else -1.6
    wet = VGroup(*[Line(V(x, y), V(x - .05, y - .22), color=BLUE2, stroke_width=4, stroke_opacity=.85) for x, p in zip(_RX * 1.35, _RP) for y in [1.75 - ((p + t * .9) % 1) * 3.3] if y - .22 > top(x) + .08])
    dome = VMobject(fill_color=GOLD, fill_opacity=1, stroke_width=0); pts = [V(1.4 * np.cos(a), -.05 + np.sin(a)) for a in np.linspace(0, PI, 24)]
    dome.set_points_as_corners(pts + [V(-1.4 + 2.8 * k / 24, -.05 + .14 * abs(np.sin(k / 24 * 4 * PI))) for k in range(25)])
    ribs = VGroup(*[ArcBetweenPoints(V(0, .95), V(x, .1), angle=-.5 * np.sign(x), color='#B8923A', stroke_width=3) for x in (-.7, .7)])
    return VGroup(wet, Line(V(0, .95), V(0, -1.3), color=INK, stroke_width=7), ArcBetweenPoints(V(0, -1.3), V(-.42, -1.3), angle=-PI, color=INK, stroke_width=7), dome, ribs)


def road(t=0):
    side = VGroup(fill(Polygon(V(-1.7, -1.5), V(1.7, -1.5), V(.22, 1.0), V(-.22, 1.0)), '#26345e'), Line(V(-1.7, -1.5), V(-.22, 1.0), color=DIM, stroke_width=4), Line(V(1.7, -1.5), V(.22, 1.0), color=DIM, stroke_width=4))
    y = lambda d: -1.5 + 2.5 * 1.25 * d / (1 + d); w = lambda d: .11 * (1 - (y(d) + 1.5) / 2.9)
    dash = VGroup()
    for i in range(8):
        a = (i - (t * .9) % 1) * .55; b = a + .28; a = max(0, a); b = min(b, 3.9)
        if b > a + .01: dash.add(fill(Polygon(V(-w(a), y(a)), V(w(a), y(a)), V(w(b), y(b)), V(-w(b), y(b))), GOLD))
    return VGroup(fill(Circle(.5), GOLD, .2).move_to([0, 1.25, 0]), fill(Circle(.34), GOLD).move_to([0, 1.25, 0]), side, dash, ground(-1.9, -.22, 1.0), ground(.22, 1.9, 1.0))


def scale(t=0):
    a = .16 * np.sin(1.3 * t); g = VGroup(box(.13, 2.6, 0, -.1, GOLD), box(1.5, .16, 0, -1.4, GOLD), fill(Circle(.15), PALE).move_to([0, 1.2, 0]))
    L, R = V(-1.35 * np.cos(a), 1.2 - 1.35 * np.sin(a)), V(1.35 * np.cos(a), 1.2 + 1.35 * np.sin(a)); g.add(Line(L, R, color=GOLD, stroke_width=9))
    for p, c in ((L, GOLD), (R, BLUE2)):
        g.add(Line(p, p + V(-.5, -1.1), color=DIM, stroke_width=3), Line(p, p + V(.5, -1.1), color=DIM, stroke_width=3), fill(Circle(.24), c).move_to(p + V(0, -.86)), fill(ArcBetweenPoints(p + V(-.62, -1.1), p + V(.62, -1.1), angle=PI * .8), INK))
    return g


def clock(t=0):
    g = VGroup(Circle(1.5, fill_color=INK, fill_opacity=1, stroke_color=GOLD, stroke_width=12)); hand = lambda a, r, w, c: Line(V(0, 0), V(r * np.sin(a), r * np.cos(a)), color=c, stroke_width=w)
    g.add(*[Line(V(1.18 * np.sin(k * PI / 6), 1.18 * np.cos(k * PI / 6)), V(1.34 * np.sin(k * PI / 6), 1.34 * np.cos(k * PI / 6)), color=NAVY, stroke_width=6 if k % 3 == 0 else 3) for k in range(12)])
    return g.add(hand(t * 1.6 / 12 - 1, .75, 10, NAVY), hand(t * 1.6, 1.1, 6, RED), Dot(V(0, 0), .09, color=NAVY))


DRAW = {'house': house, 'bank': bank, 'mill': mill, 'man': person, 'woman': lady, 'calendar': calendar, 'light': light, 'coins': coins, 'rain': rain, 'road': road, 'umbrella': umbrella, 'scale': scale, 'clock': clock}
STILL = {'house', 'bank'}


def bubble(t, tail=-.4):
    """A speech bubble around the text t; its tail points down at the x `tail` (from its middle)."""
    r = fill(RoundedRectangle(width=t.width + .6, height=t.height + .5, corner_radius=.18), INK).move_to(t); b = r.get_bottom()
    s = np.sign(tail) or 1; x = s * min(abs(tail), r.width / 2 - .45)
    return VGroup(fill(Polygon(b + V(x - .18, .06), b + V(x + .18, .06), b + V(x + s * .22, -.4)), INK), r, t)
