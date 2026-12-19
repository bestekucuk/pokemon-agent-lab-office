"""Generates the researcher character: 64x64 frames, 4 directions, walk/idle/type, Aseprite JSON."""
import sys
from pix import Canvas, hexc, mirror_rows, write_aseprite

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
OL = hexc('#2b1c2a')
P = {k: hexc(v) for k, v in {
    's': '#f6cba5', 'S': '#dc9c7a', 'r': '#f0a089', 'm': '#a8504a', 'E': '#2b1c2a', 'e': '#ffffff', 'c': '#c58a6a',
    'H': '#6b3a26', 'K': '#a1603a', 'J': '#43221a',
    'T': '#2e8c86', 't': '#1c5c61', 'u': '#5cc2b0',
    'W': '#f5f1e8', 'w': '#cdbfae',
    'L': '#3a2a22', 'Y': '#e8bf5e',
    'P': '#3d4770', 'p': '#272e50', 'q': '#5a669a',
    'B': '#7a4630', 'b': '#4a2a1d', 'n': '#b0703f',
}.items()}

HEAD_DOWN = mirror_rows([
    "......JJJJ",
    "....JJHHHH",
    "...JHHHHHK",
    "..JHHHHKKK",
    ".JHHHHKKHH",
    ".JHHHHHHHH",
    "JHHHHHHHHH",
    "JHHHJHHHHJ",
    "JHHJsJHHJs",
    "JHJssJHJss",
    "JHssssJsss",
    "JHsssEesss",
    "JHsssEEsss",
    "JSsssEEsss",
    ".JSsrrssss",
    ".JSssssssm",
    "..JSSsssss",
    "...JSSSsss",
    ".....cSSSS",
])
HEAD_DOWN_BLINK = HEAD_DOWN[:11] + mirror_rows(["JHssssssss", "JHsssEEsss", "JSssssssss"]) + HEAD_DOWN[14:]

HEAD_UP = mirror_rows([
    "......JJJJ",
    "....JJHHHH",
    "...JHHHHHH",
    "..JHHHKKHH",
    ".JHHHKKKHH",
    ".JHHHKKHHH",
    "JHHHHKHHHH",
    "JHHHKKHHHH",
    "JHHHKHHHHH",
    "JHHHKHHHHH",
    "JHHHHHHHHH",
    "JHHHHHHHHH",
    "JHHHHHHHHH",
    "JJHHHHHHHH",
    ".JHHHHHHHH",
    ".JJHHJHHHJ",
    "..JJJHJJHJ",
    "....JJ.JJJ",
    "......cSSS",
])

HEAD_SIDE = [
    ".....JJJJJJ.......",
    "...JJHHHHHHJJ.....",
    "..JHHHHKKKHHHJ....",
    ".JHHHHKKKKHHHHJ...",
    ".JHHHHHHKKHHHHHJ..",
    "JHHHHHHHHHHHHHHJ..",
    "JHHHHHHHHHHHHHHHJ.",
    "JHHHHHHHHHHJHHHJH.",
    "JHHHHHHHHHJssJHJs.",
    "JHHHHHHHHJsssssJss",
    "JHHHHHHHJsssssssss",
    "JHHHHHHHSSsssEesss",
    "JHHHHHHJSSsssEEsss",
    ".JHHHHHJScsssEEsss",
    ".JHHHHHJSsssrrssss",
    ".JHHHHHJSSssssssm.",
    "..JJHHJJ.SSsssss..",
    "...JJJJ...SSSss...",
    "..........cSSS....",
]
HEAD_SIDE_BLINK = HEAD_SIDE[:11] + [
    "JHHHHHHHSSssssssss",
    "JHHHHHHJSSsssEEsss",
    ".JHHHHHJScssssssss",
] + HEAD_SIDE[14:]

