"""Small pixel-art helpers shared by the asset generators."""
import json
from PIL import Image


def hexc(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.px = self.img.load()

    def set(self, x, y, c):
        if c is None:
            return
        if 0 <= x < self.w and 0 <= y < self.h:
            if len(c) == 4 and c[3] < 255:
                r, g, b, a = self.px[x, y]
                if a == 0:
                    self.px[x, y] = c
                    return
                t = c[3] / 255
                self.px[x, y] = (round(r + (c[0] - r) * t), round(g + (c[1] - g) * t), round(b + (c[2] - b) * t), max(a, c[3]))
            else:
                self.px[x, y] = c if len(c) == 4 else (*c, 255)

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[x, y]
        return (0, 0, 0, 0)

    def rect(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.set(i, j, c)

    def hline(self, x, y, w, c):
        self.rect(x, y, w, 1, c)

    def vline(self, x, y, h, c):
        self.rect(x, y, 1, h, c)

    def stamp(self, rows, x, y, pal, flip=False):
        for j, row in enumerate(rows):
            n = len(row)
            for i, ch in enumerate(row):
                if ch in '. ':
                    continue
                xx = x + (n - 1 - i if flip else i)
                self.set(xx, y + j, pal[ch])

    def outline(self, color, bottom=None, region=None):
        """Selective outline: transparent pixels touching opaque ones become outline."""
        x0, y0, x1, y1 = region or (0, 0, self.w, self.h)
        src = self.img.copy().load()
        for y in range(y0, y1):
            for x in range(x0, x1):
                if src[x, y][3] != 0:
                    continue
                touch = False
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if x0 <= xx < x1 and y0 <= yy < y1 and src[xx, yy][3] == 255:
                        touch = True
                        break
                if touch:
                    self.px[x, y] = color

    def paste(self, other, x, y):
        self.img.alpha_composite(other.img, (x, y))
        self.px = self.img.load()


def mirror_rows(half, mid=''):
    return [r + mid + r[::-1] for r in half]


def write_aseprite(path_png, path_json, frames, tags, fw, fh, cols, image_name, durations=None):
    """frames: list of Canvas (fw x fh). Writes an Aseprite-compatible sheet (hash format)."""
    rows = (len(frames) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * fw, rows * fh), (0, 0, 0, 0))
    data = {'frames': {}, 'meta': {}}
    for i, f in enumerate(frames):
        x, y = (i % cols) * fw, (i // cols) * fh
        sheet.alpha_composite(f.img, (x, y))
        data['frames'][str(i)] = {
            'frame': {'x': x, 'y': y, 'w': fw, 'h': fh}, 'rotated': False, 'trimmed': False,
            'spriteSourceSize': {'x': 0, 'y': 0, 'w': fw, 'h': fh}, 'sourceSize': {'w': fw, 'h': fh},
            'duration': (durations[i] if durations else 100)}
    data['meta'] = {'app': 'https://www.aseprite.org/', 'version': '1.3', 'image': image_name,
                    'format': 'RGBA8888', 'size': {'w': sheet.width, 'h': sheet.height}, 'scale': '1',
                    'frameTags': [{'name': n, 'from': a, 'to': b, 'direction': 'forward'} for n, a, b in tags],
                    'layers': [{'name': 'sprite', 'opacity': 255, 'blendMode': 'normal'}], 'slices': []}
    sheet.save(path_png)
    with open(path_json, 'w') as fp:
        json.dump(data, fp, indent=1)
    return sheet
