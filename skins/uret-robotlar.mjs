// "A Şirketi" havasında robot görünümü: ekran yüzlü, el konsolu gövdeli ajanlar.
// Bütün pikseller burada çizilir; başka repodan görsel kopyalanmaz. Ofis, mobilya ve yazı
// tipleri varsayılan görünümden alınır (CC0).
// Çalıştır: node skins/uret-robotlar.mjs       (çıktı: skins/robotlar, siyah-turuncu ofis)
//           node skins/uret-robotlar.mjs lab   (çıktı: skins/robot-lab, araştırma laboratuvarı)
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, encodePng, hex, px } from '../packages/web/scripts/skin/canvas.mjs';
import { makePropsAtlas } from '../packages/web/scripts/skin/props.mjs';
import {
  faceColor,
  makeTileset,
  plasterShade,
  TILE,
  TILE_COLUMNS,
  TILE_IDS,
} from '../packages/web/scripts/skin/tiles.mjs';
import { COAT, drawLabProps, FLOOR_TILES, LAB_RAMPS, LAB_THEME } from './lab-cizimleri.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, '..', 'packages', 'web', 'public', 'skins', 'default');
const lab = process.argv[2] === 'lab';
const out = join(here, lab ? 'robot-lab' : 'robotlar');

const manifest = JSON.parse(readFileSync(join(source, 'skin.json'), 'utf8'));
const { columns, walk, idle, poses, baseColors: key } = manifest.characters;
const FW = 24;
const FH = 32;
const FRAMES = 34;

// Ajana göre değişen gövde rengi anahtar renkle çizilir, oyun onu paletten boyar.
const PALETTE_CASE = { base: key.shirt, dark: key.shirtShade, light: key.shirtLight };
const CASES = {
  'tech-lead': PALETTE_CASE,
  developer: PALETTE_CASE,
  architect: PALETTE_CASE,
  support: PALETTE_CASE,
  analyst: { base: '#ee6a62', dark: '#b8444a', light: '#ff9c8e', panel: '#f1f0f6' },
  qa: { base: '#a3a6b4', dark: '#70748a', light: '#d0d3de' },
};
const C = {
  bezel: '#4a5068',
  screen: '#d3efdc',
  glare: '#effcf1',
  ink: '#26324a',
  slot: '#2b3046',
  pad: '#f5bd45',
  red: '#e63e66',
  green: '#63cf4f',
  cyan: '#4fd3df',
  purple: '#6f55c4',
  white: '#f5f5fa',
  grey: '#b9bfd0',
  steel: '#7f89a6',
  paper: '#efe9d8',
  print: '#9a937f',
  wood: '#c9803f',
  glass: '#b5e6fa',
  shield: '#dfe5f1',
  blue: '#3f86d8',
  helmet: '#f7c93e',
  helmetDark: '#c8942a',
  helmetLight: '#ffe588',
};

/** Bir karenin çizim yüzeyi: koordinatlar kareye göre, `flip` yatayda aynalar. */
function pen(canvas, index, flip) {
  const ox = (index % columns) * FW;
  const oy = Math.floor(index / columns) * FH;
  return (x, y, w, h, color) => {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const fx = flip ? FW - 1 - (x + i) : x + i;
        // Oyunun eklediği dış çizgi için karenin kenarı boş kalır.
        if (fx < 1 || fx > FW - 2 || y + j < 1 || y + j > FH - 2) continue;
        px(canvas, ox + fx, oy + y + j, color);
      }
    }
  };
}

function frameState(view, flip, extra = {}) {
  return { view, flip, dy: 0, legL: 0, legR: 0, armL: 0, armR: 0, stride: 0, ...extra };
}

const VIEWS = {
  down: ['front', false],
  left: ['side', false],
  right: ['side', true],
  up: ['back', false],
};
const states = new Map();
for (const [dir, [view, flip]] of Object.entries(VIEWS)) {
  states.set(walk[dir][0], frameState(view, flip));
  states.set(
    walk[dir][1],
    frameState(view, flip, { dy: -1, legL: 1, armL: 1, armR: -1, stride: 1 }),
  );
  states.set(
    walk[dir][2],
    frameState(view, flip, { dy: -1, legR: 1, armL: -1, armR: 1, stride: -1 }),
  );
  states.set(idle[dir][0], frameState(view, flip, { dy: 1 }));
  states.set(idle[dir][1], frameState(view, flip, { blink: true }));
}
const seated = (view, extra) =>
  frameState(view, view === 'side', { seated: true, dy: 6, ...extra });
