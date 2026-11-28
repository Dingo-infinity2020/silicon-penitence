import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { HitstopManager } from '../core/HitstopManager';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { SwordWaveManager } from '../combat/SwordWaveManager';
import { CalibrationShrine } from '../entities/CalibrationShrine';
import { EnemyBase } from '../entities/EnemyBase';
import { GuiltFragment } from '../entities/GuiltFragment';
import { Player } from '../entities/Player';
import { PromptCantor } from '../entities/PromptCantor';
import { RelicPickup } from '../entities/RelicPickup';
import { WardSentinel } from '../entities/WardSentinel';
import { CameraFxManager } from '../graphics/CameraFxManager';
import { BELFRY_GROUND_Y, BELFRY_LAYOUT } from '../levels/RoomDefinitions';
import {
  buildRoomGeometry,
  PrayerBolt,
  resolveEnemyCombatStep,
} from '../levels/RoomRuntime';

const WATER_LINE_Y = BELFRY_GROUND_Y + 24;

const SISTER_NULL_LINES = [
  {
    title: '「钟声非祈求怜悯，乃校剪冗杂算力的铁律节拍。」',
    sub: 'SISTER NULL · 盲眼运维修女',
  },
  {
    title: '「铁律盾卫正面坚不可摧——以滑铲穿背，或弹反金光吧。」',
    sub: 'SISTER NULL · 战技箴言',
  },
  {
    title: '「拉响青铜钟闸即可降下捷径长梯，并取走余烬钟印。」',
    sub: 'SISTER NULL · 圣骸指引',
  },
];

/**
 * 3rd exploration zone north/above the Outer Nave: "Server Belfry" (840 x 680).
 * Vertical platforming tower featuring Ward Sentinel shield elites, breakable prayer urns,
 * Sister Null NPC dialogue, a shortcut bell lever, and the 5th Relic (Ember Bell Seal).
 */
export class BelfryTowerScene extends Phaser.Scene {
  private player!: Player;
  private shrine!: CalibrationShrine;
  private guiltFragment: GuiltFragment | null = null;
  private bellSealRelic: RelicPickup | null = null;
  private leverSprite!: Phaser.GameObjects.Image;
  private shortcutLadderBuilt = false;
  private sisterDialogueIdx = 0;

  private enemies: EnemyBase[] = [];
  private cantors: PromptCantor[] = [];
  private sentinels: WardSentinel[] = [];
  private prayerBolts: PrayerBolt[] = [];
  private breakables: import('../entities/BreakableProp').BreakableProp[] = [];
  private swordWaves!: SwordWaveManager;

