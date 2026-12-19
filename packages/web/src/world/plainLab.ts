import type Phaser from 'phaser';
import { t } from '../i18n/i18n';
import { SKIN_KEYS } from '../skin';
import type { Picture } from '../skin/schema';

const TILE = 16;
const FLOOR = 0x2a2440;
const FLOOR_ALT = 0x2e2847;
const BLOCK = 0x4b3f66;
const BLOCK_TOP = 0x6a5b8c;
const BLOCK_FRONT = 0x3a3052;
const SHADOW = 0x15111f;
const POD = 0x4fb0b0;
const POD_LIGHT = 0xd2fff0;

/**
 * Stands in for the picture of a picture skin whose file is not there: a dark floor, plain blocks
 * where the furniture is, pods where creatures appear, and how to add a picture.
 * `gates` are in world pixels.
 */
export function drawPlainLab(
  scene: Phaser.Scene,
  picture: Picture,
  gates: readonly { x: number; y: number }[],
  depth: number,
): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(FLOOR, 1).fillRect(0, 0, picture.width * TILE, picture.height * TILE);
  g.fillStyle(FLOOR_ALT, 1);
  for (let y = 0; y < picture.height; y += 1) {
    for (let x = y % 2; x < picture.width; x += 2) g.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  for (const [x, y, w, h] of picture.blocked) {
    const [px, py, pw, ph] = [x * TILE, y * TILE, w * TILE, h * TILE];
    g.fillStyle(SHADOW, 0.5).fillRect(px + 2, py + 3, pw, ph);
    g.fillStyle(BLOCK_FRONT, 1).fillRect(px, py, pw, ph);
    g.fillStyle(BLOCK, 1).fillRect(px, py, pw, ph - 6);
    g.fillStyle(BLOCK_TOP, 1).fillRect(px, py, pw, 2);
  }
  for (const { x, y } of gates) {
    g.fillStyle(SHADOW, 0.5).fillEllipse(x, y + 7, 18, 6);
    g.fillStyle(POD, 1).fillRoundedRect(x - 7, y - 8, 14, 15, 5);
    g.fillStyle(POD_LIGHT, 0.8).fillRect(x - 4, y - 5, 2, 6);
  }
  const font = scene.cache.bitmapFont.exists(SKIN_KEYS.fontLabel)
    ? SKIN_KEYS.fontLabel
    : SKIN_KEYS.font;
  const hint = scene.add
    .bitmapText((picture.width * TILE) / 2, 16, font, t('lab.noPicture', { file: picture.image }))
    .setOrigin(0.5, 0)
    .setCenterAlign()
    .setTint(0xffe9a8)
    .setDepth(depth + 0.1);
  return [g, hint];
}
