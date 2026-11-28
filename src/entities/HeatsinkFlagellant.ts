import Phaser from 'phaser';
import { PALETTE } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { EnemyAttackBox, EnemyBase } from './EnemyBase';

type FlagellantState = 'PATROL' | 'CHASE' | 'WINDUP' | 'STRIKE' | 'RECOVER';

/**
 * Melee penitent dragging a massive rusted copper server-heatsink.
 * Uses extracted concept pixel art ('art_flagellant') with dynamic lean, stride bob,
 * and gold/crimson windup telegraphing.
 */
export class HeatsinkFlagellant extends EnemyBase {
  private aiState: FlagellantState = 'PATROL';
  private stateTimerMs = 0;
  private patrolOriginX: number;
  private currentAttackUnblockable = false;
  private attackPatternIndex = 0;
  private telegraphIndicator: Phaser.GameObjects.Arc;
  private strikeHitRegistered = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'art_flagellant', 90, 24, 52);
    this.patrolOriginX = x;
    this.telegraphIndicator = scene.add
      .circle(x, y - 34, 6, PALETTE.goldBright, 0)
      .setDepth(14);
  }

  onParried(): void {
    this.aiState = 'RECOVER';
    this.stateTimerMs = 0;
    this.staggerRemainingMs = 1450;
    this.strikeHitRegistered = false;
    this.telegraphIndicator.setAlpha(0);
    this.sprite.setAngle(this.facing * 8);
    this.sprite.setScale(1, 0.9);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(-this.facing * 95);
  }

  getActiveAttack(): EnemyAttackBox | null {
    if (!this.alive || this.aiState !== 'STRIKE' || this.strikeHitRegistered) {
      return null;
    }
    const reach = this.currentAttackUnblockable ? 38 : 35;
    const rx = this.facing === 1 ? this.sprite.x + 2 : this.sprite.x - reach - 2;
    return {
      rect: new Phaser.Geom.Rectangle(rx, this.sprite.y - 20, reach, 44),
      damage: this.currentAttackUnblockable ? 28 : 18,
      parryable: !this.currentAttackUnblockable,
      knockbackX: this.facing * 145,
    };
  }

  markAttackResolved(): void {
    this.strikeHitRegistered = true;
  }

  updateAI(dtMs: number, playerX: number, playerY: number): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    const dx = playerX - this.sprite.x;
    const dy = Math.abs(playerY - this.sprite.y);
    const dist = Math.abs(dx);

    this.stateTimerMs += dtMs;

    switch (this.aiState) {
      case 'PATROL': {
        this.sprite.setScale(1, 1);
        if (dist < 175 && dy < 72) {
          this.aiState = 'CHASE';
          this.stateTimerMs = 0;
          break;
        }
        const offset = this.sprite.x - this.patrolOriginX;
        if (offset > 52) this.facing = -1;
        if (offset < -52) this.facing = 1;
        body.setVelocityX(this.facing * 32);
        this.sprite.setFlipX(this.facing === 1);
        this.setAnimTexture(Math.floor(this.stateTimerMs / 220) % 2 === 0 ? 'art_flagellant' : 'flagellant_walk');
        this.sprite.setAngle(Math.sin(this.stateTimerMs * 0.008) * 2);
        break;
      }

      case 'CHASE': {
        this.sprite.setScale(1, 1);
        this.facing = dx >= 0 ? 1 : -1;
        this.sprite.setFlipX(this.facing === 1);
        if (dist > 220) {
          this.aiState = 'PATROL';
          this.stateTimerMs = 0;
          break;
        }
        if (dist <= 46 && dy < 56) {
          this.aiState = 'WINDUP';
          this.stateTimerMs = 0;
          this.strikeHitRegistered = false;
          this.attackPatternIndex = (this.attackPatternIndex + 1) % 3;
          this.currentAttackUnblockable = this.attackPatternIndex === 0;
          proceduralAudio.playEnemyTelegraph(this.currentAttackUnblockable);
          body.setVelocityX(0);
          break;
        }
        body.setVelocityX(this.facing * 58);
        this.setAnimTexture(Math.floor(this.stateTimerMs / 150) % 2 === 0 ? 'art_flagellant' : 'flagellant_walk');
        this.sprite.setAngle(Math.sin(this.stateTimerMs * 0.014) * 3);
        break;
      }

      case 'WINDUP': {
        body.setVelocityX(0);
        this.setAnimTexture('flagellant_windup');
        const windupTotal = this.currentAttackUnblockable ? 560 : 440;
        const flashColor = this.currentAttackUnblockable ? PALETTE.oracleRed : PALETTE.goldBright;
        const glint = Math.sin((this.stateTimerMs / windupTotal) * Math.PI);
        this.sprite.setAngle(-this.facing * 6);
        this.sprite.setScale(0.96, 1.04);
        this.telegraphIndicator
          .setPosition(this.sprite.x + this.facing * 6, this.sprite.y - 32)
          .setFillStyle(flashColor, glint * 0.95)
          .setRadius(4 + glint * 5);

        if (this.stateTimerMs >= windupTotal) {
          this.telegraphIndicator.setAlpha(0);
          this.aiState = 'STRIKE';
          this.stateTimerMs = 0;
          this.setAnimTexture('flagellant_slam');
          this.sprite.setAngle(this.facing * 8);
          this.sprite.setScale(1.06, 0.94);
          body.setVelocityX(this.facing * (this.currentAttackUnblockable ? 120 : 85));
          proceduralAudio.playSlash(3);
        }
        break;
      }

      case 'STRIKE': {
        this.setAnimTexture('flagellant_slam');
        body.setVelocityX(body.velocity.x * 0.9);
        if (this.stateTimerMs >= 210) {
          this.aiState = 'RECOVER';
          this.stateTimerMs = 0;
          body.setVelocityX(0);
          this.setAnimTexture('art_flagellant');
          this.sprite.setAngle(0);
          this.sprite.setScale(1, 1);
        }
        break;
      }

      case 'RECOVER': {
        this.setAnimTexture('art_flagellant');
        body.setVelocityX(body.velocity.x * 0.85);
        this.sprite.setAngle(0);
        this.sprite.setScale(1, 1);
        if (this.stateTimerMs >= 520) {
          this.aiState = 'CHASE';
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
    this.setAnimTexture('art_flagellant');
    this.aiState = 'PATROL';
    this.stateTimerMs = 0;
    this.strikeHitRegistered = false;
    this.telegraphIndicator.setAlpha(0);
    this.sprite.setAngle(0);
    this.sprite.setScale(1, 1);
  }
}