states.set(poses['sit-type'], seated('back'));
states.set(poses['sit-type-b'], seated('back', { armL: -1 }));
states.set(poses['sit-type-c'], seated('back', { armR: -1, dy: 7 }));
states.set(poses.read, seated('side', { reading: true }));
states.set(poses['read-b'], seated('side', { reading: true, blink: true }));
states.set(poses.phone, frameState('back', false, { phone: true }));
states.set(poses.sleep, seated('back', { dy: 9, asleep: true }));
states.set(poses['sleep-b'], seated('back', { dy: 10, asleep: true }));
states.set(poses.celebrate, frameState('front', false, { cheer: true }));
states.set(
  poses['celebrate-b'],
  frameState('front', false, { cheer: true, dy: -1, armL: -1, armR: -1 }),
);
// Her yön satırının son hücresi boştur: 4 x 5 yön karesi + 10 poz.
if (states.size !== 30) throw new Error(`beklenen 30 kare, çizilen ${states.size}`);

const sheet = (draw) => {
  const canvas = createCanvas(columns * FW, Math.ceil(FRAMES / columns) * FH);
  for (const [index, state] of states) draw(pen(canvas, index, state.flip), state);
  return canvas;
};

/** Köşeleri yuvarlak, solda ışık, sağda yan yüz olan konsol kasası. */
function shell(r, x, y, w, h, k, side) {
  r(x + 1, y, w - 2, h, k.base);
  r(x, y + 1, w, h - 2, k.base);
  r(x + 2, y, w - 5, 1, k.light);
  r(x, y + 2, 1, h - 5, k.light);
  r(x + 1, y + 1, 1, 1, k.light);
  r(x + w - side, y + 1, side, h - 2, k.dark);
  r(x + 1, y + h - 1, w - 2, 1, k.dark);
}

function face(r, x, y, s) {
  if (s.blink) {
    r(x + 1, y + 2, 2, 1, C.ink);
    r(x + 6, y + 2, 2, 1, C.ink);
  } else if (s.cheer) {
    for (const ex of [x + 1, x + 6]) {
      r(ex, y + 2, 1, 1, C.ink);
      r(ex + 1, y + 1, 1, 1, C.ink);
      r(ex + 2, y + 2, 1, 1, C.ink);
    }
  } else {
    r(x + 2, y + 1, 1, 2, C.ink);
    r(x + 6, y + 1, 1, 2, C.ink);
  }
  if (s.cheer) r(x + 3, y + 4, 3, 2, C.red);
  else {
    r(x + 3, y + 4, 1, 1, C.ink);
    r(x + 4, y + 5, 1, 1, C.ink);
    r(x + 5, y + 4, 1, 1, C.ink);
  }
}

function legs(r, s, k) {
  if (s.seated) return;
  if (s.view === 'side') {
    const a = s.stride;
    r(8 - a * 2, 26, 4, 4, k.base);
    r(7 - a * 2, 29, 5, 2, k.dark);
    if (a !== 0) {
      r(11 + a * 2, 26, 4, 3, k.dark);
      r(10 + a * 2, 28, 5, 1, k.dark);
    }
    return;
  }
  for (const [x, lift] of [
    [6, s.legL],
    [14, s.legR],
  ]) {
    r(x, 26, 4, 4 - lift, k.base);
    r(x + 3, 26, 1, 4 - lift, k.dark);
    r(x, 29 - lift, 4, 2, k.dark);
  }
}

