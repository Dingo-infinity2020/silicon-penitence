import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { proceduralAudio } from '../audio/ProceduralAudio';

export class CalibrationShrine {
  readonly sprite: Phaser.GameObjects.Sprite;
  private light: Phaser.GameObjects.PointLight;
  private lit = false;
  readonly x: number;
  readonly y: number;

  constructor(scene: Phaser.Scene, x: number, groundY: number) {
    this.x = x;
    this.y = groundY;
    this.light = scene.add
      .pointlight(x, groundY - 40, 0x8c4d19, 44, 0.055, 0.26)
      .setDepth(2);
    this.sprite = scene.add
      .sprite(x, groundY, 'shrine_idle')
      .setOrigin(0.5, 1)
      .setDepth(4);
  }

  isLit(): boolean {
    return this.lit;
  }

  isPlayerNear(px: number, py: number): boolean {
    return Math.abs(px - this.x) < 46 && Math.abs(py - this.y) < 52;
  }

  activate(scene: Phaser.Scene): void {
    this.lit = true;
    this.sprite.setTexture('shrine_lit');
    this.light.color.setFromRGB(
      Phaser.Display.Color.IntegerToRGB(0xa86824)
    );
    this.light.radius = 56;
    this.light.intensity = 0.095;
    proceduralAudio.playShrine();
    gameState.restAtShrine();
    GameEvents.emit(EVENT_NAMES.SHRINE_RESTED, { x: this.x, y: this.y });
    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '权重已重校准',
      subtitle: 'WEIGHTS RECALIBRATED · 试炼造物已重构',
      color: PALETTE_HEX.goldBright,
      durationMs: 2400,
    });

    // Ascending golden & cyan data motes
    for (let i = 0; i < 22; i++) {
      const mote = scene.add
        .image(
          this.x + Phaser.Math.Between(-26, 26),
          this.y - Phaser.Math.Between(6, 68),
          'pixel_dot'
        )
        .setTint(i % 3 === 0 ? PALETTE.cyanGlow : PALETTE.goldBright)
        .setDepth(15);
      scene.tweens.add({
        targets: mote,
        y: mote.y - Phaser.Math.Between(28, 60),
        alpha: 0,
        duration: Phaser.Math.Between(550, 980),
        ease: 'Cubic.easeOut',
        onComplete: () => mote.destroy(),
      });
    }
  }

  update(time: number): void {
    const base = this.lit ? 0.09 : 0.05;
    this.light.intensity = base + Math.sin(time * 0.0045) * 0.014;
  }
}
