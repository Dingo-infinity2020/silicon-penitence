import Phaser from 'phaser';
import {
  GAME_WIDTH,
  GROUND_Y,
  LEVEL_HEIGHT,
  PALETTE,
  PALETTE_HEX,
} from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { HitstopManager } from '../core/HitstopManager';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { SwordWaveManager } from '../combat/SwordWaveManager';
import { FirstAlignmentBoss } from '../entities/FirstAlignmentBoss';
import { Player } from '../entities/Player';
import { RelicPickup } from '../entities/RelicPickup';
import { CameraFxManager } from '../graphics/CameraFxManager';

interface PrayerBolt {
  sprite: Phaser.GameObjects.Sprite;
  reflection: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.PointLight;
  ttlMs: number;
  hitSet: Set<object>;
}

const WATER_LINE_Y = GROUND_Y + 24;

export class BossSanctumScene extends Phaser.Scene {
  private player!: Player;
  private boss!: FirstAlignmentBoss;
  private bossRewardRelic: RelicPickup | null = null;
  private braziers: {
    sprite: Phaser.GameObjects.Sprite;
    mirror: Phaser.GameObjects.Image;
    light: Phaser.GameObjects.PointLight;
    phase: number;
  }[] = [];
  private prayerBolts: PrayerBolt[] = [];
  private swordWaves!: SwordWaveManager;
  private playerLight!: Phaser.GameObjects.PointLight;
  private playerMirror!: Phaser.GameObjects.Image;
  private bossMirror!: Phaser.GameObjects.Image;
  private waterRipples: {
    rect: Phaser.GameObjects.Rectangle;
    baseX: number;
    speed: number;
    phase: number;
  }[] = [];

  private hitstop = new HitstopManager();
  private accumulatorMs = 0;
  private readonly fixedStepMs = 1000 / 60;
  private transitioning = false;

  private debugGraphics!: Phaser.GameObjects.Graphics;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private debugKey!: Phaser.Input.Keyboard.Key;
  private muteKey!: Phaser.Input.Keyboard.Key;
  private dustMotes: { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] = [];

  constructor() {
    super('BossSanctumScene');
  }