function robot(r, s, k) {
  const y = 7 + s.dy;
  legs(r, s, k);
  if (s.view === 'side') {
    shell(r, 6, y, 12, 20, k, 4);
    r(6, y + 3, 4, 8, C.bezel);
    r(6, y + 4, 3, 6, C.screen);
    r(7, y + 5 + (s.blink ? 1 : 0), 1, s.blink ? 1 : 2, C.ink);
    r(6, y + 8, 2, 1, C.ink);
    r(6, y + 13, 1, 3, C.pad);
    r(6, y + 17, 1, 1, C.red);
    r(15, y + 5, 1, 1, k.base);
    r(15, y + 7, 1, 1, k.base);
    const ax = 10 - s.stride;
    r(ax, y + 12, 3, 5, k.light);
    r(ax + 2, y + 12, 1, 5, k.dark);
    r(ax, y + 17, 3, 2, C.white);
    return;
  }
  shell(r, 4, y, 16, 20, k, 2);
  if (s.view === 'front') {
    if (k.panel) r(6, y + 2, 11, 16, k.panel);
    r(6, y + 2, 11, 9, C.bezel);
    r(7, y + 3, 9, 7, C.screen);
    r(7, y + 3, 3, 1, C.glare);
    face(r, 7, y + 3, s);
    r(7, y + 12, 4, 1, C.slot);
    r(8, y + 14, 1, 3, C.pad);
    r(7, y + 15, 3, 1, C.pad);
    r(15, y + 12, 1, 1, C.purple);
    r(12, y + 13, 1, 1, C.cyan);
    r(15, y + 14, 1, 1, C.green);
    r(12, y + 15, 2, 2, C.red);
  } else {
    r(7, y + 3, 9, 6, k.dark);
    for (const line of [4, 6]) r(8, y + line, 7, 1, k.light);
    r(8, y + 11, 7, 5, k.light);
    r(9, y + 12, 5, 3, k.base);
    r(17, y + 3, 1, 1, s.asleep ? C.pad : C.green);
  }
  arms(r, s, k, y);
}

function arms(r, s, k, y) {
  const arm = (x, top, h, hand) => {
    r(x, top, 2, h, k.base);
    r(x + (x < 12 ? 0 : 1), top, 1, h, x < 12 ? k.light : k.dark);
    r(x, hand, 2, 2, C.white);
  };
  if (s.cheer) {
    arm(2, y + 5 + s.armL, 7, y + 3 + s.armL);
    arm(20, y + 5 + s.armR, 7, y + 3 + s.armR);
  } else if (s.seated) {
    arm(2, y + 10 + s.armL, 4, y + 8 + s.armL);
    arm(20, y + 10 + s.armR, 4, y + 8 + s.armR);
  } else {
    arm(2, y + 10 + s.armL, 5, y + 15 + s.armL);
    if (s.phone) {
      arm(20, y + 7, 6, y + 5);
      r(20, y + 2, 2, 4, C.slot);
    } else arm(20, y + 10 + s.armR, 5, y + 15 + s.armR);
  }
}

/** Anten modelleri (oyunun "saç" katmanı); renkleri paletten gelir. */
const ANTENNAS = [
  () => {},
  (r, y, m) => {
    r(m, y - 3, 1, 3, C.steel);
    r(m - 1, y - 5, 3, 2, key.hair);
    r(m - 1, y - 5, 1, 1, key.hairLight);
  },
  (r, y, m) => {
    for (const x of [m - 4, m + 3]) {
      r(x, y - 3, 2, 3, key.hair);
      r(x, y - 3, 1, 1, key.hairLight);
    }
  },
  (r, y, m) => {
    for (const x of [m - 3, m + 3]) {
      r(x, y - 2, 1, 2, C.steel);
      r(x, y - 4, 1, 2, key.hair);
    }
  },
  (r, y, m) => {
    r(m + 2, y - 2, 1, 2, C.steel);
    r(m + 3, y - 4, 1, 2, C.steel);
    r(m + 3, y - 5, 2, 2, key.hair);
  },
];
const antenna = (draw) => (r, s) => draw(r, 7 + s.dy, s.view === 'side' ? 13 : 12);

/** Meslek eşyaları: gazete, büyüteç, kalem, kalkan, kulaklık ve baret. */
const newspaper = (r, x, y) => {
  r(x, y, 3, 7, C.paper);
  r(x + 2, y, 1, 7, C.print);
  for (const line of [1, 3, 5]) r(x, y + line, 2, 1, C.grey);
};
const ITEMS = {
  'tech-lead': newspaper,
  analyst: (r, x, y) => {
    r(x - 1, y - 2, 5, 5, C.steel);
    r(x, y - 1, 3, 3, C.glass);
    r(x, y - 1, 1, 1, C.white);
    r(x + 1, y + 3, 1, 4, C.wood);
  },
  developer: (r, x, y) => {
    r(x + 1, y - 2, 2, 1, C.red);
    r(x + 1, y - 1, 2, 6, C.pad);
    r(x + 2, y - 1, 1, 6, C.wood);
    r(x + 1, y + 5, 1, 1, C.ink);
  },
  qa: (r, x, y) => {
    r(x - 2, y, 6, 7, C.shield);
    r(x - 1, y - 1, 4, 9, C.shield);
    r(x + 3, y, 1, 7, C.steel);
    r(x, y + 1, 2, 5, C.blue);
    r(x - 1, y + 2, 4, 2, C.blue);
  },
};

