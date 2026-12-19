/** Keeps name tags apart where characters crowd together. Pure: boxes in, shifts out. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TagBox extends Box {
  id: string;
  /** Higher ones keep their place; the others make room. Equal ones are ordered by id. */
  priority: number;
  /** Too important to be hidden, whatever the crowd. */
  keep: boolean;
}

/** Farthest a tag moves down before it is hidden instead (world pixels). */
export const TAG_SHIFT_MAX = 26;
const GAP = 1;

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;

/**
 * How far down each tag goes so that it covers no other one. A tag with no room near its character
 * is hidden (absent from the result): the mouse or the player next to it brings it back.
 */
export function arrangeTags(
  tags: readonly TagBox[],
  fixed: readonly Box[] = [],
): Map<string, number> {
  const placed: Box[] = [...fixed];
  const shifts = new Map<string, number>();
  const order = [...tags].sort(
    (a, b) => b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  for (const tag of order) {
    let y = tag.y;
    // Every obstacle is passed once at most, always downwards, so this ends.
    for (let hit = first(placed, { ...tag, y }); hit; hit = first(placed, { ...tag, y }))
      y = hit.y + hit.h + GAP;
    if (y - tag.y > TAG_SHIFT_MAX) {
      if (!tag.keep) continue;
      y = tag.y;
    }
    shifts.set(tag.id, y - tag.y);
    placed.push({ ...tag, y });
  }
  return shifts;
}

const first = (placed: readonly Box[], box: Box): Box | undefined =>
  placed.find((other) => overlaps(other, box));
