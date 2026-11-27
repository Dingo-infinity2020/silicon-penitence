import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { gameState } from '../core/GameState';
import { spawnFloatingText } from '../ui/FloatingText';

/**
 * Consecrated Bronze Data-Urn / Server Censer destructible by Hero slashes or Prayer.
 * Drops golden Fervour & a tiny ember heal burst; restored upon Shrine calibration.
 */
export class BreakableProp {
  readonly sprite: Phaser.GameObjects.Image;
  private light: Phaser.GameObjects.PointLight;
  intact = true;
  readonly x: number;
  readonly groundY: number;

  constructor(scene: Phaser.Scene, x: number, groundY: number) {
    this.x = x;
    this.groundY = groundY;
    this.light = scene.add
      .pointlight(x, groundY - 12, PALETTE.gold, 26, 0.05, 0.25)
      .setDepth(3);
    this.sprite = scene.add
      .image(x, groundY, 'breakable_urn')
      .setOrigin(0.5, 1)
      .setDepth(5);
  }

  getHitbox(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.x - 10, this.groundY - 26, 20, 26);
  }

  smash(scene: Phaser.Scene): void {
    if (!this.intact) return;
    this.intact = false;
    this.sprite.setTexture('breakable_urn_broken');
    this.light.setVisible(false);
    proceduralAudio.playHit(false);

    gameState.addFervour(10);
    gameState.healDirect(4);
    spawnFloatingText(scene, this.x, this.groundY - 26, '+10 算力', PALETTE_HEX.goldBright);

    for (let i = 0; i < 10; i++) {
      const p = scene.add
        .image(this.x + Phaser.Math.Between(-5, 5), this.groundY - 10, 'pixel_dot')
        .setTint(i % 2 === 0 ? PALETTE.goldBright : PALETTE.bronze)
        .setDepth(14);
      scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-20, 20),
        y: p.y + Phaser.Math.Between(-22, 4),
        alpha: 0,
        duration: Phaser.Math.Between(220, 420),
        onComplete: () => p.destroy(),
      });
    }
  }

  respawn(): void {
    this.intact = true;
    this.sprite.setTexture('breakable_urn');
    this.light.setVisible(true);
  }
}
