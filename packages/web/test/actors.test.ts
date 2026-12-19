import { describe, expect, it } from 'vitest';
import {
  type Actors,
  actorAnimation,
  creatureHomes,
  gateTile,
  LeadSprites,
  lowestFree,
  parseActors,
  spriteForAgent,
  spriteKeys,
} from '../src/characters/actors';

const actors = parseActors({
  folder: 'sprites',
  player: 'researcher',
  leads: [
    { sprite: 'professor', name: 'Profesör' },
    { sprite: 'reviewer', name: 'İnceleyen' },
  ],
  agents: [
    { sprite: 'axolotl', types: ['test', 'tester', 'qa'] },
    { sprite: 'sproutbun', types: ['explore', 'plan', 'guide'] },
    { sprite: 'emberhog', types: ['code', 'implementation'] },
    { sprite: 'sparkfox', types: ['general-purpose'] },
  ],
  fallback: 'sparkfox',
  gates: [[918, 297]],
  somethingNew: true,
}) as Actors;

describe('parseActors', () => {
  it('rejects bad input without throwing', () => {
    expect(parseActors({ leads: [] })).toBeUndefined();
    expect(parseActors(null)).toBeUndefined();
  });
  it('lists every sheet once', () => {
    expect(spriteKeys(actors).sort()).toEqual(
      [
        'axolotl',
        'emberhog',
        'professor',
        'researcher',
        'reviewer',
        'sparkfox',
        'sproutbun',
      ].sort(),
    );
  });
});

describe('spriteForAgent', () => {
  it.each([
    ['general-purpose', 'sparkfox'],
    ['Explore', 'sproutbun'],
    ['Plan', 'sproutbun'],
    ['qa-tester', 'axolotl'],
    ['code-reviewer', 'emberhog'],
    ['claude-code-guide', 'sproutbun'],
    ['my-plugin:implementation', 'emberhog'],
    ['something-else', 'sparkfox'],
    ['', 'sparkfox'],
  ])('%s -> %s', (type, sprite) => {
    expect(spriteForAgent(actors, type)).toBe(sprite);
  });
});

describe('LeadSprites', () => {
  it('gives each lead its own look and reuses the first one that is free', () => {
    const leads = new LeadSprites(actors);
    expect(leads.get('a')).toEqual({ sprite: 'professor', name: 'Profesör' });
    expect(leads.get('b').sprite).toBe('reviewer');
    leads.release('a');
    expect(leads.get('c').sprite).toBe('professor');
    expect(leads.get('b').sprite).toBe('reviewer');
  });
  it('numbers the names once every look is taken', () => {
    const leads = new LeadSprites(actors);
    for (const id of ['a', 'b']) leads.get(id);
    expect(leads.get('c')).toEqual({ sprite: 'professor', name: 'Profesör 2' });
  });
});

describe('lowestFree', () => {
  it('fills gaps', () => {
    expect(lowestFree([])).toBe(1);
    expect(lowestFree([1, 3])).toBe(2);
  });
});

describe('actorAnimation', () => {
  it('maps a human to its direction and typing tags', () => {
    expect(actorAnimation('professor', 'human', 'walk-left')).toEqual({
      key: 'professor-walk-left',
      flip: false,
    });
    expect(actorAnimation('professor', 'human', 'sit-type').key).toBe('professor-type');
    expect(actorAnimation('professor', 'human', 'sit').key).toBe('professor-idle-up');
  });
  it('makes a creature hop, and cheer when it is done', () => {
    expect(actorAnimation('axolotl', 'creature', 'walk-up').key).toBe('axolotl-hop');
    const left = actorAnimation('axolotl', 'creature', 'walk-left');
    const right = actorAnimation('axolotl', 'creature', 'walk-right');
    expect([left.key, right.key]).toEqual(['axolotl-hop-side', 'axolotl-hop-side']);
    expect(left.flip).not.toBe(right.flip);
    expect(actorAnimation('axolotl', 'creature', 'celebrate').key).toBe('axolotl-cheer');
    expect(actorAnimation('axolotl', 'creature', 'sit').key).toBe('axolotl-idle');
  });
});

describe('gateTile', () => {
  it('is the first free floor tile below the point', () => {
    const collision = [[true], [true], [true], [false]];
    expect(gateTile({ x: 8, y: 20 }, collision)).toEqual({ x: 0, y: 3 });
  });
});

describe('creatureHomes', () => {
  const floor = [
    [true, true, true],
    [false, false, true],
  ];
  const withHomes = (homes: unknown) => parseActors({ ...actors, homes }) as Actors;

  it('puts each creature on the floor once, and drops one with no floor', () => {
    const homes = creatureHomes(
      withHomes([
        { sprite: 'sparkfox', name: 'Kıvılcım Tilki', at: [2, 2] },
        { sprite: 'sparkfox', name: 'again', at: [34, 2] },
        { sprite: 'axolotl', name: 'Aksolotl', at: [34, 2] },
        { sprite: 'emberhog', name: 'Kor Kirpi', at: [66, 2] },
      ]),
      floor,
    );
    expect(homes).toEqual([
      { sprite: 'sparkfox', name: 'Kıvılcım Tilki', tile: { x: 0, y: 1 } },
      { sprite: 'axolotl', name: 'Aksolotl', tile: { x: 1, y: 1 } },
    ]);
  });
  it('is empty for a skin without homes', () => {
    expect(creatureHomes(actors, floor)).toEqual([]);
  });
});
