"""Original lab cast built on the researcher rig: palette swaps plus overlays (hair, coat, cap, glasses, backpack)."""
import sys
import gen_char as G
from pix import hexc

OUT = sys.argv[1]
BASE = dict(G.P)


def pal(**kw):
    p = dict(BASE)
    p.update({k: hexc(v) for k, v in kw.items()})
    return p


def glasses(c, d, pose, t, g):
    if d == 'up':
        return
    col = hexc('#3a3a48')
    hx, hy = g['cx'] - 10, g['head_y']
    if d == 'down':
        for ex in (4, 12):
            x0 = hx + ex - 1 + (0 if ex == 4 else 1)
            for x in range(x0, x0 + 4):
                c.set(x, hy + 10, col); c.set(x, hy + 14, col)
            c.set(x0, hy + 11, col); c.set(x0, hy + 12, col); c.set(x0, hy + 13, col)
            c.set(x0 + 3, hy + 11, col); c.set(x0 + 3, hy + 12, col); c.set(x0 + 3, hy + 13, col)
        c.set(hx + 9, hy + 11, col); c.set(hx + 10, hy + 11, col)
    else:  # side view, facing right before mirroring
        sx = g['cx'] - 8
        for x in range(sx + 12, sx + 17):
            c.set(x, hy + 10, col); c.set(x, hy + 14, col)
        for y in range(hy + 10, hy + 15):
            c.set(sx + 12, y, col); c.set(sx + 16, y, col)
        for x in range(sx + 8, sx + 12):
            c.set(x, hy + 11, col)


def coat_tails(c, d, pose, t, g):
    P = G.P
    y0 = g['top_legs'] + g['bob']
    if d in ('down', 'up'):
        for y in range(5):
            for x in range(-8, 8):
                if d == 'down' and -1 <= x <= 0:
                    continue
                col = P['T'] if -7 < x < 7 else P['t']
                if y == 4:
                    col = P['t']
                c.set(g['cx'] + x, y0 + y, col)
    else:
        for y in range(5):
            for x in range(-6, 5):
                c.set(g['cx'] + x, y0 + y, P['T'] if x < 3 else P['t'])


def cap(c, d, pose, t, g, color='#2f8a4a', brim='#f2efe6'):
    col, dk, br = hexc(color), hexc('#1e5c30'), hexc(brim)
    hx, hy = g['cx'] - 10, g['head_y']
    if d in ('down', 'up'):
        for y in range(0, 7):
            for x in range(1, 19):
                if (y == 0 and not 5 <= x <= 14) or (y == 1 and not 3 <= x <= 16) or (y == 2 and not 2 <= x <= 17):
                    continue
                c.set(hx + x, hy + y - 1, col if y < 5 else dk)
        c.rect(hx + 8, hy, 4, 3, br)  # badge
        if d == 'down':
            c.rect(hx + 1, hy + 6, 18, 2, br)
        else:
            c.rect(hx + 7, hy + 6, 6, 2, dk)
    else:
        sx = g['cx'] - 8
        for y in range(0, 7):
            for x in range(1, 17):
                if (y == 0 and not 5 <= x <= 12) or (y == 1 and not 3 <= x <= 14):
                    continue
                c.set(sx + x, hy + y - 1, col if y < 5 else dk)
        c.rect(sx + 12, hy + 5, 8, 2, br)


def backpack(c, d, pose, t, g):
    B, Bd, Bl = hexc('#c25a2e'), hexc('#8a3a1c'), hexc('#e07a44')
    ty = g['torso_y']
    if d == 'up':
        c.rect(g['cx'] - 6, ty + 1, 12, 10, B); c.hline(g['cx'] - 6, ty + 1, 12, Bl); c.rect(g['cx'] - 6, ty + 9, 12, 2, Bd)
        c.rect(g['cx'] - 4, ty + 3, 8, 4, Bd); c.rect(g['cx'] - 1, ty + 5, 2, 2, hexc('#f3d48a'))
    elif d == 'down':
        for x in (g['cx'] - 6, g['cx'] + 5):
            c.vline(x, ty + 1, 7, Bd)
    else:
        c.rect(g['cx'] - 9, ty + 1, 4, 10, B); c.vline(g['cx'] - 9, ty + 1, 10, Bd); c.vline(g['cx'] - 4, ty + 1, 7, Bd)


def spiky(c, d, pose, t, g):
    H, K, J = G.P['H'], G.P['K'], G.P['J']
    hx, hy = g['cx'] - 10, g['head_y']
    spikes = [(3, 3), (7, 4), (11, 4), (15, 3)] if d != 'right' else [(3, 3), (7, 4), (11, 3), (1, 6)]
    base = hx if d != 'right' else g['cx'] - 8
    for sx, sh in spikes:
        for k in range(sh):
            w = max(1, (sh - k))
            for x in range(-w // 2, w - w // 2):
                c.set(base + sx + 1 + x, hy - k + 1, K if k == sh - 1 else H)


def headband(c, d, pose, t, g):
    col = hexc('#d0383a')
    if d in ('down', 'up'):
        c.hline(g['cx'] - 9, g['head_y'] + 5, 18, col)
        c.hline(g['cx'] - 8, g['head_y'] + 6, 16, hexc('#9a2228'))
    else:
        c.hline(g['cx'] - 7, g['head_y'] + 5, 14, col)


def combine(*fs):
    def h(c, d, pose, t, g):
        for f in fs:
            f(c, d, pose, t, g)
    return h


CAST = {
    'professor': dict(P=pal(H='#b9b5ae', K='#e2ded8', J='#7d7872', T='#eeeae2', t='#bdb6aa', u='#ffffff', W='#c23b30', w='#8f2a22',
                            P='#6b4a32', p='#4a3222', q='#8a6646', L='#4a3222', Y='#c9a24a'), hook=coat_tails, behind=True),
    'trainer': dict(P=pal(H='#2b2430', K='#4a3f52', J='#16121a', T='#eeeae2', t='#bdb6aa', u='#ffffff', W='#2f5aa8', w='#1f3c78', P='#3a3a48', p='#26262f', q='#55556a'),
                    hook=combine(coat_tails, backpack, cap)),
    'rival': dict(P=pal(H='#8a4a2a', K='#b86a3a', J='#5a2c18', T='#eeeae2', t='#bdb6aa', u='#ffffff', W='#6a4aa0', w='#4a3278',
                        P='#2e2e3a', p='#1e1e28', q='#4a4a5a'), hook=combine(coat_tails, spiky)),
    'reviewer': dict(P=pal(H='#2b2430', K='#4a3f52', J='#16121a', T='#eeeae2', t='#bdb6aa', u='#ffffff', W='#3f6f9a', w='#2a4a6a',
                           P='#3a3a48', p='#26262f', q='#55556a'), hook=combine(coat_tails, glasses)),
    'documenter': dict(P=pal(H='#1e1a22', K='#3a3440', J='#0e0c10', T='#eeeae2', t='#bdb6aa', u='#ffffff', W='#d0383a', w='#9a2228',
                             P='#4a3a5a', p='#30263c', q='#6a5a7a'), hook=combine(coat_tails, headband, glasses)),
}

for name, spec in CAST.items():
    G.P = spec['P']
    G.HOOK = spec.get('hook')
    G.ARMS_BEHIND = spec.get('behind', False)
    G.build(name, OUT)
G.P, G.HOOK, G.ARMS_BEHIND = BASE, None, False
G.build('researcher', OUT)
print('ok')
