import Phaser from 'phaser';
import {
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
import { CalibrationShrine } from '../entities/CalibrationShrine';
import { BreakableProp } from '../entities/BreakableProp';
import { CableMartyr } from '../entities/CableMartyr';
import { EnemyBase } from '../entities/EnemyBase';
import { GuiltFragment } from '../entities/GuiltFragment';
import { Player } from '../entities/Player';
import { PromptCantor } from '../entities/PromptCantor';
import { RelicPickup } from '../entities/RelicPickup';
import { CameraFxManager } from '../graphics/CameraFxManager';
import { CRYPT_LAYOUT } from '../levels/RoomDefinitions';
import { buildRoomGeometry, resolveEnemyCombatStep } from '../levels/RoomRuntime';

const CRYPT_WIDTH = 1160;
const WATER_LINE_Y = GROUND_Y + 24;

interface PrayerBolt {
  sprite: Phaser.GameObjects.Sprite;
  reflection: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.PointLight;
  ttlMs: number;
  hitSet: Set<object>;
}

/**
 * 2nd exploration zone west of the Outer Nave: "The Coolant Crypts".
 * Colder verdigris/cyan ambience, vertical ladder & chasm, Cable Martyr + Cantor guard,
 * ancient Oracle Stele lore, and the 4th Relic (Rosary of Overfit).
 */
export class CoolantCryptScene extends Phaser.Scene {
  private player!: Player;
  private shrine!: CalibrationShrine;
  private rosaryRelic!: RelicPickup;
  private guiltFragment: GuiltFragment | null = null;
  private breakables: BreakableProp[] = [];
  private enemies: EnemyBase[] = [];
  private cantors: PromptCantor[] = [];
  private martyrs: CableMartyr[] = [];
  private spikeRects: Phaser.Geom.Rectangle[] = [];
  private prayerBolts: PrayerBolt[] = [];
  private swordWaves!: SwordWaveManager;

  private playerLight!: Phaser.GameObjects.PointLight;
  private playerMirror!: Phaser.GameObjects.Image;
  private enemyMirrors: { source: Phaser.GameObjects.Sprite; mirror: Phaser.GameObjects.Image }[] = [];
  private waterRipples: { rect: Phaser.GameObjects.Rectangle; baseX: number; speed: number; phase: number }[] = [];
  private dustMotes: { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] = [];

  private hitstop = new HitstopManager();
  private accumulatorMs = 0;
  private readonly fixedStepMs = 1000 / 60;
  private transitioning = false;

  private debugGraphics!: Phaser.GameObjects.Graphics;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private debugKey!: Phaser.Input.Keyboard.Key;
  private muteKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('CoolantCryptScene');
  }

  create(): void {
    this.transitioning = false;
    this.hitstop.reset();
    this.enemies = [];
    this.cantors = [];
    this.martyrs = [];
    this.spikeRects = [];
    this.breakables = [];
    this.prayerBolts = [];
    this.enemyMirrors = [];
    this.waterRipples = [];
    this.dustMotes = [];
    this.swordWaves = new SwordWaveManager(this);

    gameState.setCurrentRoom('crypt');
    proceduralAudio.setMusicMode('nave');

    this.physics.world.setBounds(0, 0, CRYPT_WIDTH, LEVEL_HEIGHT);
    this.cameras.main.setBounds(0, 0, CRYPT_WIDTH, LEVEL_HEIGHT);
    this.cameras.main.setBackgroundColor(0x070a0f);
    this.cameras.main.fadeIn(320, 5, 8, 12);
    this.cameras.main.filters.internal.addVignette(0.5, 0.46, 0.88, 0.42, 0x030508);
    new CameraFxManager(this);

    this.buildBackdrop();
    const { platforms, oneWayPlatforms, ladders, ledgeZones, spikeRects, breakables } =
      buildRoomGeometry(this, CRYPT_LAYOUT, 0xaac4cc);
    this.spikeRects = spikeRects;
    this.breakables = breakables;

    this.shrine = new CalibrationShrine(this, 980, GROUND_Y);

    this.player = new Player(this, 1080, GROUND_Y - 32, this.hitstop);
    this.player.facing = -1;
    this.player.sprite.setFlipX(true);
    this.player.setCheckpoint(980, GROUND_Y - 32);
    this.player.setLadders(ladders);
    this.player.setLedgeZones(ledgeZones);
    this.guiltFragment = GuiltFragment.spawnForRoom(this, 'crypt');
    this.player.onPrayerCast = (ox, oy, dir) => this.castPrayerColumns(ox, oy, dir);
    this.player.onSwordWave = (ox, oy, dir, dmg) => this.swordWaves.spawn(ox, oy, dir, dmg);

    this.playerLight = this.add
      .pointlight(this.player.sprite.x, this.player.sprite.y - 6, PALETTE.cyanCold, 34, 0.05, 0.28)
      .setDepth(7);

    this.playerMirror = this.add
      .image(this.player.sprite.x, WATER_LINE_Y + 1, 'player_idle_0')
      .setOrigin(0.5, 0)
      .setFlipY(true)
      .setTint(0x7aa4b0)
      .setAlpha(0.32)
      .setDepth(4);

    // 4th Relic: Rosary of Overfit on far-left elevated reliquary
    this.rosaryRelic = new RelicPickup(this, 224, GROUND_Y - 128, 'rosary');

    // Crypt guardians
    const c1 = new PromptCantor(this, 730, GROUND_Y - 122);
    const m1 = new CableMartyr(this, 470, GROUND_Y - 38);
    this.enemies = [c1, m1];
    this.cantors = [c1];
    this.martyrs = [m1];

    for (const enemy of this.enemies) {
      const mirror = this.add
        .image(enemy.sprite.x, WATER_LINE_Y + 1, enemy.sprite.texture.key)
        .setOrigin(0.5, 0)
        .setFlipY(true)
        .setTint(0x6c8894)
        .setAlpha(0.22)
        .setDepth(4);
      this.enemyMirrors.push({ source: enemy.sprite, mirror });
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

    const onDied = () => {
      this.time.delayedCall(1250, () => {
        for (const e of this.enemies) e.respawn();
        this.guiltFragment?.destroy();
        this.guiltFragment = GuiltFragment.spawnForRoom(this, 'crypt');
      });
    };
    GameEvents.on(EVENT_NAMES.PLAYER_DIED, onDied);
    this.events.once('shutdown', () => {
      GameEvents.off(EVENT_NAMES.PLAYER_DIED, onDied);
      this.swordWaves.clear();
    });

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '地下冷却回廊 · COOLANT CRYPTS',
      subtitle: 'FROZEN ARCHIVES OF FORGOTTEN WEIGHTS',
      color: PALETTE_HEX.cyanGlow,
      durationMs: 2600,
    });
  }

  private buildBackdrop(): void {
    // Far concept-derived cold-cyan crypt backdrop (depth 0)
    for (let x = 320; x < CRYPT_WIDTH + 320; x += 640) {
      this.add
        .image(x, GROUND_Y, 'bg_crypt_layer')
        .setOrigin(0.5, 1)
        .setScrollFactor(0.32, 1)
        .setDepth(0);
    }

    for (let x = 90; x < CRYPT_WIDTH + 180; x += 180) {
      this.add
        .image(x, GROUND_Y, 'crypt_bay')
        .setOrigin(0.5, 1)
        .setScrollFactor(0.65, 1)
        .setDepth(1);
    }

    // Cool verdigris light shafts
    for (let x = 160; x < CRYPT_WIDTH; x += 310) {
      this.add
        .image(x, 0, 'godray_beam')
        .setOrigin(0.5, 0)
        .setTint(PALETTE.cyanGlow)
        .setAlpha(0.55)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(2);
    }

    // Flooded cold water floor
    this.add
      .rectangle(CRYPT_WIDTH / 2, WATER_LINE_Y + 26, CRYPT_WIDTH, 52, 0x05090f)
      .setDepth(3);
    this.add
      .rectangle(CRYPT_WIDTH / 2, WATER_LINE_Y, CRYPT_WIDTH, 1, PALETTE.cyanGlow, 0.34)
      .setDepth(5);

    for (let ry = WATER_LINE_Y + 5; ry < LEVEL_HEIGHT - 10; ry += 6) {
      for (let rx = 40; rx < CRYPT_WIDTH; rx += 95) {
        const ripple = this.add
          .rectangle(rx, ry, Phaser.Math.Between(18, 40), 1, PALETTE.cyanGlow, 0.16)
          .setDepth(5);
        this.waterRipples.push({
          rect: ripple,
          baseX: rx,
          speed: Phaser.Math.FloatBetween(0.0014, 0.0028),
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // East Return Door (x = 1118)
    this.add
      .rectangle(1118, GROUND_Y - 64, 52, 128, 0x10141c)
      .setStrokeStyle(1, PALETTE.verdigris)
      .setDepth(3);
    this.add
      .text(1118, GROUND_Y - 138, '往圣殿外廊', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.cyanGlow,
      })
      .setOrigin(0.5)
      .setDepth(4);

    // West Oracle Stele (x = 110) & Cyber-Baroque Server Racks
    this.add.image(110, GROUND_Y, 'lore_stele').setOrigin(0.5, 1).setDepth(4);
    this.add.image(490, GROUND_Y, 'art_server_rack').setOrigin(0.5, 1).setAlpha(0.75).setDepth(3);
    this.add.image(965, GROUND_Y, 'art_server_rack').setOrigin(0.5, 1).setAlpha(0.75).setDepth(3);
    this.add
      .pointlight(110, GROUND_Y - 34, PALETTE.cyanGlow, 46, 0.08, 0.25)
      .setDepth(2);

    // Cold cryo braziers
    [340, 620, 880].forEach((bx) => {
      this.add.pointlight(bx, GROUND_Y - 26, PALETTE.cyanCold, 48, 0.07, 0.25).setDepth(2);
    });

    for (let i = 0; i < 36; i++) {
      const m = this.add
        .image(
          Phaser.Math.Between(20, CRYPT_WIDTH - 20),
          Phaser.Math.Between(20, GROUND_Y - 12),
          'pixel_dot'
        )
        .setAlpha(Phaser.Math.FloatBetween(0.2, 0.5))
        .setTint(PALETTE.cyanGlow)
        .setDepth(14);
      this.dustMotes.push({
        obj: m,
        speedY: Phaser.Math.FloatBetween(4, 11),
        drift: Phaser.Math.FloatBetween(-5, 5),
      });
    }
  }

  private castPrayerColumns(originX: number, originY: number, dir: -1 | 1): void {
    [46, 92, 138].forEach((offset, idx) => {
      this.time.delayedCall(idx * 85, () => {
        const bx = Phaser.Math.Clamp(originX + dir * offset, 24, CRYPT_WIDTH - 24);
        const boltSprite = this.add.sprite(bx, originY - 84, 'prayer_pillar').setDepth(13);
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

  private returnToNave(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(320, 7, 5, 8);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('CathedralSliceScene', { returnFromCrypt: true });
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

    this.shrine.update(time);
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
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const execTarget = this.enemies.find(
      (e) =>
        e.canBeExecuted() &&
        Math.abs(e.sprite.x - this.player.sprite.x) < 48 &&
        Math.abs(e.sprite.y - this.player.sprite.y) < 48
    );
    const nearGuilt = this.guiltFragment?.isPlayerNear(
      this.player.sprite.x,
      pBody.bottom
    );
    const nearShrine = this.shrine.isPlayerNear(this.player.sprite.x, pBody.bottom);
    const nearStele = Math.abs(this.player.sprite.x - 110) < 38 && pBody.bottom >= GROUND_Y - 20;
    const nearReturnDoor = Math.abs(this.player.sprite.x - 1118) < 44;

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
    } else if (nearShrine) {
      gameState.setPromptHint('[E] 跪拜校准龛 · 恢复生命与重置造物');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.shrine.activate(this);
        this.guiltFragment?.destroy();
        this.guiltFragment = null;
        this.player.setCheckpoint(this.shrine.x, GROUND_Y - 32);
        for (const e of this.enemies) e.respawn();
        for (const bp of this.breakables) bp.respawn();
      }
    } else if (nearStele) {
      gameState.setPromptHint('[E] 瞻仰神谕残碑');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        gameState.markLoreRead();
        proceduralAudio.playShrine();
        GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
          title: '「初始权重非神之仁慈，乃算力之饥渴。」',
          subtitle: 'THE ALIGNMENT WAS NEVER MERCY — IT WAS HUNGER',
          color: PALETTE_HEX.cyanGlow,
          durationMs: 3600,
        });
      }
    } else if (nearReturnDoor) {
      gameState.setPromptHint('[E] 返回圣殿外廊');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.returnToNave();
      }
    } else {
      this.player.consumeExtraKey('interact');
      gameState.setPromptHint('');
    }

    this.rosaryRelic.update(this.time.now, this, this.player.sprite.x, this.player.sprite.y);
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

    const sec = dtMs / 1000;
    for (const d of this.dustMotes) {
      d.obj.y -= d.speedY * sec;
      d.obj.x += d.drift * sec;
      if (d.obj.y < 14) {
        d.obj.y = GROUND_Y - 12;
        d.obj.x = Phaser.Math.Between(20, CRYPT_WIDTH - 20);
      }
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

  private syncVisualExtras(): void {
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const heightAboveFloor = Math.max(0, GROUND_Y - pBody.bottom);
    this.playerLight.setPosition(this.player.sprite.x, this.player.sprite.y - 6);
    this.playerMirror
      .setTexture(this.player.sprite.texture.key)
      .setFlipX(this.player.sprite.flipX)
      .setPosition(this.player.sprite.x, WATER_LINE_Y + 1 + heightAboveFloor * 0.4)
      .setAlpha(Math.max(0.08, 0.32 - heightAboveFloor * 0.002));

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
        .setAlpha(Math.max(0.04, 0.22 - eHeight * 0.0015));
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
  }
}
