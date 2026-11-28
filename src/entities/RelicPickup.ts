import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { proceduralAudio } from '../audio/ProceduralAudio';

export type RelicKind = 'thorn_core' | 'double_jump' | 'chalice' | 'rosary' | 'bell_seal';

const RELIC_META: Record<
  RelicKind,
  {
    texture: string;
    displaySize?: number;
    glowColor: number;
    title: string;
    subtitle: string;
  }
> = {
  thorn_core: {
    texture: 'art_chip_reliquary',
    displaySize: 26,
    glowColor: PALETTE.gold,
    title: '圣骸磁芯已获 · THORN-SINK CORE',
    subtitle: '剑伤 +25% · 算力上限 120 · 解锁三段剑气波',
  },
  double_jump: {
    texture: 'relic_double_jump',
    displaySize: 26,
    glowColor: PALETTE.cyanGlow,
    title: '梯度双跃磁芯 · GRADIENT WINGS',
    subtitle: '解锁【二段跳】· 可返回外廊探寻高层圣龛',
  },
  chalice: {
    texture: 'relic_chalice',
    displaySize: 26,
    glowColor: PALETTE.goldBright,
    title: '原初权重圣杯 · FIRST CHALICE',
    subtitle: '生命/圣油瓶上限提升 · 剑伤额外 +20%',
  },
  rosary: {
    texture: 'relic_rosary',
    displaySize: 26,
    glowColor: PALETTE.crimsonBright,
    title: '过拟合念珠 · ROSARY OF OVERFIT',
    subtitle: '弹反窗口延长 · 每次成功弹反恢复 +8 生命',
  },
  bell_seal: {
    texture: 'relic_bell_seal',
    displaySize: 26,
    glowColor: PALETTE.goldBright,
    title: '钟楼余烬印记 · EMBER BELL SEAL',
    subtitle: '祷文雷柱伤害 +35% · 重剑三段可震碎铁盾防线',
  },
};

export class RelicPickup {
  private sprite: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.PointLight;
  private collected = false;
  readonly kind: RelicKind;
  readonly x: number;
  readonly y: number;

  constructor(scene: Phaser.Scene, x: number, y: number, kind: RelicKind = 'thorn_core') {
    this.x = x;
    this.y = y;
    this.kind = kind;
    const meta = RELIC_META[kind];

    this.collected = this.isAlreadyCollected();

    this.glow = scene.add
      .pointlight(x, y, meta.glowColor, 44, 0.08, 0.25)
      .setDepth(6);
    this.sprite = scene.add
      .image(x, y, meta.texture)
      .setDepth(7);
    if (meta.displaySize) {
      this.sprite.setDisplaySize(meta.displaySize, meta.displaySize);
    }

    if (this.collected) {
      this.sprite.setVisible(false);
      this.glow.setVisible(false);
    }
  }

  private isAlreadyCollected(): boolean {
    if (this.kind === 'thorn_core') return gameState.hasRelic;
    if (this.kind === 'double_jump') return gameState.hasDoubleJump;
    if (this.kind === 'chalice') return gameState.hasChalice;
    if (this.kind === 'rosary') return gameState.hasRosary;
    return gameState.hasBellSeal;
  }

  update(time: number, scene: Phaser.Scene, playerX: number, playerY: number): void {
    if (this.collected) return;

    this.sprite.y = this.y + Math.sin(time * 0.004) * 3;
    this.glow.y = this.sprite.y;

    if (Math.abs(playerX - this.x) < 24 && Math.abs(playerY - this.y) < 30) {
      this.collected = true;
      this.sprite.setVisible(false);
      this.glow.setVisible(false);
      if (this.kind === 'thorn_core') gameState.collectRelic();
      else if (this.kind === 'double_jump') gameState.unlockDoubleJump();
      else if (this.kind === 'chalice') gameState.collectChalice();
      else if (this.kind === 'rosary') gameState.collectRosary();
      else gameState.collectBellSeal();

      proceduralAudio.playRelicPickup();

      const burstColor = RELIC_META[this.kind].glowColor;
      for (let i = 0; i < 22; i++) {
        const p = scene.add
          .image(this.x, this.y, 'pixel_dot')
          .setTint(i % 3 === 0 ? burstColor : PALETTE.goldBright)
          .setDepth(16);
        scene.tweens.add({
          targets: p,
          x: p.x + Phaser.Math.Between(-34, 34),
          y: p.y + Phaser.Math.Between(-34, 22),
          alpha: 0,
          duration: Phaser.Math.Between(320, 640),
          onComplete: () => p.destroy(),
        });
      }

      const meta = RELIC_META[this.kind];
      GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
        title: meta.title,
        subtitle: meta.subtitle,
        color: PALETTE_HEX.goldBright,
        durationMs: 3200,
      });
    }
  }
}
