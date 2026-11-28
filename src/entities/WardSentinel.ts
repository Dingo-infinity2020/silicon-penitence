import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { gameState } from '../core/GameState';
import { spawnFloatingText } from '../ui/FloatingText';
import { EnemyAttackBox, EnemyBase } from './EnemyBase';

type SentinelState = 'PATROL' | 'GUARD' | 'WINDUP' | 'BASH' | 'RECOVER';

/**
 * 4th enemy archetype: "The Ward Sentinel" (铁律盾卫).
 * Front bronze tower-shield blocks light front slashes, rewarding Slide-Through backstabs,
 * jump-overs, gold-flash Parries, or Bell-Seal Heavy Finisher guard-breaks.
 */
export class WardSentinel extends EnemyBase {
  private aiState: SentinelState = 'PATROL';
  private stateTimerMs = 0;
  private patrolOriginX: number;
  private currentUnblockable = false;
  private attackIndex = 0;
  private hitResolved = false;
  private lastPlayerX = 0;
  private telegraphIndicator: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'art_sentinel', 135, 26, 56);
    this.patrolOriginX = x;
    this.sprite.setFlipX(this.facing === -1);
    this.telegraphIndicator = scene.add
      .circle(x, y - 34, 6, PALETTE.goldBright, 0)
      .setDepth(14);
  }

  onParried(): void {
    this.aiState = 'RECOVER';
    this.stateTimerMs = 0;
    this.staggerRemainingMs = 1650;
    this.hitResolved = true;
    this.telegraphIndicator.setAlpha(0);
    this.sprite.setAngle(-this.facing * 9).setScale(1, 0.92);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(-this.facing * 75);
  }

  getActiveAttack(): EnemyAttackBox | null {
    if (!this.alive || this.aiState !== 'BASH' || this.hitResolved) {
      return null;
    }
    const reach = this.currentUnblockable ? 40 : 36;
    const rx = this.facing === 1 ? this.sprite.x + 2 : this.sprite.x - reach - 2;
    return {
      rect: new Phaser.Geom.Rectangle(rx, this.sprite.y - 20, reach, 46),
      damage: this.currentUnblockable ? 28 : 20,
      parryable: !this.currentUnblockable,
      knockbackX: this.facing * 165,
    };
  }

  markAttackResolved(): void {
    this.hitResolved = true;
  }

  override takeDamage(amount: number, knockbackX: number, heavy = false): boolean {
    if (!this.alive) return false;
    const hitFromFront =
      Math.abs(this.lastPlayerX - this.sprite.x) > 8 &&
      Math.sign(this.lastPlayerX - this.sprite.x) === this.facing;
    const guardBrokenBySeal = heavy && gameState.hasBellSeal;

    if (hitFromFront && !this.isStaggered() && this.aiState !== 'RECOVER' && !guardBrokenBySeal) {
      proceduralAudio.playParry();
      const body = this.sprite.body as Phaser.Physics.Arcade.Body;
      body.setVelocityX(-this.facing * 26);
      this.spawnHitParticles(9, PALETTE.goldBright);
      spawnFloatingText(
        this.scene,
        this.sprite.x + this.facing * 10,
        this.sprite.y - 34,
        '盾防! 滑铲绕背',
        PALETTE_HEX.cyanGlow
      );
      return false;
    }

    const finalDmg = !hitFromFront ? Math.round(amount * 1.2) : amount;
    return super.takeDamage(finalDmg, knockbackX * 0.6, heavy);
  }

  updateAI(dtMs: number, playerX: number, playerY: number): void {
    this.lastPlayerX = playerX;
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    const dx = playerX - this.sprite.x;
    const dy = Math.abs(playerY - this.sprite.y);
    const dist = Math.abs(dx);

    this.stateTimerMs += dtMs;

    switch (this.aiState) {
      case 'PATROL': {
        this.sprite.setAngle(0).setScale(1, 1);
        if (dist < 185 && dy < 72) {
          this.aiState = 'GUARD';
          this.stateTimerMs = 0;
          break;
        }
        const offset = this.sprite.x - this.patrolOriginX;
        if (offset > 44) this.facing = -1;
        if (offset < -44) this.facing = 1;
        body.setVelocityX(this.facing * 26);
        this.sprite.setFlipX(this.facing === -1);
        this.setAnimTexture(Math.floor(this.stateTimerMs / 240) % 2 === 0 ? 'art_sentinel' : 'sentinel_walk');
        break;
      }

      case 'GUARD': {
        this.sprite.setAngle(0).setScale(1, 1);
        // Turn slower when player slips behind so backstabs feel crisp and rewarding
        if (dist > 28 || this.stateTimerMs > 420) {
          this.facing = dx >= 0 ? 1 : -1;
          this.sprite.setFlipX(this.facing === -1);
        }
        if (dist > 235) {
          this.aiState = 'PATROL';
          this.stateTimerMs = 0;
          break;
        }
        if (dist <= 48 && dy < 54 && this.stateTimerMs >= 260) {
          this.facing = dx >= 0 ? 1 : -1;
          this.sprite.setFlipX(this.facing === -1);
          this.aiState = 'WINDUP';
          this.stateTimerMs = 0;
          this.hitResolved = false;
          this.attackIndex = (this.attackIndex + 1) % 3;
          this.currentUnblockable = this.attackIndex === 0;
          proceduralAudio.playEnemyTelegraph(this.currentUnblockable);
          body.setVelocityX(0);
          break;
        }
        body.setVelocityX(this.facing * 40);
        this.setAnimTexture(Math.floor(this.stateTimerMs / 170) % 2 === 0 ? 'art_sentinel' : 'sentinel_walk');
        break;
      }

      case 'WINDUP': {
        body.setVelocityX(0);
        this.setAnimTexture('sentinel_windup');
        this.sprite.setAngle(-this.facing * 5).setScale(0.98, 1.03);
        const windupTotal = this.currentUnblockable ? 580 : 460;
        const color = this.currentUnblockable ? PALETTE.oracleRed : PALETTE.goldBright;
        const glint = Math.sin((this.stateTimerMs / windupTotal) * Math.PI);
        this.telegraphIndicator
          .setPosition(this.sprite.x + this.facing * 8, this.sprite.y - 32)
          .setFillStyle(color, glint * 0.95)
          .setRadius(4 + glint * 5);

        if (this.stateTimerMs >= windupTotal) {
          this.telegraphIndicator.setAlpha(0);
          this.aiState = 'BASH';
          this.stateTimerMs = 0;
          this.setAnimTexture('sentinel_bash');
          this.sprite.setAngle(this.facing * 6).setScale(1.04, 0.96);
          body.setVelocityX(this.facing * (this.currentUnblockable ? 130 : 95));
          proceduralAudio.playSlash(3);
        }
        break;
      }

      case 'BASH': {
        this.setAnimTexture('sentinel_bash');
        body.setVelocityX(body.velocity.x * 0.9);
        if (this.stateTimerMs >= 220) {
          this.aiState = 'RECOVER';
          this.stateTimerMs = 0;
          body.setVelocityX(0);
          this.setAnimTexture('art_sentinel');
          this.sprite.setAngle(0).setScale(1, 1);
        }
        break;
      }

      case 'RECOVER': {
        this.setAnimTexture('art_sentinel');
        body.setVelocityX(body.velocity.x * 0.85);
        if (this.stateTimerMs >= 580) {
          this.aiState = 'GUARD';
          this.stateTimerMs = 0;
        }
        break;
      }
    }
  }

  protected override die(byExecution: boolean): void {
    this.telegraphIndicator.setAlpha(0);
    super.die(byExecution);
  }

  respawn(): void {
    this.reviveBase();
    this.setAnimTexture('art_sentinel');
    this.aiState = 'PATROL';
    this.stateTimerMs = 0;
    this.hitResolved = false;
    this.telegraphIndicator.setAlpha(0);
    this.sprite.setAngle(0).setScale(1, 1).setFlipX(this.facing === -1);
  }
}
