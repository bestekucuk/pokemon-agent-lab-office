// Hazır bir görseli ofis zemini yapan görünüm. Görsel değiştirilmeden kopyalanır; üstünde
// skins/gorsel-lab/actors.json içindeki karakterler yürür.
// Çalıştır: node skins/uret-gorsel-lab.mjs <görsel.png>   (çıktı: skins/gorsel-lab)
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const robots = join(here, 'robot-lab');
const out = join(here, 'gorsel-lab');
const image = process.argv[2] ?? join(out, 'zemin.png');
if (!existsSync(image)) throw new Error(`görsel bulunamadı: ${image}`);
const png = readFileSync(image);
const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
if (size.join('x') !== '1536x1024') throw new Error(`beklenen ölçü 1536x1024, gelen ${size}`);

mkdirSync(out, { recursive: true });
for (const dir of ['characters', 'font']) {
  cpSync(join(robots, dir), join(out, dir), { recursive: true });
}
cpSync(join(here, 'robotlar', 'tileset.png'), join(out, 'tileset.png'));
writeFileSync(join(out, 'zemin.png'), png);

const {
  props: _props,
  theme: _theme,
  ...manifest
} = JSON.parse(readFileSync(join(robots, 'skin.json'), 'utf8'));
manifest.name = 'Görsel Laboratuvar';
// Ölçüler karo cinsinden: 1 karo = görselde 32 piksel.
manifest.picture = {
  image: 'zemin.png',
  width: 48,
  height: 32,
  // [x, y, genişlik, yükseklik]: duvar ve eşyaların kapladığı yerler.
  blocked: [
    [0, 0, 48, 4],
    [0, 4, 1, 16],
    [47, 4, 1, 16],
    [1, 4, 3, 3],
    [4, 4, 7, 2],
    [12, 4, 8, 3],
    [12, 7, 3, 2],
    [27, 4, 5, 2],
    [32, 4, 5, 2],
    [38, 4, 9, 2],
    [2, 9, 7, 4],
    [39, 9, 7, 4],
    [27, 8, 8, 4],
    [35, 8, 2, 3],
    [12, 9, 3, 3],
    [11, 12, 3, 5],
    [11, 17, 4, 5],
    [14, 18, 5, 5],
    [28, 16, 9, 6],
    [32, 22, 3, 1],
    [10, 22, 3, 5],
    [13, 23, 8, 5],
    [27, 22, 5, 6],
    [32, 23, 3, 5],
    [0, 26, 4, 5],
    [44, 26, 4, 5],
  ],
  // Karakterlerin oturduğu ya da çalıştığı yerler; ekip liderleri baştan başlar.
  seats: [
    [15, 7],
    [42, 13],
    [5, 13],
    [29, 12],
    [33, 12],
    [15, 28],
    [29, 28],
    [18, 28],
    [32, 28],
    [8, 6],
    [42, 6],
    [35, 22],
    [12, 27],
    // Boştaki yaratıkların arasında kalıyorlar: en son dolsunlar.
    [29, 6],
    [34, 6],
  ],
  entrance: [24, 29],
  spawn: [23, 13],
  trophies: [22, 4],
  window: [37, 6],
};
// Hangi ajanın hangi karakterle çizileceği actors.json içinde; görselleri tools/sprites üretir.
manifest.actors = 'actors.json';
writeFileSync(join(out, 'skin.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log('görsel laboratuvar yazıldı:', out);
