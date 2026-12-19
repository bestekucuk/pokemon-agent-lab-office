import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Picture, PictureSchema } from '../src/skin/schema';
import { findPath } from '../src/world/pathfinding';
import { layoutPicture } from '../src/world/pictureLayout';

const picture: Picture = PictureSchema.parse({
  image: 'p.png',
  width: 20,
  height: 16,
  blocked: [[0, 0, 20, 3]],
  seats: [
    [4, 4],
    [10, 4],
  ],
  entrance: [8, 14],
  spawn: [8, 12],
  trophies: [6, 3],
  window: [12, 3],
});
const project = (id: string, sessions: number, agentCount: number) => ({
  id,
  name: id,
  firstSeen: 1,
  sessions: Array.from({ length: sessions }, (_, i) => ({ id: `${id}-${i}`, agentCount })),
});

describe('layoutPicture', () => {
  it('seats the leads first and gives every actor a walkable desk', () => {
    const layout = layoutPicture([project('a', 1, 2), project('b', 1, 1)], picture);
    expect(layout.desks).toHaveLength(5);
    expect(layout.desks.slice(0, 2).map((d) => d.tile)).toEqual([
      { x: 4, y: 4 },
      { x: 10, y: 4 },
    ]);
    const tiles = layout.desks.map((d) => `${d.tile.x},${d.tile.y}`);
    expect(new Set(tiles).size).toBe(5);
    for (const { tile } of layout.desks) expect(layout.collision[tile.y]?.[tile.x]).toBe(false);
  });

  it('works with no projects and with more actors than spots', () => {
    expect(layoutPicture([], picture).desks).toEqual([]);
    const crowd = layoutPicture([project('a', 1, 200)], picture);
    expect(crowd.desks).toHaveLength(201);
  });
});

describe('skins/gorsel-lab', () => {
  it('every seat and point can be reached from the entrance', () => {
    const source = readFileSync(
      new URL('../../../skins/uret-gorsel-lab.mjs', import.meta.url),
      'utf8',
    );
    const body = source.slice(
      source.indexOf('manifest.picture = {') + 'manifest.picture = '.length,
      source.indexOf('};', source.indexOf('manifest.picture = {')) + 1,
    );
    const lab = PictureSchema.parse(new Function(`return ${body}`)());
    const layout = layoutPicture([project('a', 4, 12)], lab);
    const from = { x: lab.entrance[0], y: lab.entrance[1] };
    const points = [lab.spawn, lab.trophies, lab.window].map(([x, y]) => ({ x, y }));
    for (const to of [...points, ...layout.desks.map((d) => d.tile)]) {
      expect(layout.collision[to.y]?.[to.x], `${to.x},${to.y}`).toBe(false);
      expect(findPath(layout.collision, from, to), `${to.x},${to.y}`).toBeTruthy();
    }
  });
});
