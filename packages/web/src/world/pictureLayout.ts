import type { Picture } from '../skin/schema';
import {
  ACCENTS,
  type BuildingLayout,
  type Desk,
  hashString,
  type LayoutProjectInput,
  type Rect,
  type Tile,
} from './roomLayout';

const blank = (w: number, h: number): null[][] =>
  Array.from({ length: h }, () => Array.from({ length: w }, () => null));

/**
 * Layout of a skin whose office is one finished picture: every project shares that single room and
 * the furniture is only a collision mask. Tech Leads take the `seats` in order, then the
 * subagents; once the seats are gone they stand on free floor tiles. Pure and deterministic.
 */
export function layoutPicture(
  projects: readonly LayoutProjectInput[],
  picture: Picture,
): BuildingLayout {
  const { width, height, seats, entrance } = picture;
  const collision = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => false),
  );
  for (const [x, y, w, h] of picture.blocked) {
    for (let j = y; j < Math.min(height, y + h); j += 1) {
      for (let i = x; i < Math.min(width, x + w); i += 1) (collision[j] as boolean[])[i] = true;
    }
  }
  const spots: Tile[] = seats.map(([x, y]) => ({ x, y }));
  // Standing room on the open floor, spaced so name tags do not pile up.
  for (let y = 7; y < height - 2; y += 4) {
    for (let x = 3; x < width - 2; x += 5) {
      const near = spots.some((s) => Math.abs(s.x - x) < 3 && Math.abs(s.y - y) < 3);
      if (!collision[y]?.[x] && !near) spots.push({ x, y });
    }
  }

  const ordered = [...projects].sort(
    (a, b) => a.firstSeen - b.firstSeen || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const desks: Desk[] = [];
  let next = 0;
  // More actors than spots: start over (they share a spot instead of vanishing).
  const take = (): Tile => ({ ...(spots[next++ % spots.length] ?? { x: 0, y: 0 }) });
  for (const project of ordered) {
    for (const session of project.sessions) {
      desks.push({
        id: `${project.id}:lead:${session.id}`,
        roomId: project.id,
        sessionId: session.id,
        tile: take(),
        facing: 'up',
      });
    }
  }
  const capacity = new Map<string, number>();
  for (const project of ordered) {
    const agents = project.sessions.reduce((sum, s) => sum + Math.max(0, s.agentCount), 0);
    capacity.set(project.id, agents);
    for (let n = 0; n < agents; n += 1) {
      desks.push({
        id: `${project.id}:cubicle:${n}`,
        roomId: project.id,
        tile: take(),
        facing: 'up',
      });
    }
  }

  const bounds: Rect = { x: 0, y: 0, w: width, h: height };
  const door = { x: entrance[0], y: entrance[1] };
  return {
    width,
    height,
    layers: {
      floor: blank(width, height),
      walls: blank(width, height),
      furniture: blank(width, height),
    },
    props: [],
    collision,
    rooms: ordered.map((project) => ({
      id: project.id,
      name: project.name,
      bounds,
      chunks: [],
      accent: ACCENTS[hashString(project.id) % ACCENTS.length] ?? 0xffffff,
      cubicleCapacity: capacity.get(project.id) ?? 0,
    })),
    doors: ordered.map((project) => ({
      roomId: project.id,
      tile: door,
      outside: { x: door.x, y: door.y + 1 },
    })),
    desks,
    pois: [
      { type: 'hall-of-fame', tile: { x: picture.trophies[0], y: picture.trophies[1] } },
      ...ordered.map((project) => ({
        type: 'window' as const,
        tile: { x: picture.window[0], y: picture.window[1] },
        roomId: project.id,
      })),
    ],
    roomBounds: Object.fromEntries(ordered.map((project) => [project.id, bounds])),
    signs: [],
    zones: [],
    lobby: bounds,
    spawn: { x: picture.spawn[0], y: picture.spawn[1] },
  };
}