TORSO_DOWN = mirror_rows([
    "......SS",
    "...tTTWW",
    "..tTTTWw",
    ".tTTuTTW",
    ".tTuTTTW",
    ".tTuTTTW",
    ".tTTTTTW",
    ".tTTTTTW",
    ".tTTTTtW",
    ".tTTTTtW",
    ".ttttttw",
    ".LLLLLLY",
])
TORSO_UP = mirror_rows([
    "......SS",
    "...tTTTT",
    "..tTTTTT",
    ".tTTuTTT",
    ".tTuTTTT",
    ".tTuTTTT",
    ".tTTTTTT",
    ".tTTTTTT",
    ".tTTTTTt",
    ".tTTTTTt",
    ".ttttttt",
    ".LLLLLLL",
])
TORSO_SIDE = [
    ".....SSS....",
    "..ttTTTTWW..",
    ".tTTTTTTTWW.",
    ".tTuTTTTTTW.",
    ".tTuTTTTTTW.",
    ".tTTTTTTTTW.",
    ".tTTTTTTTTw.",
    ".tTTTTTTTTw.",
    ".tTTTTTTTTt.",
    ".tTTTTTTTTt.",
    ".tttttttttt.",
    ".LLLLLLLLLL.",
]
ARM = ["tTT", "tTT", "tTu", "tTu", "tTT", "tTT", "tTT", "ttT", "www", "sss", "sSs", "SS."]
ARM_SIDE = ["TTu", "tTu", "tTT", "tTT", "tTT", "tTT", "tTt", "ttt", "www", "sss", "sSs", ".S."]
ARM_UP_TYPE = ["tTT", "tTT", "tTT", "ttT", "www", "sss", "sS."]


def leg(c, x, y, h, w=5, back=False, flip=False, shoe_fwd=0):
    """Straight leg seen from front/back: pants then shoe."""
    ph = h - 3
    for j in range(ph):
        for i in range(w):
            col = 'p' if (i == 0 or i == w - 1) else ('q' if i == 1 and j < 2 else 'P')
            c.set(x + i, y + j, P[col])
    for j in range(3):
        for i in range(w):
            col = 'b' if (j == 0 or i == 0 or i == w - 1) else 'B'
            if not back and j == 1 and i == 1:
                col = 'n'
            if back and j == 2:
                col = 'b'
            c.set(x + i, y + ph + j, P[col])


def leg_side(c, x, y, h, dx, dark=False):
    """Leg seen from the side, slanted by dx over its height, shoe pointing right."""
    ph = h - 3
    for j in range(ph):
        o = round(dx * j / max(ph - 1, 1))
        for i in range(4):
            col = 'p' if (i == 0 or dark) else ('P' if i < 3 else 'p')
            c.set(x + o + i, y + j, P[col])
    o = dx
    for j in range(3):
        for i in range(6):
            if j == 0 and i > 3:
                continue
            col = 'b' if (j == 2 or dark) else ('n' if (j == 1 and i == 4) else 'B')
            c.set(x + o + i, y + ph + j, P[col])


FEET = 60
LEGH = 11
HOOK = None          # optional overlay: HOOK(c, direction, pose, t, geo) before the outline pass
ARMS_BEHIND = False  # idle pose with hands behind the back (front view hides the arms)


