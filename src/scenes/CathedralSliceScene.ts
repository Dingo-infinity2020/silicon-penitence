import Phaser from 'phaser';
import {
  GROUND_Y,
  LEVEL_HEIGHT,
  LEVEL_WIDTH,
  PALETTE,
  PALETTE_HEX,
} from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { HitstopManager } from '../core/HitstopManager';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { SwordWaveManager } from '../combat/SwordWaveManager';
import { CalibrationShrine } from '../entities/CalibrationShrine';
import { BreakableProp } from '../entities/BreakableProp';
import { CableMartyr } from '../entities/CableMartyr';
import { EnemyBase } from '../entities/EnemyBase';
import { GuiltFragment } from '../entities/GuiltFragment';
import { HeatsinkFlagellant } from '../entities/HeatsinkFlagellant';
import { PromptCantor } from '../entities/PromptCantor';
import { Player } from '../entities/Player';
import { RelicPickup } from '../entities/RelicPickup';
import { CameraFxManager } from '../graphics/CameraFxManager';
import { NAVE_LAYOUT } from '../levels/RoomDefinitions';
import { buildRoomGeometry, resolveEnemyCombatStep } from '../levels/RoomRuntime';

interface PrayerBolt {
  sprite: Phaser.GameObjects.Sprite;
  reflection: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.PointLight;
  ttlMs: number;
  hitSet: Set<object>;
}

interface WaterReflection {
  source: Phaser.GameObjects.Sprite;
  mirror: Phaser.GameObjects.Image;
  baseGroundY: number;
  maxAlpha: number;
}

const WATER_LINE_Y = GROUND_Y + 24;

export class CathedralSliceScene extends Phaser.Scene {
  private player!: Player;
  private shrines: CalibrationShrine[] = [];
  private shrineMirrors: { shrine: CalibrationShrine; mirror: Phaser.GameObjects.Image }[] = [];
  private relic!: RelicPickup;
  private chaliceRelic!: RelicPickup;
  private guiltFragment: GuiltFragment | null = null;
  private breakables: BreakableProp[] = [];
  private spikeRects: Phaser.Geom.Rectangle[] = [];
  private enemies: EnemyBase[] = [];
  private cantors: PromptCantor[] = [];
  private martyrs: CableMartyr[] = [];
  private braziers: { sprite: Phaser.GameObjects.Sprite; light: Phaser.GameObjects.PointLight; phase: number }[] = [];
  private prayerBolts: PrayerBolt[] = [];
  private swordWaves!: SwordWaveManager;
  private returnFromCrypt = false;

  private playerLight!: Phaser.GameObjects.PointLight;
  private playerMirror!: Phaser.GameObjects.Image;
  private enemyMirrors: WaterReflection[] = [];
  private brazierMirrors: WaterReflection[] = [];
  private waterRipples: { rect: Phaser.GameObjects.Rectangle; baseX: number; speed: number; phase: number }[] = [];
  private mistRibbons: { sprite: Phaser.GameObjects.Image; speedX: number }[] = [];

  private hitstop = new HitstopManager();
  private accumulatorMs = 0;
  private readonly fixedStepMs = 1000 / 60;
  private transitioning = false;

  private debugGraphics!: Phaser.GameObjects.Graphics;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private debugKey!: Phaser.Input.Keyboard.Key;
  private muteKey!: Phaser.Input.Keyboard.Key;
  private dustMotes: { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] = [];

  private returnFromBoss = false;
  private returnFromBelfry = false;

  constructor() {
    super('CathedralSliceScene');
  }

  init(data?: { returnFromBoss?: boolean; returnFromCrypt?: boolean; returnFromBelfry?: boolean }): void {
    this.returnFromBoss = Boolean(data?.returnFromBoss);
    this.returnFromCrypt = Boolean(data?.returnFromCrypt);
    this.returnFromBelfry = Boolean(data?.returnFromBelfry);
  }