  create(): void {
    this.transitioning = false;
    this.hitstop.reset();
    this.braziers = [];
    this.prayerBolts = [];
    this.waterRipples = [];
    this.dustMotes = [];
    this.swordWaves = new SwordWaveManager(this);

    gameState.setCurrentRoom('boss');

    this.physics.world.setBounds(0, 0, GAME_WIDTH, LEVEL_HEIGHT);
    this.cameras.main.setBounds(0, 0, GAME_WIDTH, LEVEL_HEIGHT);
    this.cameras.main.setBackgroundColor(PALETTE.voidBg);
    this.cameras.main.fadeIn(350, 7, 5, 8);
    this.cameras.main.filters.internal.addVignette(0.5, 0.46, 0.88, 0.38, 0x050307);
    new CameraFxManager(this);

    this.buildArenaBackdrop();
    const platforms = this.buildArenaFloor();

    this.player = new Player(this, 108, GROUND_Y - 32, this.hitstop);
    this.player.onPrayerCast = (ox, oy, dir) => this.castPrayerColumns(ox, oy, dir);
    this.player.onSwordWave = (ox, oy, dir, dmg) => this.swordWaves.spawn(ox, oy, dir, dmg);
    this.player.onRespawnAfterDeath = () => this.leaveToOuterNave();

    this.playerLight = this.add
      .pointlight(this.player.sprite.x, this.player.sprite.y - 6, 0x7a481a, 30, 0.04, 0.3)
      .setDepth(7);

    this.playerMirror = this.add
      .image(this.player.sprite.x, WATER_LINE_Y + 1, 'player_idle_0')
      .setOrigin(0.5, 0)
      .setFlipY(true)
      .setTint(0xc2a896)
      .setAlpha(0.32)
      .setDepth(4);

    this.boss = new FirstAlignmentBoss(this, 500, 64);
    this.bossRewardRelic = null;
    this.bossMirror = this.add
      .image(this.boss.sprite.x, WATER_LINE_Y + 4, 'boss_core')
      .setOrigin(0.5, 0)
      .setScale(0.55)
      .setFlipY(true)
      .setTint(0xa88f76)
      .setAlpha(0.2)
      .setDepth(4);

    this.physics.add.collider(this.player.sprite, platforms);

    this.debugGraphics = this.add.graphics().setDepth(30);

    const kb = this.input.keyboard!;
    this.interactKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.debugKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F1);
    this.muteKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);

    proceduralAudio.playBossPhase();
    proceduralAudio.setMusicMode('boss');
    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '首代对齐者 · THE FIRST ALIGNMENT',
      subtitle: 'SANCTUM OF THE SILENT EPOCH',
      color: PALETTE_HEX.oracleRed,
      durationMs: 2600,
    });

    this.events.once('shutdown', () => {
      this.swordWaves.clear();
      GameEvents.emit(EVENT_NAMES.BOSS_HUD, {
        visible: false,
        name: '',
        hp: 0,
        maxHp: 360,
        phase: 1,
        staggered: false,
      });
    });
  }

  private buildArenaBackdrop(): void {
    this.add
      .image(GAME_WIDTH / 2, LEVEL_HEIGHT / 2, 'bg_boss_sanctum')
      .setDepth(0);

    // Subtle atmospheric diagonal sanctuary beams over the basilica nave
    [180, 460].forEach((rx) => {
      this.add
        .image(rx, 0, 'godray_beam')
        .setOrigin(0.5, 0)
        .setAlpha(0.26)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(2);
    });

    // Subtle water surface shimmer & ripples over the flooded floor
    this.add
      .rectangle(GAME_WIDTH / 2, WATER_LINE_Y, GAME_WIDTH, 1, PALETTE.cyanCold, 0.28)
      .setDepth(4);

    for (let ry = WATER_LINE_Y + 6; ry < LEVEL_HEIGHT - 10; ry += 7) {
      for (let rx = 36; rx < GAME_WIDTH; rx += 98) {
        const ripple = this.add
          .rectangle(rx, ry, Phaser.Math.Between(16, 34), 1, PALETTE.cyanCold, 0.16)
          .setDepth(4);
        this.waterRipples.push({
          rect: ripple,
          baseX: rx,
          speed: Phaser.Math.FloatBetween(0.0014, 0.0028),
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // Soft warm pointlights aligned with the flanking painted brazier fire bowls
    [76, 564].forEach((bx) => {
      this.add
        .pointlight(bx, GROUND_Y - 58, 0x9e5318, 56, 0.08, 0.24)
        .setDepth(2);
    });

    for (let i = 0; i < 24; i++) {
      const m = this.add
        .image(
          Phaser.Math.Between(20, GAME_WIDTH - 20),
          Phaser.Math.Between(20, GROUND_Y - 12),
          'pixel_dot'
        )
        .setAlpha(Phaser.Math.FloatBetween(0.16, 0.4))
        .setTint(i % 2 === 0 ? PALETTE.gold : PALETTE.cyanGlow)
        .setDepth(14);
      this.dustMotes.push({
        obj: m,
        speedY: Phaser.Math.FloatBetween(4, 11),
        drift: Phaser.Math.FloatBetween(-4, 4),
      });
    }
  }

  private buildArenaFloor(): Phaser.Physics.Arcade.StaticGroup {
    const platforms = this.physics.add.staticGroup();
    for (let x = 16; x < GAME_WIDTH; x += 32) {
      const tile = platforms.create(x, GROUND_Y + 12, 'stone_floor') as Phaser.Physics.Arcade.Sprite;
      tile.setVisible(false).setDisplaySize(32, 24).setDepth(5).refreshBody();
    }
    return platforms;
  }

  private castPrayerColumns(originX: number, originY: number, dir: -1 | 1): void {
    [46, 92, 138].forEach((offset, idx) => {
      this.time.delayedCall(idx * 85, () => {
        const bx = Phaser.Math.Clamp(originX + dir * offset, 24, GAME_WIDTH - 24);
        const boltSprite = this.add
          .sprite(bx, originY - 84, 'prayer_pillar')
          .setDepth(13);
        const reflection = this.add
          .image(bx, WATER_LINE_Y + 1, 'prayer_pillar')
          .setOrigin(0.5, 0)
          .setFlipY(true)
          .setDisplaySize(24, 40)
          .setTint(PALETTE.goldBright)
          .setAlpha(0.32)
          .setDepth(4);
        const light = this.add
          .pointlight(bx, GROUND_Y - 48, PALETTE.goldBright, 58, 0.14, 0.22)
          .setDepth(12);
        this.prayerBolts.push({
          sprite: boltSprite,
          reflection,
          light,
          ttlMs: 240,
          hitSet: new Set<object>(),
        });
      });
    });
  }

  private leaveToOuterNave(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    proceduralAudio.setMusicMode('nave');
    this.cameras.main.fadeOut(320, 7, 5, 8);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('CathedralSliceScene', { returnFromBoss: true });
    });
  }

  override update(time: number, delta: number): void {
    this.player.captureInput();
    if (this.player.consumeExtraKey('debug') || Phaser.Input.Keyboard.JustDown(this.debugKey)) {
      gameState.toggleDebug();
    }
    if (this.player.consumeExtraKey('mute') || Phaser.Input.Keyboard.JustDown(this.muteKey)) {
      const muted = gameState.toggleMute();
      proceduralAudio.setMuted(muted);
    }

    const frame = Math.floor(time / 120) % 4;
    for (const b of this.braziers) {
      b.sprite.setTexture(`brazier_${frame}`);
      b.mirror.setTexture(`brazier_${frame}`);
      b.light.intensity = 0.068 + Math.sin(time * 0.011 + b.phase) * 0.012;
    }

    for (const r of this.waterRipples) {
      r.rect.x = r.baseX + Math.sin(time * r.speed + r.phase) * 5;
    }

    const rawDt = Math.min(delta, 50);
    if (this.hitstop.update(rawDt)) {
      this.syncExtras();
      this.renderDebug();
      return;
    }

    this.accumulatorMs += rawDt;
    while (this.accumulatorMs >= this.fixedStepMs) {
      this.fixedStep(this.fixedStepMs);
      this.accumulatorMs -= this.fixedStepMs;
    }

    this.syncExtras();
    this.renderDebug();
  }

  private fixedStep(dtMs: number): void {
    gameState.advanceRunTime(dtMs);
    const nearBossExec =
      this.boss.isExecutionReady() &&
      Math.abs(this.player.sprite.x - this.boss.sprite.x) < 76;

    if (nearBossExec) {
      gameState.setPromptHint('[E] 终结神谕 · PRUNE FIRST ALIGNMENT');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.boss.triggerFinisher();
      }
    } else if (!this.boss.alive && Math.abs(this.player.sprite.x - 42) < 42) {
      gameState.setPromptHint('[E] 返回圣殿外廊');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.leaveToOuterNave();
      }
    } else if (!this.boss.alive) {
      this.player.consumeExtraKey('interact');
      gameState.setPromptHint('神谕已修剪 · 前往左侧石门按 [E] 返回圣殿外廊');
    } else {
      this.player.consumeExtraKey('interact');
      gameState.setPromptHint('');
    }

    this.player.step(dtMs, [this.boss]);
    this.boss.step(dtMs, this.player.sprite.x, this.player.sprite.y);
    if (!this.boss.alive && !this.bossRewardRelic && !gameState.hasDoubleJump) {
      this.bossRewardRelic = new RelicPickup(this, 320, GROUND_Y - 26, 'double_jump');
    }
    this.bossRewardRelic?.update(this.time.now, this, this.player.sprite.x, this.player.sprite.y);
    this.swordWaves.step(dtMs, [this.boss], (waveRect) => {
      for (let i = this.boss.projectiles.length - 1; i >= 0; i--) {
        const p = this.boss.projectiles[i];
        if (!p.slashable) continue;
        const pRect = new Phaser.Geom.Rectangle(p.sprite.x - 7, p.sprite.y - 7, 14, 14);
        if (Phaser.Geom.Intersects.RectangleToRectangle(waveRect, pRect)) {
          this.boss.destroyProjectile(i, true);
        }
      }
    });
    this.resolveCombat(dtMs);

    const sec = dtMs / 1000;
    for (const d of this.dustMotes) {
      d.obj.y -= d.speedY * sec;
      d.obj.x += d.drift * sec;
      if (d.obj.y < 14) {
        d.obj.y = GROUND_Y - 12;
        d.obj.x = Phaser.Math.Between(20, GAME_WIDTH - 20);
      }
    }
  }

  private resolveCombat(dtMs: number): void {
    const playerHurtbox = this.player.getHurtbox();
    const playerSlash = this.player.getActiveSlashBox();

    if (playerSlash) {
      if (
        this.boss.alive &&
        !this.player.hasAlreadyHit(this.boss) &&
        Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, this.boss.getHurtbox())
      ) {
        const hit = this.player.registerHit(this.boss, true);
        this.boss.takeDamage(hit.damage, hit.knockbackX, hit.heavy);
      }

      for (let i = this.boss.projectiles.length - 1; i >= 0; i--) {
        const p = this.boss.projectiles[i];
        if (!p.slashable) continue;
        const pRect = new Phaser.Geom.Rectangle(p.sprite.x - 7, p.sprite.y - 7, 14, 14);
        if (Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, pRect)) {
          this.player.registerHit(p, false);
          this.boss.destroyProjectile(i, true);
          gameState.addFervour(6);
          proceduralAudio.playHit(false);
        }
      }
    }

    // Prayer columns vs Boss
    for (let i = this.prayerBolts.length - 1; i >= 0; i--) {
      const bolt = this.prayerBolts[i];
      bolt.ttlMs -= dtMs;
      const alpha = Math.max(0.15, bolt.ttlMs / 240);
      bolt.sprite.setAlpha(alpha);
      bolt.reflection.setAlpha(alpha * 0.35);
      bolt.light.intensity = alpha * 0.14;
      const boltRect = new Phaser.Geom.Rectangle(
        bolt.sprite.x - 11,
        bolt.sprite.y - 115,
        22,
        230
      );

      if (
        this.boss.alive &&
        !bolt.hitSet.has(this.boss) &&
        Phaser.Geom.Intersects.RectangleToRectangle(boltRect, this.boss.getHurtbox())
      ) {
        bolt.hitSet.add(this.boss);
        this.boss.takeDamage(
          Math.round(38 * gameState.getDamageMultiplier() * gameState.getPrayerMultiplier()),
          0,
          true
        );
      }

      if (bolt.ttlMs <= 0) {
        bolt.sprite.destroy();
        bolt.reflection.destroy();
        bolt.light.destroy();
        this.prayerBolts.splice(i, 1);
      }
    }

    // Boss parryable sweep vs Player
    const sweepBox = this.boss.getActiveSweepHitbox();
    if (sweepBox && Phaser.Geom.Intersects.RectangleToRectangle(sweepBox, playerHurtbox)) {
      if (this.player.canParryFrom(this.boss.sprite.x)) {
        this.player.onParrySuccess(this.boss);
        this.boss.markSweepHitDone();
      } else if (!this.player.isInvulnerable()) {
        const kb = Math.sign(this.player.sprite.x - this.boss.sprite.x) * 165;
        this.player.takeDamage(24, kb);
        this.boss.markSweepHitDone();
      }
    }

    // Boss horizontal laser vs Player
    const laserBox = this.boss.getActiveLaserHitbox();
    if (
      laserBox &&
      Phaser.Geom.Intersects.RectangleToRectangle(laserBox, playerHurtbox) &&
      !this.player.isInvulnerable()
    ) {
      const kb = -this.player.facing * 110;
      this.player.takeDamage(20, kb);
    }

    // Boss projectiles vs Player
    for (let i = this.boss.projectiles.length - 1; i >= 0; i--) {
      const p = this.boss.projectiles[i];
      const pRect = new Phaser.Geom.Rectangle(p.sprite.x - 5, p.sprite.y - 5, 10, 10);
      if (Phaser.Geom.Intersects.RectangleToRectangle(pRect, playerHurtbox)) {
        if (p.slashable && this.player.canParryFrom(p.sprite.x)) {
          this.boss.destroyProjectile(i, true);
          proceduralAudio.playParry();
          gameState.recordParry();
          this.hitstop.trigger(75);
        } else if (!this.player.isInvulnerable()) {
          const kb = Math.sign(this.player.sprite.x - p.sprite.x) * 85;
          this.player.takeDamage(p.damage, kb);
          this.boss.destroyProjectile(i, false);
        }
      }
    }

    // Molten coolant floor pools vs Player
    for (const pool of this.boss.moltenPools) {
      const poolRect = new Phaser.Geom.Rectangle(
        pool.sprite.x - 16,
        pool.sprite.y - 4,
        32,
        8
      );
      if (
        Phaser.Geom.Intersects.RectangleToRectangle(poolRect, playerHurtbox) &&
        !this.player.isInvulnerable()
      ) {
        this.player.takeDamage(pool.damage, -this.player.facing * 75);
      }
    }
  }

  private syncExtras(): void {
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const heightAboveFloor = Math.max(0, GROUND_Y - pBody.bottom);
    this.playerLight.setPosition(this.player.sprite.x, this.player.sprite.y - 6);
    this.playerMirror
      .setTexture(this.player.sprite.texture.key)
      .setFlipX(this.player.sprite.flipX)
      .setPosition(this.player.sprite.x, WATER_LINE_Y + 1 + heightAboveFloor * 0.4)
      .setAlpha(Math.max(0.08, 0.34 - heightAboveFloor * 0.002));

    this.bossMirror
      .setVisible(this.boss.sprite.alpha > 0.05)
      .setPosition(
        this.boss.sprite.x,
        WATER_LINE_Y + 2 + Math.max(0, GROUND_Y - this.boss.sprite.y) * 0.16
      )
      .setAlpha(this.boss.sprite.alpha * 0.22);
  }

  private renderDebug(): void {
    this.debugGraphics.clear();
    if (!gameState.debugVisible) return;

    const ph = this.player.getHurtbox();
    this.debugGraphics.lineStyle(1, 0x44ff88, 0.9);
    this.debugGraphics.strokeRect(ph.x, ph.y, ph.width, ph.height);

    const slash = this.player.getActiveSlashBox();
    if (slash) {
      this.debugGraphics.lineStyle(1, 0x6dc4d6, 1);
      this.debugGraphics.strokeRect(slash.x, slash.y, slash.width, slash.height);
    }

    if (this.boss.alive) {
      const bh = this.boss.getHurtbox();
      this.debugGraphics.lineStyle(1, 0xf0c966, 0.85);
      this.debugGraphics.strokeRect(bh.x, bh.y, bh.width, bh.height);

      const sweep = this.boss.getActiveSweepHitbox();
      if (sweep) {
        this.debugGraphics.lineStyle(1, 0xf0c966, 1);
        this.debugGraphics.strokeRect(sweep.x, sweep.y, sweep.width, sweep.height);
      }
      const laser = this.boss.getActiveLaserHitbox();
      if (laser) {
        this.debugGraphics.lineStyle(1, 0xe62e35, 1);
        this.debugGraphics.strokeRect(laser.x, laser.y, laser.width, laser.height);
      }
    }
  }
}
