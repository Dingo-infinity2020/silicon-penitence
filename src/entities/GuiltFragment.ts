import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { proceduralAudio } from '../audio/ProceduralAudio';

/**
 * Physical Guilt Fragment dropped at the Penitent's safe death coordinate.
 * Seals part of the Fervour cap until reclaimed by [E] prayer, sword smash,
 * or cleansed at any Calibration Shrine.
 */
export class GuiltFragment {
  readonly sprite: Phaser.GameObjects.Image;
  private light: Phaser.GameObjects.PointLight;
  private active = true;
  readonly x: number;
  readonly baseY: number;

  static spawnForRoom(
    scene: Phaser.Scene,
    room: 'crypt' | 'nave' | 'belfry'
  ): GuiltFragment | null {
    const loc = gameState.guiltFragment;
    if (!loc || loc.room !== room) return null;
    return new GuiltFragment(scene, loc.x, loc.y);
  }

  constructor(scene: Phaser.Scene, x: number, groundY: number) {
    this.x = x;
    this.baseY = groundY;
    this.light = scene.add
      .pointlight(x, groundY - 22, PALETTE.cyanGlow, 46, 0.08, 0.24)
      .setDepth(5);
    this.sprite = scene.add
      .image(x, groundY, 'art_guilt_shard')
      .setOrigin(0.5, 1)
      .setDisplaySize(28, 28)
      .setDepth(7);
  }

  isActive(): boolean {
    return this.active;
  }

  isPlayerNear(px: number, py: number): boolean {
    if (!this.active) return false;
    return Math.abs(px - this.x) < 34 && Math.abs(py - this.baseY) < 42;
  }

  getHitbox(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.x - 12, this.baseY - 40, 24, 40);
  }

  update(time: number): void {
    if (!this.active) return;
    this.sprite.y = this.baseY - 2 + Math.sin(time * 0.0045) * 3;
    this.light.y = this.sprite.y - 20;
    this.light.intensity = 0.08 + Math.sin(time * 0.006) * 0.018;
  }

  reclaim(scene: Phaser.Scene): void {
    if (!this.active) return;
    this.active = false;
    gameState.reclaimGuilt();
    proceduralAudio.playRelicPickup();
    GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'reclaim' });

    for (let i = 0; i < 24; i++) {
      const p = scene.add
        .image(this.x, this.baseY - 18, 'pixel_dot')
        .setTint(i % 2 === 0 ? PALETTE.cyanGlow : PALETTE.goldBright)
        .setDepth(16);
      scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-36, 36),
        y: p.y + Phaser.Math.Between(-42, 14),
        alpha: 0,
        duration: Phaser.Math.Between(280, 560),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '罪孽已赎回 · GUILT RECLAIMED',
      subtitle: '算力封印解除 · 恢复 +25 生命与 +30 算力',
      color: PALETTE_HEX.cyanGlow,
      durationMs: 2200,
    });

    this.destroy();
  }

  destroy(): void {
    this.active = false;
    this.sprite.destroy();
    this.light.destroy();
  }
}