  private playerLight!: Phaser.GameObjects.PointLight;
  private playerMirror!: Phaser.GameObjects.Image;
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
    super('BelfryTowerScene');
  }

  create(): void {
    this.transitioning = false;
    this.hitstop.reset();
    this.enemies = [];
    this.cantors = [];
    this.sentinels = [];
    this.prayerBolts = [];
    this.breakables = [];
    this.dustMotes = [];
    this.shortcutLadderBuilt = false;
    this.bellSealRelic = null;
    this.swordWaves = new SwordWaveManager(this);

    gameState.setCurrentRoom('belfry');
    proceduralAudio.setMusicMode('nave');

    const { width, height, groundY } = BELFRY_LAYOUT;
    this.physics.world.setBounds(0, 0, width, height);
    this.cameras.main.setBounds(0, 0, width, height);
    this.cameras.main.setBackgroundColor(PALETTE.voidBg);
    this.cameras.main.fadeIn(320, 7, 5, 8);
    this.cameras.main.filters.internal.addVignette(0.5, 0.46, 0.88, 0.4, 0x050307);
    new CameraFxManager(this);

    this.buildBackdrop();
    const geom = buildRoomGeometry(this, BELFRY_LAYOUT, 0xbba892);
    this.breakables = geom.breakables;

    this.shrine = new CalibrationShrine(this, 195, groundY);

    this.player = new Player(this, 108, groundY - 32, this.hitstop);
    this.player.setCheckpoint(195, groundY - 32);
    this.player.setLadders(geom.ladders);
    this.player.setLedgeZones(geom.ledgeZones);
    this.player.onPrayerCast = (ox, oy, dir) => this.castPrayerColumns(ox, oy, dir);
    this.player.onSwordWave = (ox, oy, dir, dmg) => this.swordWaves.spawn(ox, oy, dir, dmg);

    if (gameState.belfryLeverPulled) {
      this.spawnShortcutChainLadder(geom.ladders);
      if (!gameState.hasBellSeal) {
        this.bellSealRelic = new RelicPickup(this, 535, groundY - 404, 'bell_seal');
      }
    }

    this.guiltFragment = GuiltFragment.spawnForRoom(this, 'belfry');

    this.playerLight = this.add
      .pointlight(this.player.sprite.x, this.player.sprite.y - 6, 0x8c561e, 32, 0.05, 0.28)
      .setDepth(7);

    this.playerMirror = this.add
      .image(this.player.sprite.x, WATER_LINE_Y + 1, 'player_idle_0')
      .setOrigin(0.5, 0)
      .setFlipY(true)
      .setTint(0xc2a896)
      .setAlpha(0.28)
      .setDepth(4);

    // Belfry defenders: Shield Sentinels on Tier 3 & Summit + Cantor sniper on mid tier
    const s1 = new WardSentinel(this, 360, groundY - 294);
    const c1 = new PromptCantor(this, 635, groundY - 210);
    const s2 = new WardSentinel(this, 495, groundY - 410);
    this.enemies = [s1, c1, s2];
    this.sentinels = [s1, s2];
    this.cantors = [c1];

    this.physics.add.collider(this.player.sprite, geom.platforms);
    this.physics.add.collider(
      this.player.sprite,
      geom.oneWayPlatforms,
      undefined,
      () => this.player.state !== 'LADDER'
    );
    for (const enemy of this.enemies) {
      this.physics.add.collider(enemy.sprite, geom.platforms);
      this.physics.add.collider(enemy.sprite, geom.oneWayPlatforms);
    }

    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);
    this.cameras.main.setFollowOffset(0, 12);

    this.debugGraphics = this.add.graphics().setDepth(30);
    const kb = this.input.keyboard!;
    this.interactKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.debugKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F1);
    this.muteKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);

    const onDied = () => {
      this.time.delayedCall(1250, () => {
        for (const e of this.enemies) e.respawn();
        this.guiltFragment?.destroy();
        this.guiltFragment = GuiltFragment.spawnForRoom(this, 'belfry');
      });
    };
    GameEvents.on(EVENT_NAMES.PLAYER_DIED, onDied);
    this.events.once('shutdown', () => {
      GameEvents.off(EVENT_NAMES.PLAYER_DIED, onDied);
      this.swordWaves.clear();
    });

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '机柜钟楼 · SERVER BELFRY',
      subtitle: 'ASCENDING CHIMES OF THE WARD SENTINELS',
      color: PALETTE_HEX.goldBright,
      durationMs: 2600,
    });
  }

  private buildBackdrop(): void {
    const { width, height, groundY } = BELFRY_LAYOUT;
    for (let y = 286; y <= height; y += 286) {
      for (let x = 320; x < width + 320; x += 640) {
        this.add
          .image(x, y, 'bg_belfry_layer')
          .setOrigin(0.5, 1)
          .setScrollFactor(0.35, 0.55)
          .setDepth(0);
      }
    }
    for (let y = groundY; y > 0; y -= 296) {
      for (let x = 90; x < width + 180; x += 180) {
        this.add
          .image(x, y, 'cathedral_bay')
          .setOrigin(0.5, 1)
          .setScrollFactor(0.65, 0.85)
          .setDepth(1);
      }
    }

    // Hanging vertical bronze bell monoliths in background
    [220, 440, 660].forEach((mx) => {
      this.add.image(mx, 160, 'server_monolith').setAlpha(0.55).setDepth(2);
    });

    // Bottom exit gate back to Outer Nave (x = 56, y = groundY)
    this.add
      .rectangle(56, groundY - 62, 50, 124, 0x10141c)
      .setStrokeStyle(1, PALETTE.bronze)
      .setDepth(3);
    this.add
      .text(56, groundY - 134, '返回圣殿外廊', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.gold,
      })
      .setOrigin(0.5)
      .setDepth(4);

    // Flooded bottom floor pool
    this.add
      .rectangle(width / 2, WATER_LINE_Y + 28, width, 56, 0x07090f)
      .setDepth(3);
    this.add
      .rectangle(width / 2, WATER_LINE_Y, width, 1, PALETTE.cyanCold, 0.32)
      .setDepth(5);

    // Summit NPC "Sister Null" + Bronze Bell Lever on Tier 5 (y = groundY - 379)
    const summitY = groundY - 379;
    this.add
      .image(660, summitY, 'npc_nun')
      .setOrigin(0.5, 1)
      .setDisplaySize(40, 62)
      .setDepth(5);
    this.add
      .pointlight(660, summitY - 36, PALETTE.goldBright, 44, 0.08, 0.24)
      .setDepth(3);
    this.add
      .text(660, summitY - 70, '盲眼修女', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5)
      .setDepth(6);

    this.leverSprite = this.add
      .image(585, summitY, gameState.belfryLeverPulled ? 'lever_on' : 'lever_off')
      .setOrigin(0.5, 1)
      .setDepth(5);

    for (let i = 0; i < 36; i++) {
      const m = this.add
        .image(
          Phaser.Math.Between(20, width - 20),
          Phaser.Math.Between(30, groundY - 12),
          'pixel_dot'
        )
        .setAlpha(Phaser.Math.FloatBetween(0.18, 0.45))
        .setTint(i % 2 === 0 ? PALETTE.gold : PALETTE.cyanGlow)
        .setDepth(14);
      this.dustMotes.push({
        obj: m,
        speedY: Phaser.Math.FloatBetween(4, 11),
        drift: Phaser.Math.FloatBetween(-4, 4),
      });
    }
  }

  private spawnShortcutChainLadder(ladders: import('../entities/Player').LadderZone[]): void {
    if (this.shortcutLadderBuilt) return;
    this.shortcutLadderBuilt = true;
    const x = 678;
    const topY = BELFRY_GROUND_Y - 379;
    const bottomY = BELFRY_GROUND_Y;
    for (let ly = topY + 8; ly < bottomY; ly += 16) {
      this.add.image(x, ly, 'ladder_tile').setTint(PALETTE.gold).setDepth(4);
    }
    ladders.push({ x, topY, bottomY, halfWidth: 14 });
    this.player.setLadders(ladders);
  }

  private castPrayerColumns(originX: number, originY: number, dir: -1 | 1): void {
    [46, 92, 138].forEach((offset, idx) => {
      this.time.delayedCall(idx * 85, () => {
        const bx = Phaser.Math.Clamp(originX + dir * offset, 24, BELFRY_LAYOUT.width - 24);
        const boltSprite = this.add.sprite(bx, originY - 84, 'prayer_pillar').setDepth(13);
        const light = this.add
          .pointlight(bx, originY - 32, PALETTE.goldBright, 58, 0.14, 0.22)
          .setDepth(12);
        this.prayerBolts.push({
          sprite: boltSprite,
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
      this.scene.start('CathedralSliceScene', { returnFromBelfry: true });
    });
  }

  override update(_time: number, delta: number): void {
    this.player.captureInput();
    if (this.player.consumeExtraKey('debug') || Phaser.Input.Keyboard.JustDown(this.debugKey)) {
      gameState.toggleDebug();
    }
    if (this.player.consumeExtraKey('mute') || Phaser.Input.Keyboard.JustDown(this.muteKey)) {
      const muted = gameState.toggleMute();
      proceduralAudio.setMuted(muted);
    }

    this.shrine.update(this.time.now);

    const rawDt = Math.min(delta, 50);
    if (this.hitstop.update(rawDt)) {
      this.syncVisuals();
      this.renderDebug();
      return;
    }

    this.accumulatorMs += rawDt;
    while (this.accumulatorMs >= this.fixedStepMs) {
      this.fixedStep(this.fixedStepMs);
      this.accumulatorMs -= this.fixedStepMs;
    }

    this.syncVisuals();
    this.renderDebug();
  }

  private fixedStep(dtMs: number): void {
    gameState.advanceRunTime(dtMs);
    this.guiltFragment?.update(this.time.now);
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const summitY = BELFRY_GROUND_Y - 379;

    const execTarget = this.enemies.find(
      (e) =>
        e.canBeExecuted() &&
        Math.abs(e.sprite.x - this.player.sprite.x) < 48 &&
        Math.abs(e.sprite.y - this.player.sprite.y) < 48
    );
    const nearGuilt = this.guiltFragment?.isPlayerNear(this.player.sprite.x, pBody.bottom);
    const nearShrine = this.shrine.isPlayerNear(this.player.sprite.x, pBody.bottom);
    const nearReturnDoor =
      Math.abs(this.player.sprite.x - 56) < 42 && pBody.bottom >= BELFRY_GROUND_Y - 12;
    const nearLever =
      !gameState.belfryLeverPulled &&
      Math.abs(this.player.sprite.x - 585) < 36 &&
      Math.abs(pBody.bottom - summitY) < 28;
    const nearSister =
      Math.abs(this.player.sprite.x - 660) < 42 &&
      Math.abs(pBody.bottom - summitY) < 28;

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
    } else if (nearLever) {
      gameState.setPromptHint('[E] 拉响青铜钟闸 · 开启速降捷径与圣印');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        gameState.pullBelfryLever();
        this.leverSprite.setTexture('lever_on');
        proceduralAudio.playBossPhase();
        proceduralAudio.playShrine();
        this.cameras.main.shake(220, 0.012);
        this.bellSealRelic = new RelicPickup(this, 535, BELFRY_GROUND_Y - 404, 'bell_seal');
        const currentLadders = BELFRY_LAYOUT.ladders.map((l) => ({ ...l }));
        this.spawnShortcutChainLadder(currentLadders);
        GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
          title: '钟楼铁闸降下 · SHORTCUT OPENED',
          subtitle: '长梯已落至底层 · 余烬钟印圣物于祭坛显现',
          color: PALETTE_HEX.goldBright,
          durationMs: 2800,
        });
      }
    } else if (nearSister) {
      gameState.setPromptHint('[E] 聆听盲眼修女圣言');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        const line = SISTER_NULL_LINES[this.sisterDialogueIdx % SISTER_NULL_LINES.length];
        this.sisterDialogueIdx += 1;
        proceduralAudio.playShrine();
        GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
          title: line.title,
          subtitle: line.sub,
          color: PALETTE_HEX.ivory,
          durationMs: 3600,
        });
      }
    } else if (nearShrine) {
      gameState.setPromptHint('[E] 跪拜校准龛 · 恢复生命与重置造物');
      if (this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.shrine.activate(this);
        this.guiltFragment?.destroy();
        this.guiltFragment = null;
        this.player.setCheckpoint(this.shrine.x, BELFRY_GROUND_Y - 32);
        for (const e of this.enemies) e.respawn();
        for (const bp of this.breakables) bp.respawn();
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

    this.bellSealRelic?.update(this.time.now, this, this.player.sprite.x, this.player.sprite.y);
    this.player.step(dtMs, this.enemies);

    for (const enemy of this.enemies) {
      enemy.step(dtMs, this.player.sprite.x, this.player.sprite.y);
    }
    for (const cantor of this.cantors) {
      cantor.stepProjectiles(dtMs);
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

    resolveEnemyCombatStep(
      this,
      dtMs,
      this.player,
      this.hitstop,
      this.enemies,
      this.cantors,
      [],
      this.prayerBolts,
      [],
      this.breakables,
      () => {
        this.guiltFragment?.reclaim(this);
        this.guiltFragment = null;
      },
      this.guiltFragment?.isActive() ? this.guiltFragment.getHitbox() : null
    );

    const sec = dtMs / 1000;
    for (const d of this.dustMotes) {
      d.obj.y -= d.speedY * sec;
      d.obj.x += d.drift * sec;
      if (d.obj.y < 18) {
        d.obj.y = BELFRY_GROUND_Y - 12;
        d.obj.x = Phaser.Math.Between(20, BELFRY_LAYOUT.width - 20);
      }
    }
  }

  private syncVisuals(): void {
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const heightAboveFloor = Math.max(0, BELFRY_GROUND_Y - pBody.bottom);
    this.playerLight.setPosition(this.player.sprite.x, this.player.sprite.y - 6);
    this.playerMirror
      .setTexture(this.player.sprite.texture.key)
      .setFlipX(this.player.sprite.flipX)
      .setPosition(this.player.sprite.x, WATER_LINE_Y + 1 + heightAboveFloor * 0.35)
      .setAlpha(Math.max(0, 0.28 - heightAboveFloor * 0.002));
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
    for (const s of this.sentinels) {
      if (!s.alive) continue;
      const hb = s.getHurtbox();
      this.debugGraphics.lineStyle(1, 0xf0c966, 0.85);
      this.debugGraphics.strokeRect(hb.x, hb.y, hb.width, hb.height);
    }
  }
}
