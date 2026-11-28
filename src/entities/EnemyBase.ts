import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { gameState } from '../core/GameState';
import { spawnFloatingText } from '../ui/FloatingText';
import { CombatTarget } from './CombatTarget';

export interface EnemyAttackBox {
  rect: Phaser.Geom.Rectangle;
  damage: number;
  parryable: boolean;
  knockbackX: number;
}

export abstract class EnemyBase implements CombatTarget {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  protected scene: Phaser.Scene;
  readonly spawnX: number;
  readonly spawnY: number;
  protected readonly bodyW: number;
  protected readonly bodyH: number;

  maxHp: number;
  hp: number;
  alive = true;
  facing: -1 | 1 = -1;
  staggerRemainingMs = 0;
  private flashRemainingMs = 0;
  private hpBarBg: Phaser.GameObjects.Rectangle;
  private hpBarFill: Phaser.GameObjects.Rectangle;
  private execText: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture: string,
    maxHp: number,
    bodyW: number,
    bodyH: number
  ) {
    this.scene = scene;
    this.spawnX = x;
    this.spawnY = y;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.bodyW = bodyW;
    this.bodyH = bodyH;

    this.sprite = scene.physics.add
      .sprite(x, y, texture)
      .setDepth(6);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(bodyW, bodyH);
    body.setOffset(
      Math.floor((this.sprite.width - bodyW) / 2),
      this.sprite.height - bodyH
    );
    body.setCollideWorldBounds(true);

    this.hpBarBg = scene.add
      .rectangle(x, y - this.sprite.height / 2 - 6, 26, 3, PALETTE.voidBg)
      .setDepth(12);
    this.hpBarFill = scene.add
      .rectangle(x - 12, y - this.sprite.height / 2 - 6, 24, 1, PALETTE.crimsonBright)
      .setOrigin(0, 0.5)
      .setDepth(13);
    this.execText = scene.add
      .text(x, y - this.sprite.height / 2 - 15, '[E] 处决', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.goldBright,
        backgroundColor: '#0d0b0ecc',
        padding: { x: 2, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(14)
      .setVisible(false);
  }

  isStaggered(): boolean {
    return this.staggerRemainingMs > 0;
  }

  canBeExecuted(): boolean {
    if (!this.alive) return false;
    return (
      this.hp <= this.maxHp * 0.34 ||
      (this.isStaggered() && this.hp <= this.maxHp * 0.52)
    );
  }

  getHurtbox(): Phaser.Geom.Rectangle {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    return new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
  }

  /** Swaps animation texture while keeping the physics hitbox anchored to bottom-center. */
  protected setAnimTexture(key: string): void {
    if (this.sprite.texture.key === key) return;
    this.sprite.setTexture(key);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setOffset(
      Math.floor((this.sprite.width - this.bodyW) / 2),
      this.sprite.height - this.bodyH
    );
  }

  abstract getActiveAttack(): EnemyAttackBox | null;
  abstract onParried(): void;
  abstract updateAI(dtMs: number, playerX: number, playerY: number): void;
  abstract respawn(): void;

  step(dtMs: number, playerX: number, playerY: number): void {
    if (!this.alive) return;

    if (this.flashRemainingMs > 0) {
      this.flashRemainingMs -= dtMs;
      if (this.flashRemainingMs <= 0) {
        this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (this.staggerRemainingMs > 0) {
      this.staggerRemainingMs = Math.max(0, this.staggerRemainingMs - dtMs);
      if (this.flashRemainingMs <= 0) {
        if (this.staggerRemainingMs > 0) {
          this.sprite.setTint(PALETTE.goldBright).setTintMode(Phaser.TintModes.MULTIPLY);
        } else {
          this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }
    } else {
      this.updateAI(dtMs, playerX, playerY);
    }

    this.syncBars();
  }

  protected syncBars(): void {
    const visible = this.alive && this.hp < this.maxHp;
    this.hpBarBg.setVisible(visible);
    this.hpBarFill.setVisible(visible);
    const showExec = this.canBeExecuted();
    this.execText.setVisible(showExec);

    const bx = this.sprite.x;
    const by = this.sprite.y - this.sprite.height / 2 - 6;
    if (showExec) {
      this.execText.setPosition(bx, by - 9);
    }
    if (!visible) return;
    this.hpBarBg.setPosition(bx, by);
    this.hpBarFill.setPosition(bx - 12, by);
    this.hpBarFill.width = Math.max(1, Math.round((this.hp / this.maxHp) * 24));
    this.hpBarFill.setFillStyle(
      this.isStaggered() ? PALETTE.goldBright : PALETTE.crimsonBright
    );
  }

  takeDamage(amount: number, knockbackX: number, heavy = false): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.flashRemainingMs = 95;
    this.sprite.setTint(PALETTE.ivory).setTintMode(Phaser.TintModes.FILL);
    proceduralAudio.playHit(heavy);

    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(knockbackX);

    spawnFloatingText(
      this.scene,
      this.sprite.x,
      this.sprite.y - this.sprite.height / 2 - 12,
      heavy ? `${amount}!` : `${amount}`,
      heavy ? PALETTE_HEX.goldBright : PALETTE_HEX.ivory,
      heavy
    );
    this.spawnHitParticles(heavy ? 12 : 6, PALETTE.crimsonBright);

    if (this.hp <= 0) {
      this.die(false);
      return true;
    }
    return false;
  }

  forceExecute(): void {
    if (!this.alive) return;
    this.hp = 0;
    this.spawnHitParticles(26, PALETTE.goldBright);
    this.die(true);
  }

  protected spawnHitParticles(count: number, tint: number): void {
    if (this.scene.anims.exists('anim_hit_spark')) {
      const fx = this.scene.add
        .sprite(this.sprite.x, this.sprite.y - 4, 'vfx_hit_spark_0')
        .setDisplaySize(count >= 12 ? 32 : 24, count >= 12 ? 32 : 24)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(16)
        .play('anim_hit_spark');
      fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
    }
    for (let i = 0; i < count; i++) {
      const p = this.scene.add
        .image(
          this.sprite.x + Phaser.Math.Between(-8, 8),
          this.sprite.y + Phaser.Math.Between(-14, 8),
          'pixel_dot'
        )
        .setTint(i % 4 === 0 ? PALETTE.goldBright : tint)
        .setDepth(16);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-28, 28),
        y: p.y + Phaser.Math.Between(-26, 12),
        alpha: 0,
        duration: Phaser.Math.Between(220, 420),
        onComplete: () => p.destroy(),
      });
    }
  }

  protected die(byExecution: boolean): void {
    this.alive = false;
    if (byExecution) {
      gameState.recordExecution();
    } else {
      gameState.recordKill();
    }
    this.spawnHitParticles(20, PALETTE.goldBright);
    this.sprite.setVisible(false);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = false;
    this.hpBarBg.setVisible(false);
    this.hpBarFill.setVisible(false);
    this.execText.setVisible(false);
  }

  protected reviveBase(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.staggerRemainingMs = 0;
    this.flashRemainingMs = 0;
    this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    this.sprite.setVisible(true);
    this.sprite.setPosition(this.spawnX, this.spawnY);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    body.setVelocity(0, 0);
    this.syncBars();
  }
}