  create(): void {
    this.transitioning = false;
    this.hitstop.reset();
    this.swordWaves = new SwordWaveManager(this);
    gameState.setCurrentRoom('nave');
    this.shrines = [];
    this.shrineMirrors = [];
    this.spikeRects = [];
    this.breakables = [];
    this.enemies = [];
    this.cantors = [];
    this.martyrs = [];
    this.braziers = [];
    this.prayerBolts = [];
    this.enemyMirrors = [];
    this.brazierMirrors = [];
    this.waterRipples = [];
    this.mistRibbons = [];
    this.dustMotes = [];

    this.physics.world.setBounds(0, 0, LEVEL_WIDTH, LEVEL_HEIGHT);
    this.cameras.main.setBounds(0, 0, LEVEL_WIDTH, LEVEL_HEIGHT);
    this.cameras.main.setBackgroundColor(PALETTE.voidBg);
    this.cameras.main.fadeIn(320, 7, 5, 8);

    // Goya / Cyber-Baroque chiaroscuro vignette framing the game world + PostFX shockwave controller
    this.cameras.main.filters.internal.addVignette(0.5, 0.46, 0.88, 0.38, 0x050307);
    new CameraFxManager(this);

    this.buildBackdrop();
    const { platforms, oneWayPlatforms, ladders, ledgeZones, spikeRects, breakables } =
      buildRoomGeometry(this, NAVE_LAYOUT);
    this.spikeRects = spikeRects;
    this.breakables = breakables;

    // Two Calibration Shrines: Entrance (x=140) and Pre-Boss Gate (x=1520)
    const shrineStart = new CalibrationShrine(this, 140, GROUND_Y);
    const shrineGate = new CalibrationShrine(this, 1520, GROUND_Y);
    this.shrines = [shrineStart, shrineGate];
    for (const s of this.shrines) {
      const mirror = this.add
        .image(s.x, WATER_LINE_Y + 1, 'shrine_idle')
        .setOrigin(0.5, 0)
        .setFlipY(true)
        .setTint(0xb59564)
        .setAlpha(0.26)
        .setDepth(4);
      this.shrineMirrors.push({ shrine: s, mirror });
    }

    const startX = this.returnFromBoss
      ? 1520
      : this.returnFromBelfry
      ? 690
      : this.returnFromCrypt
      ? 76
      : 140;
    this.player = new Player(this, startX, GROUND_Y - 32, this.hitstop);
    this.player.setCheckpoint(startX, GROUND_Y - 32);
    this.player.setLadders(ladders);
    this.player.setLedgeZones(ledgeZones);
    this.guiltFragment = GuiltFragment.spawnForRoom(this, 'nave');
    this.player.onPrayerCast = (ox, oy, dir) => this.castPrayerColumns(ox, oy, dir);
    this.player.onSwordWave = (ox, oy, dir, dmg) => this.swordWaves.spawn(ox, oy, dir, dmg);

    this.playerLight = this.add
      .pointlight(this.player.sprite.x, this.player.sprite.y - 6, 0x7a481a, 30, 0.04, 0.3)
      .setDepth(7);

    this.playerMirror = this.add
      .image(this.player.sprite.x, WATER_LINE_Y + 1, 'player_idle_0')
      .setOrigin(0.5, 0)
      .setFlipY(true)
      .setTint(0xc2a896)
      .setAlpha(0.34)
      .setDepth(4);

    // Upper Relic Sanctuary collectible on Ledge 2 & Secret Double-Jump Chalice Balcony
    this.relic = new RelicPickup(this, 976, GROUND_Y - 142, 'thorn_core');
    this.chaliceRelic = new RelicPickup(this, 416, GROUND_Y - 156, 'chalice');

    // Populate Phase 1-3 sparring nave (all 3 archetypes from 03_enemies.jpg!)
    const f1 = new HeatsinkFlagellant(this, 530, GROUND_Y - 34);
    const c1 = new PromptCantor(this, 855, GROUND_Y - 128);
    const m1 = new CableMartyr(this, 1090, GROUND_Y - 38);
    const f2 = new HeatsinkFlagellant(this, 1270, GROUND_Y - 34);
    const c2 = new PromptCantor(this, 1380, GROUND_Y - 104);

    this.enemies = [f1, c1, m1, f2, c2];
    this.cantors = [c1, c2];
    this.martyrs = [m1];

    for (const enemy of this.enemies) {
      const mirror = this.add
        .image(enemy.sprite.x, WATER_LINE_Y + 1, enemy.sprite.texture.key)
        .setOrigin(0.5, 0)
        .setFlipY(true)
        .setTint(0x88776e)
        .setAlpha(0.22)
        .setDepth(4);
      this.enemyMirrors.push({
        source: enemy.sprite,
        mirror,
        baseGroundY: GROUND_Y,
        maxAlpha: 0.22,
      });
    }

    this.physics.add.collider(this.player.sprite, platforms);
    this.physics.add.collider(
      this.player.sprite,
      oneWayPlatforms,
      undefined,
      () => this.player.state !== 'LADDER'
    );
    for (const enemy of this.enemies) {
      this.physics.add.collider(enemy.sprite, platforms);
      this.physics.add.collider(enemy.sprite, oneWayPlatforms);
    }

    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);
    this.cameras.main.setFollowOffset(0, 26);

