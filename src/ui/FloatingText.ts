import Phaser from 'phaser';
import { PALETTE_HEX } from '../config/constants';

export function spawnFloatingText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: string = PALETTE_HEX.ivory,
  large = false
): void {
  const txt = scene.add
    .text(x + Phaser.Math.Between(-6, 6), y, text, {
      fontFamily: 'monospace',
      fontSize: large ? '11px' : '9px',
      color,
      stroke: '#0d0b0e',
      strokeThickness: 2,
    })
    .setOrigin(0.5)
    .setDepth(18);

  scene.tweens.add({
    targets: txt,
    y: y - (large ? 26 : 18),
    alpha: 0,
    duration: large ? 720 : 520,
    ease: 'Cubic.easeOut',
    onComplete: () => txt.destroy(),
  });
}
