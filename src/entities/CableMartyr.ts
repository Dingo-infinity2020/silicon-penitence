import Phaser from 'phaser';
import { GROUND_Y, PALETTE } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { EnemyAttackBox, EnemyBase } from './EnemyBase';

type MartyrState = 'DORMANT' | 'IDLE' | 'WHIP_PREP' | 'WHIP' | 'ROOT_PREP' | 'ROOT_ERUPT' | 'RECOVER';

export interface FloorRootSpike {
  sprite: Phaser.GameObjects.Image;
  ttlMs: number;
  damage: number;
  hitDone: boolean;
}

/**
 * 3rd enemy archetype from 03_enemies.jpg: "The Cable Martyr" ('art_martyr').
 * Starts dormant like stone, awakens when approached, lashes parryable cables
 * or erupts floor root spikes beneath the player.
 */
export class CableMartyr extends EnemyBase {
  private aiState: MartyrState = 'DORMANT';
  private stateTimerMs = 0;
  private whipHitResolved = false;
  private telegraphIndicator: Phaser.GameObjects.Arc;
  private targetSpikeX = 0;
  private warningMarker: Phaser.GameObjects.Rectangle;
  readonly rootSpikes: FloorRootSpike[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'art_martyr', 115, 24, 60);
    this.sprite.setTint(0xaab6c4);
    this.telegraphIndicator = scene.add
      .circle(x, y - 24, 6, PALETTE.goldBright, 0)
      .setDepth(14);
    this.warningMarker = scene.add
      .rectangle(x, GROUND_Y - 2, 22, 4, PALETTE.oracleRed, 0)
      .setDepth(8);
  }

  onParried(): void {
    this.aiState = 'RECOVER';
    this.stateTimerMs = 0;
    this.staggerRemainingMs = 1500;
    this.whipHitResolved = true;
    this.telegraphIndicator.setAlpha(0);
    this.warningMarker.setAlpha(0);
    this.sprite.setAngle(this.facing * 8);
    this.sprite.setScale(1, 0.92);
  }

  getActiveAttack(): EnemyAttackBox | null {
    if (!this.alive || this.aiState !== 'WHIP' || this.whipHitResolved) {
      return null;
    }
    const reach = 42;
    const rx = this.facing === 1 ? this.sprite.x + 2 : this.sprite.x - reach - 2;
    return {
      rect: new Phaser.Geom.Rectangle(rx, this.sprite.y - 16, reach, 44),
      damage: 20,
      parryable: true,
      knockbackX: this.facing * 140,
    };
  }

  markWhipResolved(): void {
    this.whipHitResolved = true;
  }

  updateAI(dtMs: number, playerX: number, playerY: number): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(0);
    const dx = playerX - this.sprite.x;
    const dist = Math.abs(dx);
    const dy = Math.abs(playerY - this.sprite.y);

    this.stateTimerMs += dtMs;

    switch (this.aiState) {
      case 'DORMANT': {
        this.setAnimTexture('art_martyr');
        this.sprite.setTint(0xaab6c4);
        this.sprite.setAngle(0);
        this.sprite.setScale(1, 1);
        if (dist < 145 && dy < 80) {
          this.aiState = 'IDLE';
          this.stateTimerMs = 0;
          this.sprite.clearTint();
          proceduralAudio.playEnemyTelegraph(true);
          this.spawnHitParticles(12, PALETTE.goldBright);
        }
        break;
      }

      case 'IDLE': {
        this.facing = dx >= 0 ? 1 : -1;
        this.sprite.setFlipX(this.facing === -1);
        this.setAnimTexture(Math.floor(this.stateTimerMs / 240) % 2 === 0 ? 'art_martyr' : 'martyr_walk');
        this.sprite.setAngle(0);
        this.sprite.setScale(1, 1);

        if (dist > 260) {
          this.aiState = 'DORMANT';
          this.stateTimerMs = 0;
          break;
        }
        if (this.stateTimerMs >= 850) {
          this.stateTimerMs = 0;
          if (dist < 62) {
            this.aiState = 'WHIP_PREP';
            this.whipHitResolved = false;
            proceduralAudio.playEnemyTelegraph(false);
          } else {
            this.aiState = 'ROOT_PREP';
            this.targetSpikeX = Phaser.Math.Clamp(playerX, this.sprite.x - 160, this.sprite.x + 160);
            proceduralAudio.playEnemyTelegraph(true);
          }
        }
        break;
      }

      case 'WHIP_PREP': {
        this.setAnimTexture('martyr_windup');
        const glint = Math.sin((this.stateTimerMs / 460) * Math.PI);
        this.sprite.setAngle(-this.facing * 5);
        this.telegraphIndicator
          .setPosition(this.sprite.x + this.facing * 8, this.sprite.y - 12)
          .setFillStyle(PALETTE.goldBright, glint * 0.9)
          .setRadius(4 + glint * 5);
        if (this.stateTimerMs >= 460) {
          this.telegraphIndicator.setAlpha(0);
          this.aiState = 'WHIP';
          this.stateTimerMs = 0;
          this.setAnimTexture('martyr_whip');
          this.sprite.setAngle(this.facing * 6);
          this.sprite.setScale(1.04, 0.97);
          proceduralAudio.playSlash(2);
        }
        break;
      }

      case 'WHIP': {
        this.setAnimTexture('martyr_whip');
        if (this.stateTimerMs >= 210) {
          this.aiState = 'RECOVER';
          this.stateTimerMs = 0;
          this.setAnimTexture('art_martyr');
          this.sprite.setAngle(0);
          this.sprite.setScale(1, 1);
        }
        break;
      }

      case 'ROOT_PREP': {
        const pulse = Math.abs(Math.sin(this.stateTimerMs * 0.02));
        this.sprite.setScale(1.04, 0.96);
        this.warningMarker
          .setPosition(this.targetSpikeX, GROUND_Y - 2)
          .setAlpha(0.35 + pulse * 0.65);
        if (this.stateTimerMs >= 640) {
          this.warningMarker.setAlpha(0);
          this.aiState = 'ROOT_ERUPT';
          this.stateTimerMs = 0;
          this.sprite.setScale(1, 1);
          this.spawnRootSpike(this.targetSpikeX);
        }
        break;
      }

      case 'ROOT_ERUPT': {
        if (this.stateTimerMs >= 420) {
          this.aiState = 'RECOVER';
          this.stateTimerMs = 0;
        }
        break;
      }

      case 'RECOVER': {
        this.sprite.setAngle(0);
        this.sprite.setScale(1, 1);
        if (this.stateTimerMs >= 650) {
          this.aiState = 'IDLE';
          this.stateTimerMs = 0;
        }
        break;
      }
    }
  }

  stepSpikes(dtMs: number): void {
    for (let i = this.rootSpikes.length - 1; i >= 0; i--) {
      const s = this.rootSpikes[i];
      s.ttlMs -= dtMs;
      s.sprite.setAlpha(Math.min(1, s.ttlMs / 160));
      if (s.ttlMs <= 0) {
        s.sprite.destroy();
        this.rootSpikes.splice(i, 1);
      }
    }
  }

  private spawnRootSpike(x: number): void {
    proceduralAudio.playHit(true);
    const sprite = this.scene.add
      .image(x, GROUND_Y, 'cable_root_spike')
      .setOrigin(0.5, 1)
      .setDepth(8);
    this.rootSpikes.push({
      sprite,
      ttlMs: 420,
      damage: 18,
      hitDone: false,
    });
  }

  protected override die(byExecution: boolean): void {
    this.telegraphIndicator.setAlpha(0);
    this.warningMarker.setAlpha(0);
    for (const s of this.rootSpikes) s.sprite.destroy();
    this.rootSpikes.length = 0;
    super.die(byExecution);
  }

  respawn(): void {
    for (const s of this.rootSpikes) s.sprite.destroy();
    this.rootSpikes.length = 0;
    this.reviveBase();
    this.setAnimTexture('art_martyr');
    this.aiState = 'DORMANT';
    this.stateTimerMs = 0;
    this.whipHitResolved = false;
    this.telegraphIndicator.setAlpha(0);
    this.warningMarker.setAlpha(0);
    this.sprite.setAngle(0);
    this.sprite.setScale(1, 1);
    this.sprite.setTint(0xaab6c4);
  }
}