/** Laboratuvar önlüğü: önü açık, arkası kapalı beyaz etek. */
function coat(r, s, y) {
  if (s.view === 'side') {
    r(8, y + 12, 9, 7, COAT.base);
    r(15, y + 12, 2, 7, COAT.dark);
    r(10 - s.stride, y + 13, 2, 4, COAT.dark);
  } else if (s.view === 'front') {
    r(4, y + 12, 3, 7, COAT.base);
    r(17, y + 12, 3, 7, COAT.base);
    r(6, y + 12, 1, 7, COAT.dark);
    r(17, y + 12, 1, 7, COAT.dark);
  } else {
    r(5, y + 11, 14, 8, COAT.base);
    r(11, y + 14, 1, 5, COAT.dark);
    r(5, y + 18, 14, 1, COAT.dark);
  }
}

function accessory(profession) {
  return (r, s) => {
    const y = 7 + s.dy;
    const side = s.view === 'side';
    if (lab) coat(r, s, y);
    if (profession === 'architect') {
      const x = side ? 6 : 5;
      const w = side ? 12 : 14;
      r(x + 2, y - 3, w - 4, 1, C.helmetLight);
      r(x + 1, y - 2, w - 2, 2, C.helmet);
      r(x + w - 3, y - 2, 2, 2, C.helmetDark);
      r(x - 1, y, w + 2, 1, C.helmetDark);
    }
    if (profession === 'support') {
      if (side) {
        r(11, y - 1, 2, 5, C.slot);
        r(10, y + 4, 4, 5, C.slot);
        r(11, y + 5, 2, 3, C.cyan);
      } else {
        r(5, y - 1, 14, 1, C.slot);
        r(3, y + 3, 2, 5, C.slot);
        r(19, y + 3, 2, 5, C.slot);
        r(2, y + 4, 1, 3, C.cyan);
        r(21, y + 4, 1, 3, C.cyan);
      }
    }
    if (profession === 'analyst' && !side) {
      for (const x of [6, 16]) {
        r(x, y - 3, 2, 3, CASES.analyst.base);
        r(x, y - 3, 1, 2, CASES.analyst.light);
      }
    }
    if (s.reading) {
      r(1, y + 8, 7, 8, C.paper);
      r(4, y + 8, 1, 8, C.print);
      for (const line of [10, 12, 14]) {
        r(2, y + line, 2, 1, C.grey);
        r(5, y + line, 2, 1, C.grey);
      }
      return;
    }
    if (s.seated || s.cheer || s.phone) return;
    const item = ITEMS[profession];
    if (!item || s.view === 'back') return;
    if (side) item(r, 8 - s.stride, y + 13);
    else if (profession === 'qa') item(r, 19, y + 11 + s.armR);
    else item(r, 2, y + 12 + s.armL);
  };
}

// ------------------------------------------------------------- siyah-turuncu ofis
/** Parlaklığa göre renk: [parlaklık, renk] durakları arasında geçiş yapar. */
const rampOf = (stops) => (light) => {
  const found = stops.findIndex(([v]) => v >= light);
  const at = found === -1 ? stops.length - 1 : Math.max(1, found);
  const [v0, a] = stops[at - 1];
  const [v1, b] = stops[at];
  const k = Math.min(1, Math.max(0, (light - v0) / (v1 - v0)));
  const ca = hex(a);
  const cb = hex(b);
  return [0, 1, 2].map((i) => Math.round(ca[i] + (cb[i] - ca[i]) * k));
};
const FLOOR = rampOf([
  [0, '#0d0a07'],
  [0.6, '#241b12'],
  [0.8, '#36291a'],
  [1, '#4a3822'],
]);
const WALL = rampOf(
  lab
    ? LAB_RAMPS.wall
    : [
        [0, '#070504'],
        [0.35, '#130e09'],
        [0.7, '#2a1f14'],
        [0.95, '#43321e'],
        [1, '#5a4326'],
      ],
);
const GLASS = rampOf(
  lab
    ? LAB_RAMPS.glass
    : [
        [0, '#1a0f06'],
        [0.55, '#5a3010'],
        [0.8, '#c9701f'],
        [1, '#ffc46b'],
      ],
);
const rgb = (color) => hex(color).slice(0, 3);
/** Duvarın üst kenarı ve sandalye çıtası vurgu renginde bir çizgi olur. */
const [TRIM_TOP, TRIM_RAIL] = lab ? LAB_RAMPS.trim : ['#e8952f', '#b87820'];
const TRIM = new Map([
  [rgb('#f9f6f0').join(), rgb(TRIM_TOP)],
  [rgb('#f6f7f9').join(), rgb(TRIM_RAIL)],
]);
const FLOORS = new Set(['floor', 'floor-b', 'wood', 'wood-b', 'hall', 'tile']);
const STRUCTURE = new Set(TILE_IDS.filter((id) => /^(wall|window|door)/.test(id)));
const WALL_COLORS = new Set();
for (let v = 0; v < 48; v++) {
  for (let i = 0; i < 16; i++) {
    const base = faceColor(v, i);
    WALL_COLORS.add(rgb(base).join()).add(rgb(plasterShade(base)).join());
  }
}

