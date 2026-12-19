import type Phaser from 'phaser';

const FLASH_DEPTH = 6.8;
const FLASH_MS = 380;

/** The short flash of light when a creature comes out of its ball, or goes back into it. */
export class GateEffects {
  constructor(private readonly scene: Phaser.Scene) {}

  flash(x: number, y: number): void {
    const glow = this.scene.add.circle(x, y, 10, 0xffffff, 1);
    const ring = this.scene.add.circle(x, y, 10).setStrokeStyle(2, 0xffe9a8, 1);
    const grow = (target: Phaser.GameObjects.Arc, scale: number) => {
      target.setDepth(FLASH_DEPTH).setScale(0.2);
      this.scene.tweens.add({
        targets: target,
        scale,
        alpha: 0,
        duration: FLASH_MS,
        ease: 'Quad.easeOut',
        onComplete: () => target.destroy(),
      });
    };
    grow(glow, 1.8);
    grow(ring, 2.8);
  }
}