def frame(direction, pose, t):
    """pose: idle|walk|type ; t frame index."""
    c = Canvas(64, 64)
    cx = 32
    bob = 0
    head_dy = 0
    arm_dy = [0, 0]
    blink = False
    legs = 'stand'
    if pose == 'walk':
        legs = ['A', 'pass', 'B', 'pass'][t]
        bob = -1 if legs == 'pass' else 0
        arm_dy = {'A': [1, -1], 'B': [-1, 1], 'pass': [0, 0]}[legs]
    elif pose == 'idle':
        bob = [0, 0, 1, 1][t]
        head_dy = [0, 0, 0, 1][t]
        blink = t == 3
    # 'type' keeps the standing legs: in the lab picture people work standing in front of the desks.
    top_legs = FEET - LEGH
    torso_y = top_legs - 12 + bob
    head_y = torso_y - 18 + head_dy + (0 if pose != 'idle' else 0)

    if direction in ('down', 'up'):
        back = direction == 'up'
        if legs != 'none':
            lh = {'stand': (LEGH, LEGH), 'pass': (LEGH, LEGH), 'A': (LEGH, LEGH - 2), 'B': (LEGH - 2, LEGH)}[legs]
            leg(c, cx - 7, top_legs + bob, lh[0] - bob, back=back)
            leg(c, cx + 2, top_legs + bob, lh[1] - bob, back=back)
        if pose == 'type':
            c.stamp(TORSO_UP, cx - 8, torso_y, P)
            k = t % 2
            c.stamp(ARM_UP_TYPE, cx - 10, torso_y + 1 + k, P)
            c.stamp(ARM_UP_TYPE, cx + 7, torso_y + 2 - k, P, flip=True)
        else:
            c.stamp(TORSO_UP if back else TORSO_DOWN, cx - 8, torso_y, P)
            if ARMS_BEHIND and pose == 'idle' and not back:
                c.stamp(ARM[:6], cx - 10, torso_y + 1, P)
                c.stamp(ARM[:6], cx + 7, torso_y + 1, P, flip=True)
            elif ARMS_BEHIND and pose == 'idle' and back:
                c.stamp(ARM[:7], cx - 10, torso_y + 1, P)
                c.stamp(ARM[:7], cx + 7, torso_y + 1, P, flip=True)
                c.rect(cx - 4, torso_y + 8, 8, 3, P['s']); c.hline(cx - 4, torso_y + 10, 8, P['S'])
            else:
                c.stamp(ARM, cx - 11, torso_y + 1 + arm_dy[0], P)
                c.stamp(ARM, cx + 8, torso_y + 1 + arm_dy[1], P, flip=True)
        head = HEAD_UP if back else (HEAD_DOWN_BLINK if blink else HEAD_DOWN)
        c.stamp(head, cx - 10, head_y, P)
    else:
        flip = direction == 'left'
        sub = Canvas(64, 64)
        if legs != 'none':
            if legs in ('stand', 'pass'):
                leg_side(sub, cx - 3, top_legs + bob, LEGH - bob, 0, dark=True)
                leg_side(sub, cx - 2, top_legs + bob, LEGH - bob, 0)
            else:
                d = 3 if legs == 'A' else -3
                leg_side(sub, cx - 2 - d // 2, top_legs + bob, LEGH - bob, -d, dark=True)
                leg_side(sub, cx - 2 + d // 2 - d, top_legs + bob, LEGH - bob, d)
        sub.stamp(TORSO_SIDE, cx - 6, torso_y, P)
        sw = {'A': -2, 'B': 2, 'pass': 0, 'stand': 0, 'none': 0}[legs]
        arm_rows = ARM_SIDE
        ax = cx - 1 + sw
        sub.stamp(arm_rows, ax, torso_y + 1 + (1 if sw else 0) - (1 if sw else 0), P)
        sub.stamp(HEAD_SIDE_BLINK if blink else HEAD_SIDE, cx - 8, head_y, P)
        if HOOK:
            HOOK(sub, 'right', pose, t, dict(cx=cx, torso_y=torso_y, head_y=head_y, top_legs=top_legs, bob=bob, legs=legs))
        if flip:
            from PIL import ImageOps
            sub.img = ImageOps.mirror(sub.img)
            sub.px = sub.img.load()
        c.paste(sub, 0, 0)
    if HOOK and direction in ('down', 'up'):
        HOOK(c, direction, pose, t, dict(cx=cx, torso_y=torso_y, head_y=head_y, top_legs=top_legs, bob=bob, legs=legs))
    c.outline(OL)
    return c


def build(name='researcher', out=None):
    out = out or OUT
    frames, tags, dur = [], [], []
    for d in ('down', 'left', 'right', 'up'):
        s = len(frames)
        for t in range(4):
            frames.append(frame(d, 'walk', t)); dur.append(140)
        tags.append((name + '-walk-' + d, s, len(frames) - 1))
        s = len(frames)
        for t in range(4):
            frames.append(frame(d, 'idle', t)); dur.append([700, 250, 700, 140][t])
        tags.append((name + '-idle-' + d, s, len(frames) - 1))
    s = len(frames)
    for t in range(4):
        frames.append(frame('up', 'type', t)); dur.append([120, 160, 110, 220][t])
    tags.append((name + '-type', s, len(frames) - 1))
    sheet = write_aseprite(out + '/%s.png' % name, out + '/%s.json' % name, frames, tags, 64, 64, 8, name + '.png', dur)
    return sheet


if __name__ == '__main__':
    build()
