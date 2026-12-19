import { z } from 'zod';
import type { Direction } from '../skin/schema';
import type { Tile } from '../world/roomLayout';
import type { CharacterAnimation } from './characterFactory';

/** Who is drawn with which ready-made sprite sheet (a skin's `actors.json`). Pure, no Phaser. */

const TILE = 16;
/** Pixels of the skin's picture per world pixel. */
export const PICTURE_SCALE = 2;
const SpriteName = z.string().regex(/^[a-z0-9-]+$/);

export const ActorsSchema = z.looseObject({
  /** Folder of the Aseprite sheets (`<sprite>.png` and `<sprite>.json`), inside the skin. */
  folder: z.string().regex(/^[\w-]+(\/[\w-]+)*$/),
  /** The user's own character. */
  player: SpriteName,
  /** Looks of the main sessions, handed out in this order. */
  leads: z.array(z.looseObject({ sprite: SpriteName, name: z.string().min(1) })).min(1),
  /** Creature of each subagent type; the first rule naming the type, or a word of it, wins. */
  agents: z.array(z.looseObject({ sprite: SpriteName, types: z.array(z.string().min(1)) })),
  /** Creature of every other subagent. */
  fallback: SpriteName,
  /** Where creatures appear and vanish, in pixels of the skin's picture. */
  gates: z.array(z.tuple([z.number(), z.number()])).min(1),
  /** Where each creature waits while no subagent uses it, in pixels of the picture. */
  homes: z
    .array(
      z.looseObject({
        sprite: SpriteName,
        name: z.string().min(1),
        at: z.tuple([z.number(), z.number()]),
      }),
    )
    .optional(),
});
export type Actors = z.infer<typeof ActorsSchema>;

export type ActorKind = 'human' | 'creature';

/**
 * Measures of the sheets, in world pixels: where the feet are inside the frame (0..1 from its top),
 * how high the head is above them, and the size of the contact shadow.
 */
export const ACTOR_BODY: Record<ActorKind, { feet: number; head: number; shadow: number }> = {
  human: { feet: 60 / 64, head: 43, shadow: 1.5 },
  creature: { feet: 30 / 32, head: 18, shadow: 1 },
};

export function parseActors(input: unknown): Actors | undefined {
  const parsed = ActorsSchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

/** Every sheet the actors need, once each. */
export function spriteKeys(actors: Actors): string[] {
  return [
    ...new Set([
      actors.player,
      ...actors.leads.map((lead) => lead.sprite),
      ...actors.agents.map((rule) => rule.sprite),
      actors.fallback,
      ...(actors.homes ?? []).map((home) => home.sprite),
    ]),
  ];
}

export function spriteForAgent(actors: Actors, agentType: string): string {
  const type = agentType.trim().toLowerCase();
  const words = new Set(type.split(/[^a-z0-9]+/));
  const exact = actors.agents.find((rule) => rule.types.some((t) => t.toLowerCase() === type));
  const byWord = actors.agents.find((rule) => rule.types.some((t) => words.has(t.toLowerCase())));
  return (exact ?? byWord)?.sprite ?? actors.fallback;
}

/** The smallest positive number not in `taken`. */
export function lowestFree(taken: Iterable<number>): number {
  const used = new Set(taken);
  let n = 1;
  while (used.has(n)) n += 1;
  return n;
}

/** Stable look of every main session: distinct while there are looks left, then numbered. */
export class LeadSprites {
  private readonly slots = new Map<string, number>();

  constructor(private readonly actors: Actors) {}

  get(id: string): { sprite: string; name: string } {
    let slot = this.slots.get(id);
    if (slot === undefined) {
      slot = lowestFree(this.slots.values());
      this.slots.set(id, slot);
    }
    const { leads } = this.actors;
    const lead = leads[(slot - 1) % leads.length] as Actors['leads'][number];
    const round = Math.floor((slot - 1) / leads.length) + 1;
    return { sprite: lead.sprite, name: round > 1 ? `${lead.name} ${round}` : lead.name };
  }

  release(id: string): void {
    this.slots.delete(id);
  }
}

/** Aseprite tag that shows a character animation, and whether the art must be mirrored. */
export function actorAnimation(
  sprite: string,
  kind: ActorKind,
  animation: CharacterAnimation,
): { key: string; flip: boolean } {
  const direction = /^(?:walk|idle)-(down|left|right|up)$/.exec(animation)?.[1] as
    | Direction
    | undefined;
  const walking = animation.startsWith('walk-');
  const tag = (name: string, flip = false) => ({ key: `${sprite}-${name}`, flip });
  if (kind === 'creature') {
    if (animation === 'celebrate') return tag('cheer');
    if (!walking) return tag('idle');
    if (direction === 'left' || direction === 'right') return tag('hop-side', direction === 'left');
    return tag('hop');
  }
  if (direction) return tag(animation);
  if (animation === 'sit-type') return tag('type');
  // Seated and still: the back to the viewer, looking at the desk.
  return tag(animation === 'celebrate' || animation === 'phone' ? 'idle-down' : 'idle-up');
}

/** First walkable tile at or below a world point (the floor in front of the table). */
export function gateTile(
  point: { x: number; y: number },
  collision: readonly (readonly boolean[])[],
): Tile | undefined {
  const x = Math.floor(point.x / TILE);
  for (let y = Math.max(0, Math.floor(point.y / TILE)); y < collision.length; y += 1) {
    if (collision[y]?.[x] === false) return { x, y };
  }
  return undefined;
}

/** The floor tile where a creature waits for work. */
export interface CreatureHome {
  sprite: string;
  name: string;
  tile: Tile;
}

/** One home per creature: the first one listed wins, and one with no floor under it is dropped. */
export function creatureHomes(
  actors: Actors,
  collision: readonly (readonly boolean[])[],
): CreatureHome[] {
  const homes = new Map<string, CreatureHome>();
  for (const { sprite, name, at } of actors.homes ?? []) {
    if (homes.has(sprite)) continue;
    const tile = gateTile({ x: at[0] / PICTURE_SCALE, y: at[1] / PICTURE_SCALE }, collision);
    if (tile) homes.set(sprite, { sprite, name, tile });
  }
  return [...homes.values()];
}