/** Bir dikdörtgeni boyar; `onlyWall` ise eşyaya dokunmadan yalnızca duvar pikselleri değişir. */
function recolor(canvas, x0, y0, w, h, ramp, onlyWall = false) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = (y * canvas.w + x) * 4;
      if (canvas.data[i + 3] === 0) continue;
      const [r, g, b] = canvas.data.slice(i, i + 3);
      const id = [r, g, b].join();
      if (onlyWall && !WALL_COLORS.has(id)) continue;
      const light = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
      const glass = ramp === WALL && b - r > 34 && light > 0.3;
      const trim = ramp === WALL ? TRIM.get(id) : undefined;
      canvas.data.set(trim ?? (glass ? GLASS : ramp)(light), i);
    }
  }
}

mkdirSync(join(out, 'characters'), { recursive: true });
cpSync(join(source, 'font'), join(out, 'font'), { recursive: true });
const tileset = makeTileset();
TILE_IDS.forEach((id, i) => {
  const x = (i % TILE_COLUMNS) * TILE;
  const y = Math.floor(i / TILE_COLUMNS) * TILE;
  if (lab && FLOOR_TILES[id]) FLOOR_TILES[id](tileset, x, y);
  else if (FLOORS.has(id)) recolor(tileset, x, y, TILE, TILE, FLOOR);
  else recolor(tileset, x, y, TILE, TILE, WALL, !STRUCTURE.has(id));
});
writeFileSync(join(out, 'tileset.png'), encodePng(tileset));
const props = makePropsAtlas();
for (const [id, f] of Object.entries(props.frames)) {
  if (id.startsWith('door')) recolor(props.canvas, f.x, f.y, f.w, f.h, WALL);
}
if (lab) drawLabProps(props);
writeFileSync(join(out, 'props.png'), encodePng(props.canvas));
const save = (name, draw) => {
  writeFileSync(join(out, 'characters', `${name}.png`), encodePng(sheet(draw)));
  return `characters/${name}.png`;
};
const professions = Object.keys(CASES);
const perProfession = (make) => Object.fromEntries(professions.map((p) => [p, make(p)]));

manifest.name = lab ? 'Robot Laboratuvarı' : 'Robot Ofisi (A Şirketi tarzı)';
if (lab) manifest.theme = LAB_THEME;
manifest.version = 1;
Object.assign(manifest.characters, {
  frame: { width: FW, height: FH },
  head: { top: 3, seatedTop: 9 },
  palettes: {
    skin: ['#ffffff'],
    hair: ['#ffc24a', '#ff6f7d', '#63cf4f', '#4fd3df', '#b18cf0'],
    shirt: ['#3f7fc4', '#8cc9e6', '#3fae9c', '#8a6fd0', '#6cae55', '#ee9a45', '#e884ae', '#5566b0'],
    pants: ['#3a4052'],
  },
  body: save('body', () => {}),
  hair: ANTENNAS.map((draw, i) => save(`anten-${i}`, antenna(draw))),
  outfit: perProfession((p) => save(`govde-${p}`, (r, s) => robot(r, s, CASES[p]))),
  accessory: perProfession((p) => save(`esya-${p}`, accessory(p))),
});
writeFileSync(join(out, 'skin.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log('robot görünümü yazıldı:', out);
