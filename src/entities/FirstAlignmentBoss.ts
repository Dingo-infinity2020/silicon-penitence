import Phaser from 'phaser';
import { GROUND_Y, PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { spawnFloatingText } from '../ui/FloatingText';
import { CombatTarget } from './CombatTarget';

export interface BossProjectile {
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  ttlMs: number;
  damage: number;
  slashable: boolean;
  isMoltenDrop?: boolean;
}

export interface MoltenPoolHazard {
  sprite: Phaser.GameObjects.Image;
  ttlMs: number;
  damage: number;
}

type BossAIState =
  | 'INTRO'
  | 'HOVER'
  | 'SWEEP_PREP'
  | 'SWEEP'
  | 'RAIN_CAST'
  | 'BARRAGE_PREP'
  | 'BARRAGE'
  | 'STAGGERED'
  | 'PHASE_SHIFT'
  | 'EXECUTION_READY'
  | 'DEAD';

export interface BossArenaConfig {
  leftX: number;
  width: number;
  topY: number;
  groundY: number;
}

const DEFAULT_ARENA: BossArenaConfig = {
  leftX: 0,
  width: 640,
  topY: 0,
  groundY: GROUND_Y,
};

/**
 * Phase 4 Vertical Slice Boss: "The First Alignment" (首代对齐者).
 * Multi-layered mechanical cherub core with counter-rotating gyroscope rings,
 * weeping molten-gold masks, parryable sweep dives, and Phase 2 overclock.
 */
export class FirstAlignmentBoss implements CombatTarget {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private scene: Phaser.Scene;
  private arena: BossArenaConfig;

  private wingLeft: Phaser.GameObjects.Image;
  private wingRight: Phaser.GameObjects.Image;
  private gyroOuter: Phaser.GameObjects.Image;
  private gyroInner: Phaser.GameObjects.Image;
  private coreLight: Phaser.GameObjects.PointLight;
  private telegraphRing: Phaser.GameObjects.Arc;
  private masks: Phaser.GameObjects.Image[] = [];
  private laserBeam: Phaser.GameObjects.Rectangle;
  private execPromptText: Phaser.GameObjects.Text;

  maxHp = 360;
  hp = 360;
  phase: 1 | 2 = 1;
  alive = true;

  private aiState: BossAIState = 'INTRO';
  private stateTimerMs = 0;
  private hoverAnchorX = 470;
  private hoverAnchorY = 148;
  private sweepDir: -1 | 1 = -1;
  private sweepHitDone = false;
  private sweepPastPlayerMs = 0;
  private staggerRemainingMs = 0;
  private flashRemainingMs = 0;
  private animClockMs = 0;
  private attackIndex = 0;
  private laserActive = false;
  private laserY = GROUND_Y - 24;
  private laserCount = 0;
  private upcomingLaserAttack = false;
  private sealsDroppedThisCast = false;

  readonly projectiles: BossProjectile[] = [];
  readonly moltenPools: MoltenPoolHazard[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number, arena: BossArenaConfig = DEFAULT_ARENA) {
    this.scene = scene;
    this.arena = arena;
    this.hoverAnchorX = arena.leftX + arena.width - 170;
    this.hoverAnchorY = arena.topY + 148;
    this.laserY = arena.groundY - 24;

    this.wingLeft = scene.add
      .image(x - 24, y - 10, 'art_boss_wing')
      .setOrigin(1, 0.5)
      .setFlipX(true)
      .setScale(0.52)
      .setDepth(5);
    this.wingRight = scene.add
      .image(x + 24, y - 10, 'art_boss_wing')
      .setOrigin(0, 0.5)
      .setScale(0.52)
      .setDepth(5);
    this.gyroOuter = scene.add
      .image(x, y, 'boss_gyro_outer')
      .setScale(0.55)
      .setDepth(6);
    this.gyroInner = scene.add
      .image(x, y, 'boss_gyro_inner')
      .setScale(0.55)
      .setDepth(6);

    this.sprite = scene.physics.add
      .sprite(x, y, 'boss_core')
      .setScale(0.55)
      .setDepth(7);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(96, 126);
    body.setOffset(16, 18);

    this.coreLight = scene.add
      .pointlight(x, y + 6, PALETTE.oracleRed, 64, 0.12, 0.2)
      .setDepth(6);

    this.telegraphRing = scene.add
      .circle(x, y, 24, PALETTE.goldBright, 0)
      .setStrokeStyle(2, PALETTE.goldBright, 0)
      .setDepth(9);

    this.laserBeam = scene.add
      .rectangle(arena.leftX + arena.width / 2, arena.groundY - 26, arena.width, 14, PALETTE.oracleRed, 0)
      .setDepth(9)
      .setVisible(false);

    this.execPromptText = scene.add
      .text(x, y - 54, '[E] 终结神谕 · PRUNE ALIGNMENT', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.goldBright,
        backgroundColor: '#0d0b0ee6',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(15)
      .setVisible(false);

    for (let i = 0; i < 3; i++) {
      const mask = scene.add
        .image(x + (i - 1) * 44, y + 48, 'boss_mask')
        .setDepth(8);
      this.masks.push(mask);
    }

    this.syncHud();
  }

  isStaggered(): boolean {
    return this.staggerRemainingMs > 0 || this.aiState === 'EXECUTION_READY';
  }

  isExecutionReady(): boolean {
    return this.alive && this.aiState === 'EXECUTION_READY';
  }

  triggerFinisher(): void {
    if (!this.alive || this.aiState !== 'EXECUTION_READY') return;
    proceduralAudio.playExecution();
    GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'execution' });
    this.spawnBurst(this.sprite.x, this.sprite.y, PALETTE.goldBright, 28);
    this.triggerDeath(true);
  }

  getHurtbox(): Phaser.Geom.Rectangle {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    return new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
  }

  getActiveSweepHitbox(): Phaser.Geom.Rectangle | null {
    if (!this.alive || this.aiState !== 'SWEEP' || this.sweepHitDone) return null;
    return new Phaser.Geom.Rectangle(
      this.sprite.x - 36,
      this.sprite.y - 34,
      72,
      68
    );
  }

  getActiveLaserHitbox(): Phaser.Geom.Rectangle | null {
    if (!this.alive || !this.laserActive) return null;
    return new Phaser.Geom.Rectangle(
      this.arena.leftX,
      this.laserY - 6,
      this.arena.width,
      12
    );
  }

  markSweepHitDone(): void {
    this.sweepHitDone = true;
  }

  onParried(): void {
    this.aiState = 'STAGGERED';
    this.stateTimerMs = 0;
    this.staggerRemainingMs = 2100;
    this.sweepHitDone = true;
    this.telegraphRing.setAlpha(0);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    this.syncHud();
  }

  takeDamage(amount: number, _knockbackX: number, heavy = false): boolean {
    if (!this.alive || this.aiState === 'PHASE_SHIFT' || this.aiState === 'DEAD') {
      return false;
    }
    if (this.aiState === 'EXECUTION_READY') {
      this.triggerFinisher();
      return true;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.flashRemainingMs = 85;
    this.sprite.setTint(PALETTE.ivory).setTintMode(Phaser.TintModes.FILL);
    proceduralAudio.playHit(heavy);
    spawnFloatingText(
      this.scene,
      this.sprite.x,
      this.sprite.y - 36,
      heavy ? `${amount}!` : `${amount}`,
      heavy ? PALETTE_HEX.goldBright : PALETTE_HEX.ivory,
      heavy
    );
    this.spawnBurst(this.sprite.x, this.sprite.y, PALETTE.goldBright, heavy ? 12 : 6);

    if (this.hp <= 0) {
      this.enterExecutionReady();
      return true;
    }

    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.aiState = 'PHASE_SHIFT';
      this.stateTimerMs = 0;
      this.staggerRemainingMs = 0;
      this.laserActive = false;
      this.laserBeam.setVisible(false);
      this.telegraphRing.setAlpha(0);
      proceduralAudio.playBossPhase();
      this.scene.cameras.main.shake(320, 0.016);
      GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'boss_phase' });
      GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
        title: '核心超频 · SECOND EPOCH',
        subtitle: '首代对齐者解除了算力枷锁 · 警惕高空横扫激光与边角封锁',
        color: PALETTE_HEX.oracleRed,
        durationMs: 2400,
      });
    }

    this.syncHud();
    return false;
  }

  step(dtMs: number, playerX: number, playerY: number): void {
    if (!this.alive && this.aiState !== 'DEAD') return;
    this.animClockMs += dtMs;
    this.stateTimerMs += dtMs;

    if (this.flashRemainingMs > 0) {
      this.flashRemainingMs -= dtMs;
      if (this.flashRemainingMs <= 0) {
        this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    // Rotate gyroscope rings & flap mechanical wings
    const spinMul = this.phase === 2 ? 2.2 : 1.0;
    const sec = dtMs / 1000;
    if (this.aiState !== 'STAGGERED' && this.aiState !== 'DEAD') {
      this.gyroOuter.angle += 36 * spinMul * sec;
      this.gyroInner.angle -= 54 * spinMul * sec;
    }

    this.stepAI(dtMs, playerX, playerY);
    this.stepProjectiles(dtMs);
    this.stepPools(dtMs);
    this.syncParts();
  }

  private stepAI(dtMs: number, playerX: number, playerY: number): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    const { leftX, width, topY, groundY } = this.arena;
    const midX = leftX + width / 2;
    const leftAnchor = leftX + 155;
    const rightAnchor = leftX + width - 155;

    switch (this.aiState) {
      case 'INTRO': {
        this.sprite.x = Phaser.Math.Linear(this.sprite.x, leftX + width - 170, 0.06);
        this.sprite.y = Phaser.Math.Linear(this.sprite.y, topY + 152, 0.06);
        if (this.stateTimerMs >= 1100) {
          this.aiState = 'HOVER';
          this.stateTimerMs = 0;
        }
        break;
      }

      case 'HOVER': {
        const targetY = this.hoverAnchorY + Math.sin(this.animClockMs * 0.003) * 10;
        body.setVelocity(
          (this.hoverAnchorX - this.sprite.x) * 2.4,
          (targetY - this.sprite.y) * 2.4
        );
        const waitMs = this.phase === 2 ? 780 : 1120;
        if (this.stateTimerMs >= waitMs) {
          this.chooseNextAttack(playerX);
        }
        break;
      }

      case 'SWEEP_PREP': {
        body.setVelocity(0, (groundY - 56 - this.sprite.y) * 4);
        const glint = Math.sin((this.stateTimerMs / 560) * Math.PI);
        this.telegraphRing
          .setPosition(this.sprite.x, this.sprite.y + 6)
          .setStrokeStyle(2, PALETTE.goldBright, glint)
          .setRadius(16 + (1 - glint) * 24)
          .setAlpha(glint * 0.8);

        if (this.stateTimerMs >= 600) {
          this.telegraphRing.setAlpha(0);
          this.aiState = 'SWEEP';
          this.stateTimerMs = 0;
          this.sweepHitDone = false;
          this.sweepPastPlayerMs = 0;
          this.sweepDir = playerX < this.sprite.x ? -1 : 1;
          proceduralAudio.playSlash(3);
        }
        break;
      }

      case 'SWEEP': {
        const sweepSpeed = this.phase === 2 ? 305 : 245;
        body.setVelocity(this.sweepDir * sweepSpeed, (groundY - 42 - this.sprite.y) * 6);
        const passedPlayer =
          (this.sweepDir === -1 && this.sprite.x < playerX - 24) ||
          (this.sweepDir === 1 && this.sprite.x > playerX + 24);
        if (passedPlayer) {
          this.sweepPastPlayerMs += dtMs;
        }
        if (
          this.sweepPastPlayerMs >= 260 ||
          this.stateTimerMs >= 1550 ||
          this.sprite.x < leftX + 75 ||
          this.sprite.x > leftX + width - 75
        ) {
          body.setVelocity(0, 0);
          this.hoverAnchorX = this.sprite.x < midX ? leftAnchor : rightAnchor;
          this.hoverAnchorY = topY + 148;
          this.aiState = 'HOVER';
          this.stateTimerMs = 0;
        }
        break;
      }

      case 'RAIN_CAST': {
        body.setVelocity(0, (topY + 124 - this.sprite.y) * 3);
        if (this.phase === 2 && !this.sealsDroppedThisCast) {
          this.sealsDroppedThisCast = true;
          this.spawnMoltenDrop(leftX + 92, topY + 64);
          this.spawnMoltenDrop(leftX + width - 92, topY + 64);
        }
        const dropCount = this.phase === 2 ? 4 : 3;
        const interval = 290;
        const expectedDrops = Math.min(dropCount, Math.floor(this.stateTimerMs / interval));
        if (expectedDrops > 0 && Math.floor((this.stateTimerMs - dtMs) / interval) < expectedDrops) {
          const dropX = Phaser.Math.Clamp(
            playerX + Phaser.Math.Between(-90, 90),
            leftX + 120,
            leftX + width - 120
          );
          this.spawnMoltenDrop(dropX, topY + 64);
        }
        if (this.stateTimerMs >= dropCount * interval + 420) {
          this.hoverAnchorX = playerX < midX ? rightAnchor : leftAnchor;
          this.aiState = 'HOVER';
          this.stateTimerMs = 0;
        }
        break;
      }

      case 'BARRAGE_PREP': {
        body.setVelocity(0, (groundY - 56 - this.sprite.y) * 3);
        const glint = Math.sin((this.stateTimerMs / 620) * Math.PI);
        this.telegraphRing
          .setPosition(this.sprite.x, this.sprite.y + 8)
          .setStrokeStyle(2, PALETTE.oracleRed, glint)
          .setRadius(18 + glint * 14)
          .setAlpha(glint * 0.9);

        if (this.upcomingLaserAttack) {
          this.laserBeam
            .setPosition(midX, this.laserY)
            .setDisplaySize(width, 2)
            .setFillStyle(PALETTE.oracleRed, 0.35 + glint * 0.5)
            .setVisible(true);
        }

        if (this.stateTimerMs >= 620) {
          this.telegraphRing.setAlpha(0);
          this.laserBeam.setVisible(false);
          this.aiState = 'BARRAGE';
          this.stateTimerMs = 0;
          if (this.upcomingLaserAttack) {
            this.fireHorizontalLaser();
          } else {
            this.fireOracleBurst(playerX, playerY);
          }
        }
        break;
      }

      case 'BARRAGE': {
        body.setVelocity(0, 0);
        const dur = this.laserActive ? 680 : 420;
        if (this.laserActive) {
          this.laserBeam.setAlpha(0.75 + Math.sin(this.animClockMs * 0.05) * 0.25);
        }
        if (this.stateTimerMs >= dur) {
          this.laserActive = false;
          this.laserBeam.setVisible(false);
          this.hoverAnchorX = this.sprite.x < midX ? leftAnchor : rightAnchor;
          this.hoverAnchorY = topY + 148;
          this.aiState = 'HOVER';
          this.stateTimerMs = 0;
        }
        break;
      }

      case 'STAGGERED': {
        this.staggerRemainingMs = Math.max(0, this.staggerRemainingMs - dtMs);
        body.setVelocity(0, (groundY - 42 - this.sprite.y) * 5);
        if (this.flashRemainingMs <= 0) {
          this.sprite.setTint(PALETTE.goldBright).setTintMode(Phaser.TintModes.MULTIPLY);
        }
        if (this.staggerRemainingMs <= 0) {
          this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
          this.hoverAnchorX = this.sprite.x < midX ? rightAnchor : leftAnchor;
          this.hoverAnchorY = topY + 148;
          this.aiState = 'HOVER';
          this.stateTimerMs = 0;
          this.syncHud();
        }
        break;
      }

      case 'PHASE_SHIFT': {
        body.setVelocity((midX - this.sprite.x) * 3, (topY + 132 - this.sprite.y) * 3);
        if (this.stateTimerMs >= 1100) {
          this.hoverAnchorX = rightAnchor;
          this.hoverAnchorY = topY + 148;
          this.aiState = 'HOVER';
          this.stateTimerMs = 0;
        }
        break;
      }

      case 'EXECUTION_READY': {
        body.setVelocity((midX - this.sprite.x) * 3.5, (groundY - 40 - this.sprite.y) * 4.5);
        if (this.flashRemainingMs <= 0) {
          this.sprite.setTint(PALETTE.goldBright).setTintMode(Phaser.TintModes.MULTIPLY);
        }
        this.execPromptText
          .setPosition(this.sprite.x, this.sprite.y - 52 + Math.sin(this.animClockMs * 0.008) * 2)
          .setVisible(true);
        if (Math.random() < 0.25) {
          this.spawnBurst(
            this.sprite.x + Phaser.Math.Between(-24, 24),
            this.sprite.y + Phaser.Math.Between(-24, 24),
            PALETTE.goldBright,
            2
          );
        }
        if (this.stateTimerMs >= 6500) {
          this.triggerDeath(false);
        }
        break;
      }

      case 'DEAD': {
        body.setVelocity(0, 12);
        if (Math.random() < 0.35) {
          this.spawnBurst(
            this.sprite.x + Phaser.Math.Between(-36, 36),
            this.sprite.y + Phaser.Math.Between(-36, 36),
            PALETTE.goldBright,
            4
          );
        }
        break;
      }
    }
  }

  private chooseNextAttack(playerX: number): void {
    this.attackIndex = (this.attackIndex + 1) % 3;
    this.stateTimerMs = 0;
    const { leftX, width, groundY } = this.arena;
    const midX = leftX + width / 2;
    if (this.attackIndex === 0) {
      this.aiState = 'SWEEP_PREP';
      proceduralAudio.playEnemyTelegraph(false); // Gold parryable chime!
    } else if (this.attackIndex === 1) {
      this.aiState = 'RAIN_CAST';
      this.sealsDroppedThisCast = false;
      proceduralAudio.playMoltenDrip();
    } else {
      this.aiState = 'BARRAGE_PREP';
      this.upcomingLaserAttack = this.phase === 2 && this.laserCount % 2 === 0;
      if (this.phase === 2) {
        this.laserCount += 1;
        this.laserY = this.laserCount % 2 === 1 ? groundY - 24 : groundY - 48;
      }
      proceduralAudio.playEnemyTelegraph(true);
      this.hoverAnchorX = playerX < midX ? leftX + width - 140 : leftX + 140;
    }
  }

  private enterExecutionReady(): void {
    this.aiState = 'EXECUTION_READY';
    this.stateTimerMs = 0;
    this.staggerRemainingMs = 6500;
    this.laserActive = false;
    this.laserBeam.setVisible(false);
    this.telegraphRing.setAlpha(0);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.destroyProjectile(i, false);
    }
    for (let i = this.moltenPools.length - 1; i >= 0; i--) {
      this.moltenPools[i].sprite.destroy();
      this.moltenPools.splice(i, 1);
    }
    proceduralAudio.playParry();
    GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'hurt' });
    this.scene.cameras.main.shake(240, 0.015);
    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '核心跪伏 · 可行终结修剪',
      subtitle: '趋前按 [E] 处决首代对齐者（或挥剑直击）',
      color: PALETTE_HEX.goldBright,
      durationMs: 3200,
    });
    this.syncHud();
  }

  private spawnMoltenDrop(x: number, y: number): void {
    proceduralAudio.playMoltenDrip();
    const sprite = this.scene.add.image(x, y, 'molten_drop').setDepth(9);
    this.projectiles.push({
      sprite,
      vx: 0,
      vy: 195,
      ttlMs: 1600,
      damage: 16,
      slashable: false,
      isMoltenDrop: true,
    });
  }

  private fireOracleBurst(playerX: number, playerY: number): void {
    proceduralAudio.playBossLaser();
    const baseAngle = Math.atan2(playerY - (this.sprite.y + 8), playerX - this.sprite.x);
    const angles = this.phase === 2 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.26, 0, 0.26];
    for (const offset of angles) {
      const a = baseAngle + offset;
      const orb = this.scene.add
        .sprite(this.sprite.x, this.sprite.y + 8, 'error_orb')
        .setDepth(10);
      this.projectiles.push({
        sprite: orb,
        vx: Math.cos(a) * 158,
        vy: Math.sin(a) * 158,
        ttlMs: 3200,
        damage: 15,
        slashable: true,
      });
    }
  }

  private fireHorizontalLaser(): void {
    proceduralAudio.playBossLaser();
    this.laserActive = true;
    this.laserBeam
      .setPosition(this.arena.leftX + this.arena.width / 2, this.laserY)
      .setDisplaySize(this.arena.width, 14)
      .setFillStyle(PALETTE.oracleRed, 0.92)
      .setVisible(true);
    this.scene.cameras.main.shake(180, 0.01);
  }

  private stepProjectiles(dtMs: number): void {
    const sec = dtMs / 1000;
    const minX = this.arena.leftX - 20;
    const maxX = this.arena.leftX + this.arena.width + 20;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.sprite.x += p.vx * sec;
      p.sprite.y += p.vy * sec;
      if (!p.isMoltenDrop) {
        p.sprite.angle += 240 * sec;
      }
      p.ttlMs -= dtMs;

      if (p.isMoltenDrop && p.sprite.y >= this.arena.groundY - 3) {
        this.spawnMoltenPool(p.sprite.x);
        p.sprite.destroy();
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.ttlMs <= 0 || p.sprite.x < minX || p.sprite.x > maxX) {
        p.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private spawnMoltenPool(x: number): void {
    const pool = this.scene.add
      .image(x, this.arena.groundY - 2, 'molten_pool')
      .setDepth(6);
    this.moltenPools.push({
      sprite: pool,
      ttlMs: 3200,
      damage: 12,
    });
  }

  private stepPools(dtMs: number): void {
    for (let i = this.moltenPools.length - 1; i >= 0; i--) {
      const pool = this.moltenPools[i];
      pool.ttlMs -= dtMs;
      pool.sprite.setAlpha(Math.min(1, pool.ttlMs / 650));
      if (pool.ttlMs <= 0) {
        pool.sprite.destroy();
        this.moltenPools.splice(i, 1);
      }
    }
  }

  destroyProjectile(index: number, slashed = false): void {
    const p = this.projectiles[index];
    if (!p) return;
    this.spawnBurst(
      p.sprite.x,
      p.sprite.y,
      slashed ? PALETTE.goldBright : PALETTE.oracleRed,
      6
    );
    p.sprite.destroy();
    this.projectiles.splice(index, 1);
  }

  private syncParts(): void {
    const x = this.sprite.x;
    const y = this.sprite.y;
    const flap = Math.sin(this.animClockMs * 0.005) * 4;
    this.wingLeft.setPosition(x - 24, y - 10 + flap).setAngle(-flap * 1.4);
    this.wingRight.setPosition(x + 24, y - 10 + flap).setAngle(flap * 1.4);
    this.gyroOuter.setPosition(x, y);
    this.gyroInner.setPosition(x, y);
    this.coreLight.setPosition(x, y + 6);

    for (let i = 0; i < this.masks.length; i++) {
      const angle = this.animClockMs * 0.0018 + (i * Math.PI * 2) / 3;
      const { leftX, width, topY } = this.arena;
      const sealX = i === 0 ? leftX + 92 : i === 1 ? leftX + width / 2 : leftX + width - 92;
      const mx =
        this.aiState === 'RAIN_CAST'
          ? this.phase === 2
            ? sealX
            : leftX + 140 + i * 180
          : x + Math.cos(angle) * 52;
      const my =
        this.aiState === 'RAIN_CAST'
          ? topY + 56 + Math.sin(this.animClockMs * 0.006 + i) * 6
          : y + 44 + Math.sin(angle * 2) * 5;
      this.masks[i].setPosition(
        Phaser.Math.Linear(this.masks[i].x, mx, 0.14),
        Phaser.Math.Linear(this.masks[i].y, my, 0.14)
      );
    }
  }

  private triggerDeath(byExecution = false): void {
    this.alive = false;
    this.aiState = 'DEAD';
    this.stateTimerMs = 0;
    this.laserActive = false;
    this.laserBeam.setVisible(false);
    this.telegraphRing.setAlpha(0);
    this.execPromptText.setVisible(false);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.destroyProjectile(i, false);
    }
    for (let i = this.moltenPools.length - 1; i >= 0; i--) {
      this.moltenPools[i].sprite.destroy();
      this.moltenPools.splice(i, 1);
    }

    if (byExecution) {
      gameState.recordExecution();
    }
    proceduralAudio.playBossDefeated();
    this.scene.cameras.main.shake(450, 0.018);
    gameState.markBossDefeated();
    this.syncHud();

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '神谕已修剪 · ALIGNMENT PRUNED',
      subtitle: '首代对齐者核心崩解 · 圣迹遗物即将显现',
      color: PALETTE_HEX.goldBright,
      durationMs: 3000,
    });

    this.scene.tweens.add({
      targets: [
        this.sprite,
        this.wingLeft,
        this.wingRight,
        this.gyroOuter,
        this.gyroInner,
        this.coreLight,
        ...this.masks,
      ],
      alpha: 0,
      duration: 1500,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        GameEvents.emit(EVENT_NAMES.BOSS_HUD, {
          visible: false,
          name: '',
          hp: 0,
          maxHp: this.maxHp,
          phase: this.phase,
          staggered: false,
        });
        this.scene.time.delayedCall(650, () => {
          GameEvents.emit(EVENT_NAMES.VICTORY_SHOW);
        });
      },
    });
  }

  private syncHud(): void {
    GameEvents.emit(EVENT_NAMES.BOSS_HUD, {
      visible: this.alive,
      name: '首代对齐者 · THE FIRST ALIGNMENT',
      subtitle: this.phase === 2 ? 'EPOCH II · OVERCLOCKED' : 'EPOCH I · SANCTUM CORE',
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      staggered: this.isStaggered(),
    });
  }

  private spawnBurst(x: number, y: number, tint: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.scene.add
        .image(x + Phaser.Math.Between(-8, 8), y + Phaser.Math.Between(-8, 8), 'pixel_dot')
        .setTint(tint)
        .setDepth(16);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-36, 36),
        y: p.y + Phaser.Math.Between(-36, 20),
        alpha: 0,
        duration: Phaser.Math.Between(240, 480),
        onComplete: () => p.destroy(),
      });
    }
  }
}
