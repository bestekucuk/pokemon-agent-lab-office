// Robot laboratuvarının özgün çizimleri: zemin karoları ve deney eşyaları.
// Her eşya, varsayılan atlastaki aynı adlı çerçevenin yerine (aynı boyutta) çizilir.
import { px, rect } from '../packages/web/scripts/skin/canvas.mjs';
import { noise } from '../packages/web/scripts/skin/tiles.mjs';

const INK = '#12303a';
const FRAME = { base: '#e9efe9', dark: '#a9bdb8', light: '#ffffff' };
const TEAL = { base: '#2b7f86', dark: '#1b5963', light: '#4fb0b0' };
const CORAL = { base: '#f0785a', dark: '#b94c3c', light: '#ffa98c' };
const GLOWS = [
  { base: '#5fe0c0', dark: '#2fa08c', light: '#d2fff0' },
  { base: '#ff9d7a', dark: '#c8604a', light: '#ffe0cf' },
  { base: '#f4d35e', dark: '#b8923a', light: '#fff5c4' },
  { base: '#8fb7ff', dark: '#5276c8', light: '#e2edff' },
];
const GLASS = '#bfeef059';
const SHADOW = '#0b1f2640';

/** Zemin karoları: [x, y] konumundaki 16x16 alanı kesintisiz desenle doldurur. */
const terrazzo = (base, chips, seed) => (c, x, y) => {
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 16; i++) {
      const n = noise(i, j, seed) % 89;
      px(c, x + i, y + j, n < chips.length ? chips[n] : base);
    }
  }
};
const bricks = (base, lit, grout, seed) => (c, x, y) => {
  for (let j = 0; j < 16; j++) {
    const shift = j < 8 ? 0 : 8;
    for (let i = 0; i < 16; i++) {
      const u = (i + shift) % 16;
      const v = j % 8;
      let color = base;
      if (v === 7 || u === 15) color = grout;
      else if (v === 0 || u === 0) color = lit;
      else if (noise(i, j, seed) % 37 === 0) color = lit;
      px(c, x + i, y + j, color);
    }
  }
};
export const FLOOR_TILES = {
  floor: bricks('#86b3a4', '#94bfb0', '#739f92', 3),
  'floor-b': bricks('#82afa0', '#90bbac', '#739f92', 8),
  wood: terrazzo('#c9c2ac', ['#d98a70', '#5d9a97', '#e2dcc8', '#a89f88'], 5),
  'wood-b': terrazzo('#c9c2ac', ['#5d9a97', '#d98a70', '#a89f88', '#e2dcc8'], 11),
  hall: terrazzo('#bdb7a3', ['#5d9a97', '#d3ccb7', '#9c947f'], 7),
  tile: bricks('#3f8087', '#4d9298', '#32696f', 5),
};

const plate = (r, x, y, w, h, k) => {
  r(x, y, w, h, k.base);
  r(x, y, w, 1, k.light);
  r(x, y, 1, h, k.light);
  r(x, y + h - 1, w, 1, k.dark);
  r(x + w - 1, y, 1, h, k.dark);
};
/** Çerçeveli kutu: koyu dış çizgi içinde bir levha. */
const block = (r, x, y, w, h, k) => {
  r(x + 1, y, w - 2, h, INK);
  r(x, y + 1, w, h - 2, INK);
  plate(r, x + 1, y + 1, w - 2, h - 2, k);
};
const crystal = (r, x, y, h, k) => {
  r(x + 1, y, 1, h, k.light);
  r(x, y + 2, 1, h - 2, k.base);
  r(x + 2, y + 1, 1, h - 1, k.dark);
};
const jar = (r, x, y, k, what) => {
  r(x + 1, y, 5, 1, TEAL.dark);
  r(x, y + 1, 7, 8, '#234a52');
  r(x, y + 4, 7, 5, k.dark);
  if (what === 0) crystal(r, x + 2, y + 2, 6, k);
  else if (what === 1) {
    r(x + 3, y + 3, 1, 5, '#3f9159');
    r(x + 1, y + 3, 2, 2, '#6cc37a');
    r(x + 4, y + 2, 2, 2, '#6cc37a');
  } else {
    r(x + 2, y + 4, 3, 3, k.base);
    r(x + 2, y + 4, 1, 1, k.light);
    r(x + 5, y + 2, 1, 1, k.light);
  }
  r(x + 1, y + 1, 1, 6, '#ffffff90');
};
const flask = (r, x, y, k) => {
  r(x + 2, y, 2, 3, '#e4fbfb');
  r(x + 1, y + 3, 4, 1, '#e4fbfb');
  r(x, y + 4, 6, 3, k.base);
  r(x, y + 4, 6, 1, k.light);
  r(x, y + 6, 6, 1, k.dark);
};
const tube = (r, w, h, cap, inside) => {
  r(4, h - 5, w - 7, 3, SHADOW);
  block(r, 3, h - 11, w - 6, 8, FRAME);
  r(6, h - 8, 3, 2, CORAL.base);
  r(10, h - 8, 2, 2, GLOWS[0].base);
  r(4, 6, w - 8, h - 17, '#1f4d55');
  inside();
  r(4, 6, w - 8, h - 17, GLASS);
  r(5, 8, 1, h - 21, '#ffffffb0');
  r(4, 6, 1, h - 17, INK);
  r(w - 5, 6, 1, h - 17, INK);
  block(r, 3, 2, w - 6, 5, cap);
};

