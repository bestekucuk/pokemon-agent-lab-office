import { describe, expect, it } from 'vitest';
import { arrangeTags, TAG_SHIFT_MAX, type TagBox } from '../src/ui/tagLayout';

const tag = (id: string, x: number, y: number, over: Partial<TagBox> = {}): TagBox => ({
  id,
  x,
  y,
  w: 40,
  h: 11,
  priority: 1,
  keep: false,
  ...over,
});
const overlap = (a: TagBox, b: TagBox) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('arrangeTags', () => {
  it('leaves tags alone that do not touch', () => {
    const shifts = arrangeTags([tag('a', 0, 0), tag('b', 60, 0)]);
    expect([...shifts]).toEqual([
      ['a', 0],
      ['b', 0],
    ]);
  });

  it('moves the less important one down, just enough', () => {
    const shifts = arrangeTags([tag('a', 0, 0), tag('b', 20, 4, { priority: 2 })]);
    expect(shifts.get('b')).toBe(0);
    expect(shifts.get('a')).toBe(16);
  });

  it('hides what has no room, but never a tag that must stay', () => {
    const crowd = Array.from({ length: 6 }, (_, i) => tag(`t${i}`, i, 0));
    const shifts = arrangeTags([...crowd, tag('z', 0, 0, { keep: true })]);
    expect(shifts.size).toBeLessThan(7);
    expect(shifts.has('z')).toBe(true);
    for (const shift of shifts.values()) expect(shift).toBeLessThanOrEqual(TAG_SHIFT_MAX);
  });

  it('stays clear of fixed boxes and gives the same answer in any order', () => {
    const fixed = [{ x: 0, y: 0, w: 30, h: 11 }];
    const tags = [tag('a', 0, 0), tag('b', 10, 3), tag('c', 100, 3)];
    const shifts = arrangeTags(tags, fixed);
    expect(new Map(arrangeTags([...tags].reverse(), fixed))).toEqual(shifts);
    const shown = tags
      .filter((t) => shifts.has(t.id))
      .map((t) => ({ ...t, y: t.y + (shifts.get(t.id) ?? 0) }));
    for (const a of shown) for (const b of shown) if (a !== b) expect(overlap(a, b)).toBe(false);
  });
});
