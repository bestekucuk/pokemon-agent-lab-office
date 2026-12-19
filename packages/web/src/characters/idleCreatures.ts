import type Phaser from 'phaser';
import { t } from '../i18n/i18n';
import { SKIN_KEYS } from '../skin';
import { NameTag } from '../ui/nameTag';
import type { Tile } from '../world/roomLayout';
import { SHADOW_KEY } from '../world/rugs';
import { ACTOR_BODY, type CreatureHome } from './actors';

const TILE = 16;
const SPRITE_DEPTH = 4;
const TAG_DEPTH = 7;
/** Waiting creatures are paler than working ones. */
const IDLE_ALPHA = 0.72;
const IDLE_COLOR = 0x7b869c;

interface Resting {
  home: CreatureHome;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  tag: NameTag;
}

export interface IdleView {
  /** Sprites whose creature is at work right now. */
  away: ReadonlySet<string>;
  tagsVisible: boolean;
  focus: Tile | undefined;
  pointer: { x: number; y: number } | undefined;
}

/**
 * The creatures no subagent is using, waiting next to the table. They are decoration, not actors:
 * they are never counted as agents and never block a tile.
 */
export class IdleCreatures {
  private resting: Resting[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly smallFont: boolean,
  ) {}

  homeOf(sprite: string): Tile | undefined {
    return this.resting.find((r) => r.home.sprite === sprite)?.home.tile;
  }

  setHomes(homes: CreatureHome[]): void {
    this.destroy();
    this.resting = homes.map((home) => {
      const x = home.tile.x * TILE + TILE / 2;
      const y = home.tile.y * TILE + TILE;
      const sprite = this.scene.add
        .sprite(x, y, SKIN_KEYS.actor(home.sprite), 0)
        .setOrigin(0.5, ACTOR_BODY.creature.feet)
        .setDepth(SPRITE_DEPTH + y / 10_000)
        .setAlpha(IDLE_ALPHA)
        .play({ key: `${home.sprite}-idle`, repeat: -1 });
      // They must not all breathe at once.
      if (sprite.anims.getTotalFrames() > 1) sprite.anims.setProgress(Math.random());
      const shadow = this.scene.add
        .image(x, y - 1, SHADOW_KEY)
        .setDepth(SPRITE_DEPTH - 0.5 + y / 10_000)
        .setScale(ACTOR_BODY.creature.shadow)
        .setAlpha(IDLE_ALPHA);
      return { home, sprite, shadow, tag: new NameTag(this.scene, this.smallFont) };
    });
  }

  update({ away, tagsVisible, focus, pointer }: IdleView): void {
    for (const { home, sprite, shadow, tag } of this.resting) {
      const visible = !away.has(home.sprite);
      sprite.setVisible(visible);
      shadow.setVisible(visible);
      const near =
        (focus !== undefined &&
          Math.abs(home.tile.x - focus.x) + Math.abs(home.tile.y - focus.y) <= 2) ||
        (pointer !== undefined && sprite.getBounds().contains(pointer.x, pointer.y));
      tag.set({
        profession: 'support',
        name: near ? home.name : t('character.idle'),
        detail: '',
        status: 'idle',
        color: IDLE_COLOR,
        nameOnly: true,
      });
      tag.setVisible(visible && tagsVisible);
      tag.place(sprite.x, sprite.y + 3 + tag.tagHeight, TAG_DEPTH, near ? 1 : 0.85);
    }
  }

  /** Tags of the waiting creatures, by sprite. */
  tags(): { id: string; tag: NameTag }[] {
    return this.resting.map(({ home, tag }) => ({ id: `idle:${home.sprite}`, tag }));
  }

  /** The waiting creature under a world point. */
  atPoint(x: number, y: number): CreatureHome | undefined {
    return this.resting.find((r) => r.sprite.visible && r.sprite.getBounds().contains(x, y))?.home;
  }

  /** What is on screen, for the debug state. */
  visible(): { sprite: string; tile: Tile }[] {
    return this.resting
      .filter((r) => r.sprite.visible)
      .map((r) => ({ sprite: r.home.sprite, tile: r.home.tile }));
  }

  destroy(): void {
    for (const r of this.resting) {
      r.sprite.destroy();
      r.shadow.destroy();
      r.tag.destroy();
    }
    this.resting = [];
  }
}
