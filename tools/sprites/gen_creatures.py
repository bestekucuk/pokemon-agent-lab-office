"""Four original helper creatures for subagents: spark fox, ember hedgehog, aqua axolotl, sprout bunny."""
import sys
from pix import Canvas, hexc, write_aseprite

OUT = sys.argv[1]
OL = hexc('#2b1c2a')

DESIGNS = {
    'sparkfox': dict(pal={'A': '#7fc4f0', 'a': '#4f94c8', 'w': '#f4f8fb', 'y': '#f2d14a', 'Y': '#c9a02a', 'E': '#2b1c2a', 'e': '#ffffff', 'n': '#2b1c2a', 'p': '#f6a6b8'}, rows=[
        "..y..........y..",
        ".yYa........aYy.",
        ".YAAa......aAAY.",
        ".aAAAa....aAAAa.",
        "..aAAAAAAAAAAa..",
        "..AAAAAAAAAAAA..",
        ".AAAwwwwwwwwAAA.",
        ".AAwEewwwwEewAA.",
        ".AAwEEwwwwEEwAA.",
        ".AAwwwwnnwwwwAA.",
        "..AwpwwwwwwpwA..",
        "..aAwwwwwwwwAa..",
        "...aAwwwwwwAa...",
        "...aAAwwwwAAa...",
        "....AA.aa.AA....",
        "....aa....aa....",
    ], tail=[(14, 9, 'y'), (15, 8, 'y'), (15, 7, 'Y'), (16, 6, 'y'), (16, 5, 'y'), (17, 4, 'Y')]),
    'emberhog': dict(pal={'A': '#4a3e44', 'a': '#2f262c', 'f': '#f4dcc0', 'F': '#d8b898', 'o': '#f07a30', 'O': '#ffc04a', 'E': '#2b1c2a', 'e': '#ffffff', 'n': '#2b1c2a', 'p': '#f39a8a'}, rows=[
        "....O..O..O.....",
        "...oO.oO.oO.O...",
        "..oAoAoAoAoAo...",
        ".oAAAAAAAAAAAo..",
        ".AAAAAAAAAAAAAo.",
        "oAAAffffffffAAA.",
        "AAAffffffffffAAo",
        "AAfEeffffffEefAA",
        "AAfEEffffffEEfAA",
        "AAffffffnnfffffA",
        ".AfpffffffffpfA.",
        ".aAffffffffffAa.",
        "..aAAFFFFFFAAa..",
        "...aAAAAAAAAa...",
        "....FF....FF....",
        "....FF....FF....",
    ], tail=[]),
    'axolotl': dict(pal={'A': '#6cc8d8', 'a': '#3f98aa', 'w': '#d8f4f6', 'g': '#f08ab0', 'G': '#c45a86', 'E': '#2b1c2a', 'e': '#ffffff', 'n': '#2b1c2a', 'p': '#f6a6b8'}, rows=[
        "................",
        "g.G..........G.g",
        "Gg.g........g.gG",
        ".gGgaAAAAAAagGg.",
        "gG.aAAAAAAAAa.Gg",
        ".gaAAAAAAAAAAag.",
        "..AAAAAAAAAAAA..",
        "..AAEeAAAAEeAA..",
        "..AAEEAAAAEEAA..",
        "..AAAAAnnAAAAA..",
        "..AAApAAAApAAA..",
        "...aAwwwwwwAa...",
        "...aAwwwwwwAa...",
        "....aAwwwwAa....",
        "....AA.aa.AA....",
        "....aa....aa....",
    ], tail=[(14, 11, 'a'), (15, 11, 'A'), (16, 10, 'A'), (17, 10, 'a')]),
    'sproutbun': dict(pal={'A': '#9ad49a', 'a': '#5e9e60', 'w': '#f2f6e8', 'l': '#4f9a4c', 'L': '#7cc46a', 'f': '#f2a0c0', 'F': '#ffe08a', 'E': '#2b1c2a', 'e': '#ffffff', 'n': '#2b1c2a', 'p': '#f6a6b8'}, rows=[
        "....L.f..L......",
        "...lL.fFlL......",
        "...lL..f.lL.....",
        "...lL.....lL....",
        "..aAAAAAAAAAa...",
        ".aAAAAAAAAAAAa..",
        ".AAAAAAAAAAAAA..",
        ".AAEeAAAAAEeAA..",
        ".AAEEAAAAAEEAA..",
        ".AAAAAAnAAAAAA..",
        ".AApAAAAAAApAA..",
        "..aAwwwwwwwAa...",
        "..aAwwwwwwwAa...",
        "...aAAwwwAAa....",
        "...wwa...aww....",
        "................",
    ], tail=[(14, 12, 'w'), (14, 13, 'w')]),
}


def draw(spec, lean=0, dy=0, squash=0, blink=False, effect=None):
    c = Canvas(32, 32)
    pal = {k: hexc(v) for k, v in spec['pal'].items()}
    rows = spec['rows']
    if blink:
        rows = [r.replace('e', 'E') if i in (7,) else (r.replace('E', pal_fill(r)) if i == 8 else r) for i, r in enumerate(rows)]
        rows = [r.replace('E', 'n') if i == 7 else r for i, r in enumerate(rows)]
    ox, oy = 8, 30 - 16 + dy
    for j, row in enumerate(rows):
        yy = oy + j
        if squash and j < 11:
            yy += 1
        sh = round(lean * (15 - j) / 15)
        for i, ch in enumerate(row):
            if ch != '.':
                c.set(ox + i + sh, yy, pal[ch])
    for (x, y, k) in spec['tail']:
        c.set(ox + x, oy + y, pal[k])
    c.outline(OL)
    return c


def pal_fill(row):
    for ch in row:
        if ch not in '.E e':
            return ch
    return '.'


for name, spec in DESIGNS.items():
    frames, tags, dur = [], [], []
    for t in range(4):
        frames.append(draw(spec, dy=[0, 0, 1, 1][t], blink=(t == 3))); dur.append([500, 220, 500, 140][t])
    tags.append((name + '-idle', 0, 3))
    for t in range(4):
        frames.append(draw(spec, dy=[0, -3, -4, 0][t], squash=(t == 0))); dur.append(110)
    tags.append((name + '-hop', 4, 7))
    for t in range(4):
        frames.append(draw(spec, lean=1, dy=[0, -3, -4, 0][t], squash=(t == 0))); dur.append(110)
    tags.append((name + '-hop-side', 8, 11))
    for t in range(2):
        frames.append(draw(spec, dy=[-2, -5][t])); dur.append(150)
    tags.append((name + '-cheer', 12, 13))
    write_aseprite(OUT + '/%s.png' % name, OUT + '/%s.json' % name, frames, tags, 32, 32, 4, name + '.png', dur)
print('ok')
