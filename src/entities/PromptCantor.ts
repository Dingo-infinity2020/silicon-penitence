import Phaser from 'phaser';
import { PALETTE } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { EnemyAttackBox, EnemyBase } from './EnemyBase';

export interface CantorProjectile {
  sprite: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  ttlMs: number;
  damage: number;
}

/**
 * Levitating CRT-headed inquisitor ('art_cantor') firing slash-destroyable error orbs.
 */
export class PromptCantor extends EnemyBase {
  private aiTimerMs = 0;
  private casting = false;
  private bobPhase = Math.random() * Math.PI * 2;
  private castGlow: Phaser.GameObjects.Arc;
  readonly projectiles: CantorProjectile[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'art_cantor', 55, 22, 46);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    this.castGlow = scene.add
      .circle(x, y - 16, 8, PALETTE.oracleRed, 0)
      .setDepth(13);
  }

  onParried(): void {
    this.staggerRemainingMs = 900;
    this.castGlow.setAlpha(0);
  }

  getActiveAttack(): EnemyAttackBox | null {
    return null;
  }

  updateAI(dtMs: number, playerX: number, playerY: number): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    this.bobPhase += dtMs * 0.004;
    this.aiTimerMs += dtMs;

    const dx = playerX - this.sprite.x;
    const dist = Math.abs(dx);
    this.facing = dx >= 0 ? 1 : -1;
    this.sprite.setFlipX(this.facing === 1);

    const targetY = this.spawnY + Math.sin(this.bobPhase) * 8;
    body.setVelocityY((targetY - this.sprite.y) * 4);

    if (dist < 260) {
      if (dist < 95) {
        body.setVelocityX(-this.facing * 42);
      } else if (dist > 165) {
        body.setVelocityX(this.facing * 36);
      } else {
        body.setVelocityX(0);
      }

      if (!this.casting && this.aiTimerMs >= 1650) {
        this.casting = true;
        this.aiTimerMs = 0;
        this.setAnimTexture('cantor_cast');
        this.sprite.setScale(1.04, 0.97);
        proceduralAudio.playEnemyTelegraph(true);
      } else if (this.casting) {
        this.setAnimTexture('cantor_cast');
        const p = Math.sin((this.aiTimerMs / 420) * Math.PI);
        this.castGlow
          .setPosition(this.sprite.x + this.facing * 12, this.sprite.y - 14)
          .setAlpha(p * 0.75)
          .setRadius(5 + p * 6);
        if (this.aiTimerMs >= 420) {
          this.casting = false;
          this.aiTimerMs = 0;
          this.castGlow.setAlpha(0);
          this.setAnimTexture('art_cantor');
          this.sprite.setScale(1, 1);
          this.fireOrb(playerX, playerY);
        }
      } else {
        this.setAnimTexture(Math.floor(this.bobPhase * 1.4) % 2 === 0 ? 'art_cantor' : 'cantor_float_1');
      }
    } else {
      body.setVelocityX(0);
      this.casting = false;
      this.castGlow.setAlpha(0);
      this.setAnimTexture(Math.floor(this.bobPhase * 1.2) % 2 === 0 ? 'art_cantor' : 'cantor_float_1');
      this.sprite.setScale(1, 1);
    }
  }

  stepProjectiles(dtMs: number): void {
    const sec = dtMs / 1000;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const orb = this.projectiles[i];
      orb.sprite.x += orb.vx * sec;
      orb.sprite.y += orb.vy * sec;
      orb.sprite.angle += 240 * sec;
      orb.ttlMs -= dtMs;
      if (orb.ttlMs <= 0) {
        orb.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  destroyProjectile(index: number, slashedByPlayer = false): void {
    const orb = this.projectiles[index];
    if (!orb) return;
    for (let i = 0; i < 6; i++) {
      const p = this.scene.add
        .image(orb.sprite.x, orb.sprite.y, 'pixel_dot')
        .setTint(slashedByPlayer ? PALETTE.goldBright : PALETTE.oracleRed)
        .setDepth(16);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-20, 20),
        y: p.y + Phaser.Math.Between(-20, 20),
        alpha: 0,
        duration: 240,
        onComplete: () => p.destroy(),
      });
    }
    orb.sprite.destroy();
    this.projectiles.splice(index, 1);
  }

  private fireOrb(targetX: number, targetY: number): void {
    const startX = this.sprite.x + this.facing * 12;
    const startY = this.sprite.y - 6;
    const angle = Math.atan2(targetY - startY, targetX - startX);
    const speed = 135;
    const sprite = this.scene.add.sprite(startX, startY, 'error_orb').setDepth(9);
    this.projectiles.push({
      sprite,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      ttlMs: 2800,
      damage: 14,
    });
  }

  protected override die(byExecution: boolean): void {
    this.castGlow.setAlpha(0);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.destroyProjectile(i, false);
    }
    super.die(byExecution);
  }

  respawn(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.destroyProjectile(i, false);
    }
    this.reviveBase();
    this.setAnimTexture('art_cantor');
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    this.casting = false;
    this.aiTimerMs = 0;
    this.castGlow.setAlpha(0);
    this.sprite.setScale(1, 1);
  }
}