/** Eşya adı -> çizim. `r(x, y, w, h, renk)` çerçevenin içine çizer. */
export const LAB_PROPS = {
  bookshelf: (r) => {
    r(3, 41, 33, 3, SHADOW);
    block(r, 2, 2, 34, 40, FRAME);
    r(4, 7, 30, 32, '#1f4750');
    for (let row = 0; row < 3; row++) {
      const y = 7 + row * 11;
      for (let i = 0; i < 4; i++) jar(r, 5 + i * 7, y + 1, GLOWS[(row * 3 + i) % 4], (i + row) % 3);
      r(4, y + 10, 30, 1, FRAME.dark);
    }
    r(4, 4, 8, 1, CORAL.base);
  },
  'plant-tall': (r, w, h) => {
    tube(r, w, h, TEAL, () => {
      crystal(r, 11, 11, 16, GLOWS[0]);
      crystal(r, 8, 17, 10, GLOWS[0]);
      crystal(r, 15, 19, 8, GLOWS[3]);
    });
  },
  'plant-fig': (r, w, h) => {
    tube(r, w, h, CORAL, () => {
      r(10, 13, 1, 18, '#2e7148');
      for (const [x, y] of [
        [6, 13],
        [11, 17],
        [6, 21],
        [11, 25],
        [8, 10],
      ]) {
        r(x, y, 5, 3, '#4fae68');
        r(x + 1, y, 3, 1, '#93dd93');
      }
    });
  },
  sofa: (r) => {
    r(4, 27, 33, 3, SHADOW);
    block(r, 3, 14, 34, 6, FRAME);
    block(r, 4, 19, 32, 9, TEAL);
    for (const x of [14, 25]) r(x, 20, 1, 7, TEAL.dark);
    for (const x of [8, 18, 29]) r(x, 22, 3, 1, FRAME.base);
    flask(r, 6, 8, GLOWS[0]);
    flask(r, 13, 8, GLOWS[1]);
    // Deney tüpü askısı ve küçük ısıtıcı.
    r(21, 12, 8, 1, INK);
    GLOWS.slice(0, 3).forEach((k, i) => {
      r(22 + i * 2, 9, 1, 5, k.base);
    });
    r(31, 11, 4, 4, INK);
    r(32, 12, 2, 1, CORAL.light);
  },
  armchair: (r) => {
    // Şarj istasyonunda bekleyen yuvarlak yardımcı drone.
    r(4, 24, 17, 4, SHADOW);
    block(r, 3, 20, 18, 6, FRAME);
    r(6, 22, 4, 1, GLOWS[0].base);
    r(7, 8, 10, 11, INK);
    r(5, 10, 14, 7, INK);
    r(8, 9, 8, 9, CORAL.base);
    r(6, 11, 12, 5, CORAL.base);
    r(8, 9, 6, 1, CORAL.light);
    r(8, 16, 8, 2, CORAL.dark);
    r(8, 11, 8, 4, INK);
    r(9, 12, 2, 2, GLOWS[0].base);
    r(13, 12, 2, 2, GLOWS[0].base);
    r(11, 5, 2, 3, FRAME.dark);
    r(10, 4, 4, 2, GLOWS[2].base);
  },
  'coffee-table': (r) => {
    r(4, 17, 31, 3, SHADOW);
    block(r, 3, 8, 32, 8, FRAME);
    r(5, 16, 2, 3, INK);
    r(31, 16, 2, 3, INK);
    // Mikroskop, petri kapları ve not kâğıdı.
    r(7, 10, 8, 2, INK);
    r(12, 3, 2, 8, TEAL.dark);
    r(8, 2, 3, 6, TEAL.base);
    r(8, 2, 1, 6, TEAL.light);
    r(10, 4, 3, 2, TEAL.dark);
    for (const [x, k] of [
      [18, GLOWS[0]],
      [23, GLOWS[1]],
    ]) {
      r(x, 10, 4, 3, k.base);
      r(x, 10, 4, 1, k.light);
    }
    r(29, 9, 4, 5, '#fff6dc');
    r(30, 11, 2, 1, TEAL.base);
  },
  kanban: (r) => {
    r(5, 33, 29, 2, SHADOW);
    r(6, 26, 2, 8, INK);
    r(30, 26, 2, 8, INK);
    block(r, 2, 3, 34, 24, CORAL);
    r(5, 6, 28, 18, '#173f48');
    // Molekül şeması.
    const at = [
      [9, 12],
      [16, 9],
      [16, 17],
      [24, 12],
      [28, 18],
    ];
    for (const [x, y, w, h] of [
      [10, 11, 7, 1],
      [10, 15, 7, 1],
      [17, 10, 1, 8],
      [18, 12, 7, 1],
      [26, 14, 1, 5],
    ])
      r(x, y, w, h, '#7fa9a8');
    at.forEach(([x, y], i) => {
      const k = GLOWS[i % 4];
      r(x, y, 3, 3, k.base);
      r(x, y, 1, 1, k.light);
    });
    r(7, 21, 9, 1, '#7fa9a8');
  },
  planter: (r) => {
    r(4, 25, 31, 3, SHADOW);
    block(r, 3, 16, 32, 10, FRAME);
    r(5, 19, 28, 4, GLOWS[3].dark);
    r(5, 19, 28, 1, GLOWS[3].light);
    for (let i = 0; i < 5; i++) {
      r(7 + i * 6, 8 + (i % 2) * 2, 1, 9, '#2e7148');
      r(5 + i * 6, 9 + (i % 2) * 2, 5, 2, '#6cc37a');
      r(6 + i * 6, 6 + (i % 2) * 2, 3, 2, '#93dd93');
    }
  },
};

