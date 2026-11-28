import Phaser from 'phaser';
import { PALETTE } from '../config/constants';
import { gameState } from '../core/GameState';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { CombatTarget } from '../entities/CombatTarget';

interface WaveEntry {
  sprite: Phaser.GameObjects.Sprite;
  vx: number;
  ttlMs: number;
  damage: number;
  hitSet: Set<object>;
}

/**
 * Shared 3rd-hit / Riposte golden sword-wave projectile helper across all scenes.
 */
export class SwordWaveManager {
  private scene: Phaser.Scene;
  private waves: WaveEntry[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  spawn(x: number, y: number, dir: -1 | 1, damage: number): void {
    const useAnim = this.scene.anims.exists('anim_sword_wave');
    const sprite = this.scene.add
      .sprite(x, y, useAnim ? 'vfx_sword_wave_0' : 'sword_wave')
      .setFlipX(dir === -1)
      .setDepth(12);
    if (useAnim) {
      sprite
        .setDisplaySize(30, 34)
        .setTint(PALETTE.goldBright)
        .setBlendMode(Phaser.BlendModes.ADD)
        .play('anim_sword_wave');
    }
    this.waves.push({
      sprite,
      vx: dir * 235,
      ttlMs: 560,
      damage,
      hitSet: new Set<object>(),
    });
  }

  step(
    dtMs: number,
    targets: CombatTarget[],
    onHitOrb?: (waveRect: Phaser.Geom.Rectangle) => void
  ): void {
    const sec = dtMs / 1000;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.sprite.x += w.vx * sec;
      w.ttlMs -= dtMs;
      w.sprite.setAlpha(Math.min(1, w.ttlMs / 180));

      const rect = new Phaser.Geom.Rectangle(
        w.sprite.x - 9,
        w.sprite.y - 14,
        18,
        28
      );

      for (const t of targets) {
        if (!t.alive || w.hitSet.has(t)) continue;
        if (Phaser.Geom.Intersects.RectangleToRectangle(rect, t.getHurtbox())) {
          w.hitSet.add(t);
          t.takeDamage(w.damage, Math.sign(w.vx) * 65, true);
          gameState.addFervour(4);
          proceduralAudio.playHit(false);
          const spark = this.scene.add
            .image(w.sprite.x, w.sprite.y, 'pixel_dot')
            .setTint(PALETTE.goldBright)
            .setDepth(15);
          this.scene.tweens.add({
            targets: spark,
            alpha: 0,
            y: spark.y - 14,
            duration: 220,
            onComplete: () => spark.destroy(),
          });
        }
      }

      onHitOrb?.(rect);

      if (w.ttlMs <= 0) {
        w.sprite.destroy();
        this.waves.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const w of this.waves) w.sprite.destroy();
    this.waves.length = 0;
  }
}
