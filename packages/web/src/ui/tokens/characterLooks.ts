import type Phaser from 'phaser';
import { type Actors, spriteForAgent } from '../../characters/actors';
import { t } from '../../i18n/i18n';
import { REGISTRY_SKIN } from '../../scenes/BootScene';
import type { OfficeScene } from '../../scenes/OfficeScene';
import type { LoadedSkin } from '../../skin/loader';
import type { CharacterLook } from './tokenBoard';

/** Names and portraits for the token board: what is on screen first, else the skin's own rules. */
export function characterLooks(getGame: () => Phaser.Game) {
  const skin = () => getGame().registry.get(REGISTRY_SKIN) as LoadedSkin | undefined;
  const urlOf = (sprite: string): string | undefined => {
    const loaded = skin();
    return loaded?.actors && `${loaded.baseUrl}${loaded.actors.folder}/${sprite}.png`;
  };
  const creatureName = (actors: Actors | undefined, sprite: string): string =>
    actors?.homes?.find((home) => home.sprite === sprite)?.name ?? t('tokens.subagents');

  const creature = (sprite: string): CharacterLook => {
    const url = urlOf(sprite);
    return {
      name: creatureName(skin()?.actors, sprite),
      ...(url ? { portrait: { url, kind: 'creature' as const } } : {}),
    };
  };

  /** `agentType` undefined: a main agent. */
  const of = (id: string | undefined, agentType: string | undefined): CharacterLook => {
    const actors = skin()?.actors;
    const scene = getGame().scene.getScene('OfficeScene') as OfficeScene | null;
    const onScreen = id === undefined ? undefined : scene?.characterLook(id);
    if (agentType !== undefined) {
      if (!actors) return { name: t('tokens.field.job') };
      return creature(onScreen?.sprite ?? spriteForAgent(actors, agentType));
    }
    const first = actors?.leads[0];
    const sprite = onScreen?.sprite ?? first?.sprite;
    const url = sprite && urlOf(sprite);
    return {
      name: onScreen?.name ?? first?.name ?? t('tokens.mainAgent'),
      ...(url ? { portrait: { url, kind: 'human' as const } } : {}),
    };
  };

  return { of, creature };
}