/** Atlastaki çerçeveyi boşaltıp yerine laboratuvar eşyasını çizer. */
export function drawLabProps(atlas) {
  for (const [id, draw] of Object.entries(LAB_PROPS)) {
    const f = atlas.frames[id];
    if (!f) throw new Error(`atlas çerçevesi yok: ${id}`);
    for (let y = f.y; y < f.y + f.h; y++) {
      const start = (y * atlas.canvas.w + f.x) * 4;
      atlas.canvas.data.fill(0, start, start + f.w * 4);
    }
    const r = (x, y, w, h, color) => {
      if (x < 0 || y < 0 || x + w > f.w || y + h > f.h)
        throw new Error(`${id}: çerçeve dışı çizim`);
      rect(atlas.canvas, f.x + x, f.y + y, w, h, color);
    };
    draw(r, f.w, f.h);
  }
}

export const LAB_RAMPS = {
  wall: [
    [0, '#0d262c'],
    [0.35, '#1a454e'],
    [0.7, '#2c6a72'],
    [0.95, '#d5ddcf'],
    [1, '#f3f1e2'],
  ],
  glass: [
    [0, '#16505c'],
    [0.55, '#3fa3a8'],
    [0.8, '#92e0cf'],
    [1, '#eafff0'],
  ],
  trim: ['#f0785a', '#b94c3c'],
};
export const LAB_THEME = { rug: '#1d5560', lobby: '#17424c', trim: '#ff9d7a' };
export const COAT = { base: '#f4f7f4', dark: '#c3d0ce' };