    this.debugGraphics = this.add.graphics().setDepth(30);

    const kb = this.input.keyboard!;
    this.interactKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.debugKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F1);
    this.muteKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);

    this.input.once('pointerdown', () => {
      proceduralAudio.unlock();
      proceduralAudio.setMusicMode('nave');
    });
    kb.once('keydown', () => {
      proceduralAudio.unlock();
      proceduralAudio.setMusicMode('nave');
    });
    proceduralAudio.setMusicMode('nave');

    const onDied = () => {
      this.time.delayedCall(1250, () => {
        for (const e of this.enemies) e.respawn();
        this.guiltFragment?.destroy();
        this.guiltFragment = GuiltFragment.spawnForRoom(this, 'nave');
      });
    };
    GameEvents.on(EVENT_NAMES.PLAYER_DIED, onDied);
    this.events.once('shutdown', () => {
      GameEvents.off(EVENT_NAMES.PLAYER_DIED, onDied);
      this.swordWaves.clear();
    });

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: this.returnFromBoss ? '圣殿外廊 · 封印门前' : '圣殿外廊 · 静默机柜',
      subtitle: 'OUTER NAVE OF SILENT WEIGHTS',
      color: PALETTE_HEX.gold,
      durationMs: 2600,
    });
  }

  private buildBackdrop(): void {
    // 1. Real concept-derived Gothic Basilica parallax backdrop (depth 0)
    for (let x = 320; x < LEVEL_WIDTH; x += 640) {
      this.add
        .image(x, GROUND_Y, 'bg_nave_layer')
        .setOrigin(0.5, 1)
        .setScrollFactor(0.32, 1)
        .setDepth(0);
    }

    // 2. Translucent Gothic Basilica foreground arch bays (parallax 0.55)
    for (let x = 90; x < LEVEL_WIDTH + 180; x += 180) {
      this.add
        .image(x, GROUND_Y, 'cathedral_bay')
        .setOrigin(0.5, 1)
        .setScrollFactor(0.55, 1)
        .setDepth(1);
    }

    for (let x = 220; x < LEVEL_WIDTH - 120; x += 360) {
      this.add
        .image(x, GROUND_Y - 18, 'saint_alcove')
        .setOrigin(0.5, 1)
        .setScrollFactor(0.78, 1)
        .setDepth(2);
    }
    for (let x = 140; x < LEVEL_WIDTH; x += 270) {
      this.add
        .image(x, 0, 'godray_beam')
        .setOrigin(0.5, 0)
        .setScrollFactor(0.78, 1)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(2);
    }

    // Flooded marble basilica floor plane beneath stone causeway
    this.add
      .rectangle(LEVEL_WIDTH / 2, WATER_LINE_Y + 26, LEVEL_WIDTH, 52, 0x080a10)
      .setDepth(3);
    this.add
      .rectangle(LEVEL_WIDTH / 2, WATER_LINE_Y, LEVEL_WIDTH, 1, PALETTE.cyanCold, 0.36)
      .setDepth(5);

    for (let ry = WATER_LINE_Y + 5; ry < LEVEL_HEIGHT - 10; ry += 6) {
      for (let rx = 40; rx < LEVEL_WIDTH; rx += 100) {
        const ripple = this.add
          .rectangle(rx, ry, Phaser.Math.Between(18, 42), 1, PALETTE.cyanCold, 0.18)
          .setDepth(5);
        this.waterRipples.push({
          rect: ripple,
          baseX: rx,
          speed: Phaser.Math.FloatBetween(0.0012, 0.0028),
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    [250, 620, 1060, 1420].forEach((bx, idx) => {
      const light = this.add
        .pointlight(bx, GROUND_Y - 26, 0x9e5318, 48, 0.065, 0.26)
        .setDepth(2);
      const brazier = this.add
        .sprite(bx, GROUND_Y, 'brazier_0')
        .setOrigin(0.5, 1)
        .setDepth(4);
      this.braziers.push({ sprite: brazier, light, phase: idx * 1.7 });

      const mirror = this.add
        .image(bx, WATER_LINE_Y + 1, 'brazier_0')
        .setOrigin(0.5, 0)
        .setFlipY(true)
        .setTint(PALETTE.goldBright)
        .setAlpha(0.36)
        .setDepth(4);
      this.brazierMirrors.push({
        source: brazier,
        mirror,
        baseGroundY: GROUND_Y,
        maxAlpha: 0.36,
      });
    });

    // West Coolant Crypt iron gate at far left (x = 42)
    this.add
      .pointlight(42, GROUND_Y - 58, PALETTE.cyanCold, 48, 0.08, 0.25)
      .setDepth(2);
    this.add
      .rectangle(42, GROUND_Y - 62, 50, 124, 0x10141c)
      .setStrokeStyle(1, PALETTE.verdigris)
      .setDepth(3);
    this.add
      .text(42, GROUND_Y - 134, '冷却回廊入口', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.cyanGlow,
      })
      .setOrigin(0.5)
      .setDepth(4);

    // Server Belfry Vertical Tower Archway (x = 690)
    this.add
      .pointlight(690, GROUND_Y - 58, PALETTE.gold, 42, 0.065, 0.25)
      .setDepth(2);
    this.add
      .rectangle(690, GROUND_Y - 58, 46, 116, 0x121016)
      .setStrokeStyle(1, PALETTE.bronze)
      .setDepth(3);
    this.add
      .text(690, GROUND_Y - 126, '机柜钟楼入口', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.gold,
      })
      .setOrigin(0.5)
      .setDepth(4);

    // Boss Sanctum Gate at far right end
    const gateX = 1670;
    this.add
      .pointlight(gateX, GROUND_Y - 88, PALETTE.oracleRed, 52, 0.075, 0.24)
      .setDepth(2);
    this.add
      .rectangle(gateX, GROUND_Y - 78, 76, 156, 0x141118)
      .setStrokeStyle(2, PALETTE.bronze)
      .setDepth(3);
    this.add
      .rectangle(gateX, GROUND_Y - 78, 66, 146, 0x0d0b10)
      .setStrokeStyle(1, PALETTE.bronzeDark)
      .setDepth(3);
    this.add
      .circle(gateX, GROUND_Y - 88, 17, PALETTE.crimsonDark)
      .setStrokeStyle(2, PALETTE.gold)
      .setDepth(4);
    this.add
      .circle(gateX, GROUND_Y - 88, 5, PALETTE.oracleRed, 0.9)
      .setDepth(4);
    this.add
      .text(gateX, GROUND_Y - 172, '首代对齐者封印门', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.gold,
      })
      .setOrigin(0.5)
      .setDepth(4);

    for (let mx = 80; mx < LEVEL_WIDTH; mx += 260) {
      const mist = this.add
        .image(mx, GROUND_Y - 12, 'mist_ribbon')
        .setAlpha(0.55)
        .setDepth(9);
      this.mistRibbons.push({
        sprite: mist,
        speedX: Phaser.Math.FloatBetween(6, 14),
      });
    }

    for (let i = 0; i < 42; i++) {
      const m = this.add
        .image(
          Phaser.Math.Between(20, LEVEL_WIDTH - 20),
          Phaser.Math.Between(24, GROUND_Y - 12),
          'pixel_dot'
        )
        .setAlpha(Phaser.Math.FloatBetween(0.18, 0.5))
        .setTint(i % 3 === 0 ? PALETTE.cyanGlow : PALETTE.gold)
        .setDepth(14);
      this.dustMotes.push({
        obj: m,
        speedY: Phaser.Math.FloatBetween(4, 12),
        drift: Phaser.Math.FloatBetween(-5, 5),
      });
    }
  }

  private castPrayerColumns(originX: number, originY: number, dir: -1 | 1): void {
    [46, 92, 138].forEach((offset, idx) => {
      this.time.delayedCall(idx * 85, () => {
        const bx = originX + dir * offset;
        const boltSprite = this.add
          .sprite(bx, originY - 84, 'prayer_pillar')
          .setDepth(13);
        const reflection = this.add
          .image(bx, WATER_LINE_Y + 1, 'prayer_pillar')
          .setOrigin(0.5, 0)
          .setFlipY(true)
          .setDisplaySize(24, 40)
          .setTint(PALETTE.goldBright)
          .setAlpha(0.35)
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

  private enterCrypt(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(320, 5, 8, 12);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('CoolantCryptScene');
    });
  }

  private enterBelfry(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(320, 7, 5, 8);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('BelfryTowerScene');
    });
  }

  private enterBossSanctum(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    proceduralAudio.playBossPhase();
    this.cameras.main.fadeOut(340, 7, 5, 8);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('BossSanctumScene');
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
      b.light.intensity = 0.065 + Math.sin(time * 0.011 + b.phase) * 0.012;
    }
    for (const s of this.shrines) {
      s.update(time);
    }

    for (const r of this.waterRipples) {
      r.rect.x = r.baseX + Math.sin(time * r.speed + r.phase) * 5;
    }

    const rawDt = Math.min(delta, 50);
    if (this.hitstop.update(rawDt)) {
      this.syncVisualExtras();
      this.renderDebug();
      return;
    }

    this.accumulatorMs += rawDt;
    while (this.accumulatorMs >= this.fixedStepMs) {
      this.fixedStep(this.fixedStepMs);
      this.accumulatorMs -= this.fixedStepMs;
    }

    this.syncVisualExtras();
    this.renderDebug();
  }

  private fixedStep(dtMs: number): void {
    gameState.advanceRunTime(dtMs);
    this.guiltFragment?.update(this.time.now);
    const playerBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const execTarget = this.enemies.find(
      (e) =>
        e.canBeExecuted() &&
        Math.abs(e.sprite.x - this.player.sprite.x) < 48 &&
        Math.abs(e.sprite.y - this.player.sprite.y) < 48
    );
    const nearGuilt = this.guiltFragment?.isPlayerNear(
      this.player.sprite.x,
      playerBody.bottom
    );
    const nearShrine = this.shrines.find((s) =>
      s.isPlayerNear(this.player.sprite.x, playerBody.bottom)
    );
    const nearCryptDoor = Math.abs(this.player.sprite.x - 42) < 42;
    const nearBelfryDoor =
      Math.abs(this.player.sprite.x - 690) < 38 && playerBody.bottom >= GROUND_Y - 12;
    const nearGate = Math.abs(this.player.sprite.x - 1670) < 54;
    const nearSecretStep =
      !gameState.hasDoubleJump &&
      !gameState.hasChalice &&
      Math.abs(this.player.sprite.x - 320) < 48 &&
      playerBody.bottom <= GROUND_Y - 40;

    if (execTarget) {
      gameState.setPromptHint('[E] 处决净化 · 恢复 +15 生命与 +28 算力');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.player.executeEnemy(execTarget);
      }
    } else if (nearGuilt && this.guiltFragment) {
      gameState.setPromptHint('[E] 回收罪孽残骸 · 解除算力封锁并恢复');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.guiltFragment.reclaim(this);
        this.guiltFragment = null;
      }
    } else if (nearCryptDoor) {
      gameState.setPromptHint('[E] 踏入地下冷却回廊 · COOLANT CRYPTS');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.enterCrypt();
      }
    } else if (nearBelfryDoor) {
      gameState.setPromptHint('[E] 登临机柜钟楼 · SERVER BELFRY');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.enterBelfry();
      }
    } else if (nearShrine) {
      gameState.setPromptHint('[E] 跪拜校准龛 · 恢复生命与重置造物');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        nearShrine.activate(this);
        this.guiltFragment?.destroy();
        this.guiltFragment = null;
        this.player.setCheckpoint(nearShrine.x, GROUND_Y - 32);
        for (const e of this.enemies) e.respawn();
        for (const bp of this.breakables) bp.respawn();
      }
    } else if (nearGate) {
      gameState.setPromptHint(
        gameState.bossDefeated
          ? '[E] 再次踏入首代对齐者圣殿'
          : '[E] 踏入封印门 · 挑战首代对齐者（Boss战）'
      );
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.enterBossSanctum();
      }
    } else if (nearSecretStep) {
      gameState.setPromptHint('上方藏有原初权重圣杯 · 击败首代对齐者解锁【二段跳】后可登顶');
      this.player.consumeExtraKey('interact');
    } else {
      this.player.consumeExtraKey('interact');
      gameState.setPromptHint('');
    }

    this.relic.update(this.time.now, this, this.player.sprite.x, this.player.sprite.y);
    this.chaliceRelic.update(this.time.now, this, this.player.sprite.x, this.player.sprite.y);
    this.player.step(dtMs, this.enemies);

    for (const enemy of this.enemies) {
      enemy.step(dtMs, this.player.sprite.x, this.player.sprite.y);
    }

    for (const cantor of this.cantors) {
      cantor.stepProjectiles(dtMs);
    }
    for (const martyr of this.martyrs) {
      martyr.stepSpikes(dtMs);
    }

    this.swordWaves.step(dtMs, this.enemies, (waveRect) => {
      for (const cantor of this.cantors) {
        for (let i = cantor.projectiles.length - 1; i >= 0; i--) {
          const orb = cantor.projectiles[i];
          const orbRect = new Phaser.Geom.Rectangle(orb.sprite.x - 6, orb.sprite.y - 6, 12, 12);
          if (Phaser.Geom.Intersects.RectangleToRectangle(waveRect, orbRect)) {
            cantor.destroyProjectile(i, true);
          }
        }
      }
    });

    this.resolveCombat(dtMs);
    this.stepAtmosphere(dtMs);
  }

  private syncVisualExtras(): void {
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const heightAboveFloor = Math.max(0, GROUND_Y - pBody.bottom);
    this.playerLight.setPosition(this.player.sprite.x, this.player.sprite.y - 6);
    this.playerMirror
      .setTexture(this.player.sprite.texture.key)
      .setFlipX(this.player.sprite.flipX)
      .setPosition(this.player.sprite.x, WATER_LINE_Y + 1 + heightAboveFloor * 0.4)
      .setAlpha(Math.max(0.08, 0.34 - heightAboveFloor * 0.002));

    for (const sm of this.shrineMirrors) {
      sm.mirror
        .setTexture(sm.shrine.isLit() ? 'shrine_lit' : 'shrine_idle')
        .setAlpha(sm.shrine.isLit() ? 0.38 : 0.24);
    }

    for (const bm of this.brazierMirrors) {
      bm.mirror.setTexture(bm.source.texture.key);
    }

    for (const em of this.enemyMirrors) {
      if (!em.source.visible) {
        em.mirror.setVisible(false);
        continue;
      }
      const eBody = em.source.body as Phaser.Physics.Arcade.Body;
      const eHeight = Math.max(0, GROUND_Y - eBody.bottom);
      em.mirror
        .setVisible(true)
        .setTexture(em.source.texture.key)
        .setFlipX(em.source.flipX)
        .setPosition(em.source.x, WATER_LINE_Y + 1 + eHeight * 0.4)
        .setAlpha(Math.max(0.04, em.maxAlpha - eHeight * 0.0015));
    }
  }

  private resolveCombat(dtMs: number): void {
    resolveEnemyCombatStep(
      this,
      dtMs,
      this.player,
      this.hitstop,
      this.enemies,
      this.cantors,
      this.martyrs,
      this.prayerBolts,
      this.spikeRects,
      this.breakables,
      () => {
        this.guiltFragment?.reclaim(this);
        this.guiltFragment = null;
      },
      this.guiltFragment?.isActive() ? this.guiltFragment.getHitbox() : null
    );
  }

  private stepAtmosphere(dtMs: number): void {
    const sec = dtMs / 1000;
    for (const d of this.dustMotes) {
      d.obj.y -= d.speedY * sec;
      d.obj.x += d.drift * sec;
      if (d.obj.y < 16) {
        d.obj.y = GROUND_Y - 12;
        d.obj.x = Phaser.Math.Between(20, LEVEL_WIDTH - 20);
      }
    }
    for (const m of this.mistRibbons) {
      m.sprite.x -= m.speedX * sec;
      if (m.sprite.x < -80) {
        m.sprite.x = LEVEL_WIDTH + 80;
      }
    }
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

    for (const sr of this.spikeRects) {
      this.debugGraphics.lineStyle(1, 0xe62e35, 0.85);
      this.debugGraphics.strokeRect(sr.x, sr.y, sr.width, sr.height);
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const eh = e.getHurtbox();
      this.debugGraphics.lineStyle(1, 0xf0c966, 0.8);
      this.debugGraphics.strokeRect(eh.x, eh.y, eh.width, eh.height);
      const atk = e.getActiveAttack();
      if (atk) {
        this.debugGraphics.lineStyle(1, atk.parryable ? 0xf0c966 : 0xe62e35, 1);
        this.debugGraphics.strokeRect(atk.rect.x, atk.rect.y, atk.rect.width, atk.rect.height);
      }
    }
  }
}
