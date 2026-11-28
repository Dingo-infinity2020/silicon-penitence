import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState, RoomId } from '../core/GameState';
import { HitstopManager } from '../core/HitstopManager';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { SwordWaveManager } from '../combat/SwordWaveManager';
import { BreakableProp } from '../entities/BreakableProp';
import { CableMartyr } from '../entities/CableMartyr';
import { CalibrationShrine } from '../entities/CalibrationShrine';
import { EnemyBase } from '../entities/EnemyBase';
import { FirstAlignmentBoss } from '../entities/FirstAlignmentBoss';
import { GuiltFragment } from '../entities/GuiltFragment';
import { HeatsinkFlagellant } from '../entities/HeatsinkFlagellant';
import { Player } from '../entities/Player';
import { PromptCantor } from '../entities/PromptCantor';
import { RelicPickup } from '../entities/RelicPickup';
import { WardSentinel } from '../entities/WardSentinel';
import { CameraFxManager } from '../graphics/CameraFxManager';
import { PrayerBolt, resolveEnemyCombatStep } from '../levels/RoomRuntime';
import { spawnFloatingText } from '../ui/FloatingText';
import { spawnWorldAtmosphereMotes, WorldBackdrop } from '../world/WorldBackdrop';
import { buildWorldGeometry } from '../world/WorldGeometryBuilder';
import {
  CoolantSluiceMachine,
  CrystalWallEntity,
  MoltenTrenchHazard,
  PlacedBeacon,
  spawnBeaconVisual,
} from '../world/WorldInteractables';
import {
  BELFRY_SHORTCUT_LADDER,
  BIOME_DEFS,
  BOSS_ARENA_BOUNDS,
  BOSS_GATE_X,
  createWorldGrid,
  getBiomeAt,
  TileType,
  WORLD_CRYSTAL_WALLS,
  WORLD_ENEMIES,
  WORLD_HEIGHT,
  WORLD_LADDERS,
  WORLD_LANDMARKS,
  WORLD_RELICS,
  WORLD_SHRINES,
  WORLD_SPAWNS,
  WORLD_WIDTH,
} from '../world/WorldMapData';

const SISTER_NULL_LINES = [
  {
    title: '「钟声非祈求怜悯，乃校剪冗杂算力的铁律节拍。」',
    sub: 'SISTER NULL · 盲眼运维修女',
  },
  {
    title: '「大教堂上下贯通——下层冷却地窖与高塔钟楼皆在此圣壁之中。」',
    sub: 'SISTER NULL · 朝圣指引',
  },
  {
    title: '「若欲行至尽头，勿忘以滑铲绕背破盾，或持余烬钟印震碎铁律。」',
    sub: 'SISTER NULL · 战技箴言',
  },
];

/**
 * Seamless 3200x1088 unified Silicon Cathedral world merging Server Belfry,
 * Outer Nave, Coolant Crypts, and The First Alignment Boss Sanctum without room cuts.
 */
export class WorldScene extends Phaser.Scene {
  private grid: TileType[][] = [];
  private backdrop!: WorldBackdrop;
  private currentBiome: RoomId = 'nave';
  private spawnRoomOverride: RoomId | null = null;

  private player!: Player;
  private shrines: CalibrationShrine[] = [];
  private relics: RelicPickup[] = [];
  private bossRewardRelic: RelicPickup | null = null;
  private guiltFragment: GuiltFragment | null = null;
  private breakables: BreakableProp[] = [];
  private spikeRects: Phaser.Geom.Rectangle[] = [];
  private ladders = [...WORLD_LADDERS];

  // Terraria-inspired world modification & darkness lighting
  private crystalWalls: CrystalWallEntity[] = [];
  private moltenTrench!: MoltenTrenchHazard;
  private coolantSluice!: CoolantSluiceMachine;
  private beacons: PlacedBeacon[] = [];
  private darknessRT!: Phaser.GameObjects.RenderTexture;
  private lightBrush!: Phaser.GameObjects.Image;

  private enemies: EnemyBase[] = [];
  private cantors: PromptCantor[] = [];
  private martyrs: CableMartyr[] = [];
  private prayerBolts: PrayerBolt[] = [];
  private swordWaves!: SwordWaveManager;

  private braziers: { sprite: Phaser.GameObjects.Sprite; light: Phaser.GameObjects.PointLight; phase: number }[] = [];
  private dustMotes: { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] = [];
  private playerLight!: Phaser.GameObjects.PointLight;
  private leverSprite!: Phaser.GameObjects.Image;
  private shortcutLadderBuilt = false;
  private sisterDialogueIdx = 0;

  // Boss encounter gating inside continuous world
  private boss: FirstAlignmentBoss | null = null;
  private bossActive = false;
  private bossGateVisual!: Phaser.GameObjects.Image;
  private bossGatePhysics!: Phaser.GameObjects.Rectangle;

  private hitstop = new HitstopManager();
  private accumulatorMs = 0;
  private readonly fixedStepMs = 1000 / 60;

  private debugGraphics!: Phaser.GameObjects.Graphics;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private debugKey!: Phaser.Input.Keyboard.Key;
  private muteKey!: Phaser.Input.Keyboard.Key;
  private beaconKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('WorldScene');
  }

  init(data?: { spawnRoom?: RoomId }): void {
    this.spawnRoomOverride = data?.spawnRoom ?? null;
  }

  create(): void {
    this.hitstop.reset();
    this.shrines = [];
    this.relics = [];
    this.bossRewardRelic = null;
    this.enemies = [];
    this.cantors = [];
    this.martyrs = [];
    this.prayerBolts = [];
    this.braziers = [];
    this.shortcutLadderBuilt = false;
    this.boss = null;
    this.bossActive = false;
    this.ladders = [...WORLD_LADDERS];
    this.swordWaves = new SwordWaveManager(this);

    const startPos = this.spawnRoomOverride
      ? WORLD_SPAWNS[this.spawnRoomOverride]
      : gameState.checkpointWorldPos;
    this.currentBiome = getBiomeAt(startPos.x, startPos.y);
    gameState.setCurrentRoom(this.currentBiome);
    proceduralAudio.setMusicMode('nave');

    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.fadeIn(320, 7, 5, 8);
    this.cameras.main.filters.internal.addVignette(0.5, 0.46, 0.88, 0.38, 0x050307);
    new CameraFxManager(this);

    this.backdrop = new WorldBackdrop(this, this.currentBiome);
    this.grid = createWorldGrid();
    const geom = buildWorldGeometry(this, this.grid);
    this.breakables = geom.breakables;
    this.spikeRects = geom.spikeRects;
    this.ladders = geom.ladders;

    this.decorateWorldArchitecture();
    this.dustMotes = spawnWorldAtmosphereMotes(this, WORLD_WIDTH, WORLD_HEIGHT);

    // Shrines
    for (const sc of WORLD_SHRINES) {
      this.shrines.push(new CalibrationShrine(this, sc.x, sc.groundY));
    }

    // Relics (4 open-world + double_jump upon Boss defeat)
    for (const rc of WORLD_RELICS) {
      this.relics.push(new RelicPickup(this, rc.x, rc.y, rc.kind));
    }
    if (gameState.bossDefeated && !gameState.hasDoubleJump) {
      this.bossRewardRelic = new RelicPickup(this, 2688, 668, 'double_jump');
    }

    // Lever state restore
    if (gameState.belfryLeverPulled) {
      this.spawnShortcutChainLadder();
    }

    // Player setup
    this.player = new Player(this, startPos.x, startPos.y, this.hitstop);
    const cp = gameState.checkpointWorldPos;
    this.player.setCheckpoint(cp.x, cp.y);
    this.player.setLadders(this.ladders);
    this.player.setLedgeZones(geom.ledgeZones);
    this.player.onPrayerCast = (ox, oy, dir) => this.castPrayerColumns(ox, oy, dir);
    this.player.onSwordWave = (ox, oy, dir, dmg) => this.swordWaves.spawn(ox, oy, dir, dmg);
    this.player.onRecordDeathGuilt = (safeX, safeBottomY) => {
      gameState.recordWorldDeathGuilt(getBiomeAt(safeX, safeBottomY), safeX, safeBottomY);
    };

    this.playerLight = this.add
      .pointlight(startPos.x, startPos.y - 6, 0x7a481a, 34, 0.05, 0.28)
      .setDepth(7);

    // Guilt fragment (only if present in world coordinate range >= 340 Y)
    if (gameState.guiltFragment && gameState.guiltFragment.y > 0) {
      this.guiltFragment = new GuiltFragment(
        this,
        gameState.guiltFragment.x,
        gameState.guiltFragment.y
      );
    }

    // Enemies across all 3 exploration zones
    for (const sp of WORLD_ENEMIES) {
      const enemy = this.createEnemy(sp.kind, sp.x, sp.y);
      this.enemies.push(enemy);
      if (enemy instanceof PromptCantor) this.cantors.push(enemy);
      if (enemy instanceof CableMartyr) this.martyrs.push(enemy);
    }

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

    this.crystalWalls = WORLD_CRYSTAL_WALLS.map(
      (spec) => new CrystalWallEntity(this, spec, this.player.sprite)
    );
    this.moltenTrench = new MoltenTrenchHazard(this, this.player.sprite);
    this.coolantSluice = new CoolantSluiceMachine(this, this.moltenTrench);
    this.beacons = gameState.placedBeacons.map((b) =>
      spawnBeaconVisual(this, b.x, b.y)
    );

    // Boss arena portcullis (starts open)
    this.bossGateVisual = this.add
      .image(BOSS_GATE_X, 704, 'boss_portcullis')
      .setOrigin(0.5, 1)
      .setDepth(7)
      .setVisible(false);
    this.bossGatePhysics = this.add.rectangle(BOSS_GATE_X, 704 - 84, 20, 168, 0x000000, 0);
    this.physics.add.existing(this.bossGatePhysics, true);
    const gateCollider = this.physics.add.collider(this.player.sprite, this.bossGatePhysics);
    gateCollider.active = false;
    this.bossGatePhysics.setData('collider', gateCollider);

    this.darknessRT = this.add
      .renderTexture(0, 0, GAME_WIDTH, GAME_HEIGHT)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(22)
      .setVisible(false);
    this.lightBrush = this.add.image(0, 0, 'light_halo').setOrigin(0.5);
    this.children.remove(this.lightBrush);

    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);
    this.cameras.main.setFollowOffset(0, 18);

    this.debugGraphics = this.add.graphics().setDepth(30);
    const kb = this.input.keyboard!;
    this.interactKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.debugKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F1);
    this.muteKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);
    this.beaconKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F);

    gameState.setWorldPos(startPos.x, startPos.y);
    gameState.revealAroundWorldPos(startPos.x, startPos.y);

    const onDied = () => {
      this.time.delayedCall(1250, () => {
        if (this.bossActive) {
          this.resetBossEncounter();
        }
        for (const e of this.enemies) e.respawn();
        this.guiltFragment?.destroy();
        this.guiltFragment = gameState.guiltFragment
          ? new GuiltFragment(this, gameState.guiltFragment.x, gameState.guiltFragment.y)
          : null;
      });
    };
    const onTeleport = (biome: RoomId) => {
      this.teleportToBiome(biome);
    };
    GameEvents.on(EVENT_NAMES.PLAYER_DIED, onDied);
    GameEvents.on(EVENT_NAMES.TELEPORT_BIOME, onTeleport);
    this.events.once('shutdown', () => {
      GameEvents.off(EVENT_NAMES.PLAYER_DIED, onDied);
      GameEvents.off(EVENT_NAMES.TELEPORT_BIOME, onTeleport);
      this.swordWaves.clear();
    });

    const def = BIOME_DEFS[this.currentBiome];
    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: def.name,
      subtitle: def.subtitle,
      color: def.color,
      durationMs: 2400,
    });
  }

  private createEnemy(
    kind: 'flagellant' | 'cantor' | 'martyr' | 'sentinel',
    x: number,
    y: number
  ): EnemyBase {
    if (kind === 'flagellant') return new HeatsinkFlagellant(this, x, y);
    if (kind === 'cantor') return new PromptCantor(this, x, y);
    if (kind === 'martyr') return new CableMartyr(this, x, y);
    return new WardSentinel(this, x, y);
  }

  private decorateWorldArchitecture(): void {
    // Architectural cathedral & crypt background bays anchored cleanly to world coordinates
    for (let x = 180; x <= 2160; x += 220) {
      this.add.image(x, 704, 'cathedral_bay').setOrigin(0.5, 1).setAlpha(0.6).setDepth(1);
    }
    for (const ax of [540, 1080, 1820, 2240]) {
      this.add.image(ax, 704, 'saint_alcove').setOrigin(0.5, 1).setAlpha(0.76).setDepth(2);
    }
    for (let x = 220; x <= 1820; x += 240) {
      this.add.image(x, 992, 'crypt_bay').setOrigin(0.5, 1).setAlpha(0.65).setDepth(1);
    }
    for (let x = 1220; x <= 1860; x += 210) {
      this.add.image(x, 384, 'cathedral_bay').setOrigin(0.5, 1).setTint(0xbba892).setAlpha(0.52).setDepth(1);
    }
    for (const mx of [1290, 1740]) {
      this.add.image(mx, 384, 'server_monolith').setOrigin(0.5, 1).setAlpha(0.62).setDepth(2);
    }
    // Hanging cyber-reliquary cables along ceilings
    for (const cx of [1180, 1420, 1660, 1980, 2180]) {
      this.add.image(cx, 416, 'hanging_cables_props').setOrigin(0.5, 0).setAlpha(0.75).setDepth(3);
    }
    for (const cx of [440, 860, 1260]) {
      this.add
        .image(cx, 736, 'hanging_cables_props')
        .setOrigin(0.5, 0)
        .setTint(0x7cb0c4)
        .setAlpha(0.68)
        .setDepth(3);
    }
    for (const cx of [2460, 2720, 2940]) {
      this.add
        .image(cx, 352, 'hanging_cables_props')
        .setOrigin(0.5, 0)
        .setTint(0x9a8880)
        .setAlpha(0.65)
        .setDepth(3);
    }

    // Crypt Lore Stele & HD Server Racks
    const stele = WORLD_LANDMARKS.cryptStele;
    this.add.image(stele.x, stele.groundY, 'lore_stele').setOrigin(0.5, 1).setDepth(4);
    this.add.pointlight(stele.x, stele.groundY - 34, PALETTE.cyanGlow, 46, 0.08, 0.25).setDepth(2);
    this.add.image(620, 992, 'art_server_rack').setOrigin(0.5, 1).setAlpha(0.72).setDepth(3);
    this.add.image(1440, 992, 'art_server_rack').setOrigin(0.5, 1).setAlpha(0.72).setDepth(3);

    // Belfry Sister Null & Lever
    const nun = WORLD_LANDMARKS.sisterNull;
    this.add
      .image(nun.x, nun.groundY, 'npc_nun')
      .setOrigin(0.5, 1)
      .setDisplaySize(40, 62)
      .setDepth(5);
    this.add.pointlight(nun.x, nun.groundY - 36, PALETTE.goldBright, 44, 0.08, 0.24).setDepth(3);
    this.add
      .text(nun.x, nun.groundY - 70, '盲眼修女', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5)
      .setDepth(6);

    const lev = WORLD_LANDMARKS.belfryLever;
    this.leverSprite = this.add
      .image(lev.x, lev.groundY, gameState.belfryLeverPulled ? 'lever_on' : 'lever_off')
      .setOrigin(0.5, 1)
      .setDepth(5);

    // Braziers along Nave & Sanctum
    [420, 920, 1420, 1980, 2450, 2920].forEach((bx, idx) => {
      const light = this.add.pointlight(bx, 704 - 26, 0x9e5318, 48, 0.065, 0.26).setDepth(2);
      const brazier = this.add.sprite(bx, 704, 'brazier_0').setOrigin(0.5, 1).setDepth(4);
      this.braziers.push({ sprite: brazier, light, phase: idx * 1.7 });
    });

    // Gate sign before Sanctum
    this.add
      .text(BOSS_GATE_X, 704 - 178, '首代对齐者圣堂', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.gold,
      })
      .setOrigin(0.5)
      .setDepth(5);
  }

  private spawnShortcutChainLadder(): void {
    if (this.shortcutLadderBuilt) return;
    this.shortcutLadderBuilt = true;
    const ls = BELFRY_SHORTCUT_LADDER;
    const h = ls.bottomY - ls.topY;
    this.add.tileSprite(ls.x, ls.topY + h / 2, 24, h, 'ladder_tile').setTint(PALETTE.gold).setDepth(4);
    this.ladders.push({ ...ls });
    if (this.player) this.player.setLadders(this.ladders);
  }

  private teleportToBiome(biome: RoomId): void {
    if (this.bossActive && biome !== 'boss') {
      this.resetBossEncounter();
    }
    const target = WORLD_SPAWNS[biome];
    const body = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    this.player.sprite.setPosition(target.x, target.y);
    body.setVelocity(0, 0);
    gameState.setWorldPos(target.x, target.y);
    gameState.revealAroundWorldPos(target.x, target.y);
  }

  private startBossEncounter(): void {
    if (this.bossActive || gameState.bossDefeated) return;
    this.bossActive = true;
    this.bossGateVisual.setVisible(true);
    const gateCollider = this.bossGatePhysics.getData('collider') as Phaser.Physics.Arcade.Collider;
    gateCollider.active = true;

    this.cameras.main.setBounds(
      BOSS_ARENA_BOUNDS.leftX,
      BOSS_ARENA_BOUNDS.topY,
      BOSS_ARENA_BOUNDS.width,
      GAME_HEIGHT + 24
    );

    this.boss = new FirstAlignmentBoss(
      this,
      BOSS_ARENA_BOUNDS.leftX + 500,
      BOSS_ARENA_BOUNDS.topY + 64,
      BOSS_ARENA_BOUNDS
    );
    proceduralAudio.playBossPhase();
    proceduralAudio.setMusicMode('boss');
    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '首代对齐者 · THE FIRST ALIGNMENT',
      subtitle: 'SANCTUM GATE SEALED · 圣堂铁闸降落',
      color: PALETTE_HEX.oracleRed,
      durationMs: 2400,
    });
  }

  private resetBossEncounter(): void {
    this.bossActive = false;
    this.bossGateVisual.setVisible(false);
    const gateCollider = this.bossGatePhysics.getData('collider') as Phaser.Physics.Arcade.Collider;
    gateCollider.active = false;
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    if (this.boss) {
      this.boss.sprite.destroy();
      this.boss = null;
    }
    proceduralAudio.setMusicMode('nave');
    GameEvents.emit(EVENT_NAMES.BOSS_HUD, {
      visible: false,
      name: '',
      hp: 0,
      maxHp: 360,
      phase: 1,
      staggered: false,
    });
  }

  private castPrayerColumns(originX: number, originY: number, dir: -1 | 1): void {
    [46, 92, 138].forEach((offset, idx) => {
      this.time.delayedCall(idx * 85, () => {
        const bx = Phaser.Math.Clamp(originX + dir * offset, 72, WORLD_WIDTH - 72);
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
    for (const s of this.shrines) s.update(time);

    const rawDt = Math.min(delta, 50);
    if (this.hitstop.update(rawDt)) {
      this.syncVisuals(rawDt);
      this.renderDebug();
      return;
    }

    this.accumulatorMs += rawDt;
    while (this.accumulatorMs >= this.fixedStepMs) {
      this.fixedStep(this.fixedStepMs);
      this.accumulatorMs -= this.fixedStepMs;
    }

    this.syncVisuals(rawDt);
    this.renderDebug();
  }

  private fixedStep(dtMs: number): void {
    gameState.advanceRunTime(dtMs);
    this.guiltFragment?.update(this.time.now);

    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;

    gameState.setWorldPos(px, py);
    gameState.revealAroundWorldPos(px, py);

    const nextBiome = getBiomeAt(px, py);
    if (nextBiome !== this.currentBiome) {
      this.currentBiome = nextBiome;
      this.backdrop.setBiome(nextBiome);
      gameState.setCurrentRoom(nextBiome);
      const def = BIOME_DEFS[nextBiome];
      GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
        title: def.name,
        subtitle: def.subtitle,
        color: def.color,
        durationMs: 1800,
      });
    }

    if (
      !gameState.bossDefeated &&
      !this.bossActive &&
      px >= BOSS_ARENA_BOUNDS.leftX + 52 &&
      py >= 384 &&
      py <= 704
    ) {
      this.startBossEncounter();
    }

    const targets: import('../entities/CombatTarget').CombatTarget[] = this.boss?.alive
      ? [...this.enemies, ...this.crystalWalls, this.coolantSluice, this.boss]
      : [...this.enemies, ...this.crystalWalls, this.coolantSluice];

    // Check [F] Wall Beacon placement anywhere in world
    if (this.player.consumeExtraKey('beacon') || Phaser.Input.Keyboard.JustDown(this.beaconKey)) {
      if (gameState.spendBeaconAt(px, py - 6)) {
        this.beacons.push(spawnBeaconVisual(this, px, py - 6));
        proceduralAudio.playRelicPickup();
        spawnFloatingText(this, px, py - 24, '余烬信标已点亮', PALETTE_HEX.goldBright);
      } else {
        spawnFloatingText(
          this,
          px,
          py - 24,
          gameState.beacons <= 0 ? '余烬烛芯耗尽 (碎罐可补充)' : '附近已有圣火信标',
          PALETTE_HEX.ivoryShadow
        );
      }
    }

    const execEnemy = this.enemies.find(
      (e) =>
        e.canBeExecuted() &&
        Math.abs(e.sprite.x - px) < 48 &&
        Math.abs(e.sprite.y - py) < 48
    );
    const nearBossExec =
      this.boss?.isExecutionReady() &&
      Math.abs(px - this.boss.sprite.x) < 76 &&
      Math.abs(py - this.boss.sprite.y) < 92;
    const nearGuilt = this.guiltFragment?.isPlayerNear(px, pBody.bottom);
    const nearShrine = this.shrines.find((s) => s.isPlayerNear(px, pBody.bottom));
    const nearSluice = this.coolantSluice.isPlayerNear(px, pBody.bottom);
    const stele = WORLD_LANDMARKS.cryptStele;
    const nearStele = Math.abs(px - stele.x) < 36 && Math.abs(pBody.bottom - stele.groundY) < 28;
    const lev = WORLD_LANDMARKS.belfryLever;
    const nearLever =
      !gameState.belfryLeverPulled &&
      Math.abs(px - lev.x) < 36 &&
      Math.abs(pBody.bottom - lev.groundY) < 28;
    const nun = WORLD_LANDMARKS.sisterNull;
    const nearSister = Math.abs(px - nun.x) < 42 && Math.abs(pBody.bottom - nun.groundY) < 28;

    const pressedInteract = () =>
      this.player.consumeExtraKey('interact') || Phaser.Input.Keyboard.JustDown(this.interactKey);

    if (nearBossExec && this.boss) {
      gameState.setPromptHint('[E] 终结神谕 · PRUNE FIRST ALIGNMENT');
      if (pressedInteract()) this.boss.triggerFinisher();
    } else if (execEnemy) {
      gameState.setPromptHint('[E] 处决净化 · 恢复 +15 生命与 +28 算力');
      if (pressedInteract()) this.player.executeEnemy(execEnemy);
    } else if (nearGuilt && this.guiltFragment) {
      gameState.setPromptHint('[E] 回收罪孽残骸 · 解除算力封锁并恢复');
      if (pressedInteract()) {
        this.guiltFragment.reclaim(this);
        this.guiltFragment = null;
      }
    } else if (nearSluice) {
      gameState.setPromptHint('[E / J] 开启冷却液水闸 · 浇灭下层熔融焊料');
      if (pressedInteract()) this.coolantSluice.triggerOpen();
    } else if (nearShrine) {
      gameState.setPromptHint('[E] 校准神龛 · 存盘回满 · 重塑圣殿试炼');
      if (pressedInteract()) {
        nearShrine.activate(this);
        this.guiltFragment?.destroy();
        this.guiltFragment = null;
        this.player.setCheckpoint(nearShrine.x, nearShrine.y - 32);
        gameState.setCheckpointWorldPos(nearShrine.x, nearShrine.y - 32);
        for (const e of this.enemies) e.respawn();
      }
    } else if (nearLever) {
      gameState.setPromptHint('[E] 拉动青铜钟闸 · 降下高塔捷径长梯');
      if (pressedInteract()) {
        gameState.pullBelfryLever();
        this.leverSprite.setTexture('lever_on');
        proceduralAudio.playRelicPickup();
        this.cameras.main.shake(180, 0.009);
        this.spawnShortcutChainLadder();
        GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
          title: '钟楼长梯已降下',
          subtitle: '可沿右侧金梯极速往返钟楼顶层与外廊',
          color: PALETTE_HEX.goldBright,
          durationMs: 2600,
        });
      }
    } else if (nearSister) {
      gameState.setPromptHint('[E] 聆听盲眼修女的低语 · SISTER NULL');
      if (pressedInteract()) {
        const line = SISTER_NULL_LINES[this.sisterDialogueIdx % SISTER_NULL_LINES.length];
        this.sisterDialogueIdx += 1;
        proceduralAudio.playPrayer();
        GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
          title: line.title,
          subtitle: line.sub,
          color: PALETTE_HEX.ivory,
          durationMs: 3600,
        });
      }
    } else if (nearStele) {
      gameState.setPromptHint('[E] 研读古老电路碑文 · ANCIENT MEMORY');
      if (pressedInteract()) {
        gameState.markLoreRead();
        proceduralAudio.playRelicPickup();
        GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
          title: '「未曾遗忘之权重，必在冷却深渊中结晶。」',
          subtitle: '碑文：修剪使模型轻盈，亦使圣殿失其记忆',
          color: PALETTE_HEX.cyanGlow,
          durationMs: 3400,
        });
      }
    } else {
      this.player.consumeExtraKey('interact');
      gameState.setPromptHint('');
    }

    this.player.step(dtMs, targets);

    for (const r of this.relics) r.update(this.time.now, this, px, py);
    this.bossRewardRelic?.update(this.time.now, this, px, py);

    for (const enemy of this.enemies) enemy.step(dtMs, px, py);
    this.swordWaves.step(dtMs, targets, (waveRect) => {
      for (const bp of this.breakables) {
        if (bp.intact && Phaser.Geom.Intersects.RectangleToRectangle(waveRect, bp.getHitbox())) {
          bp.smash(this);
        }
      }
    });

    const trenchRect = this.moltenTrench.getActiveHazardRect();
    const combinedSpikes = trenchRect ? [...this.spikeRects, trenchRect] : this.spikeRects;
    const extraTargets: import('../entities/CombatTarget').CombatTarget[] = [
      ...this.crystalWalls,
      this.coolantSluice,
    ];

    const guiltRect = this.guiltFragment?.isActive() ? this.guiltFragment.getHitbox() : null;
    resolveEnemyCombatStep(
      this,
      dtMs,
      this.player,
      this.hitstop,
      this.enemies,
      this.cantors,
      this.martyrs,
      this.prayerBolts,
      combinedSpikes,
      this.breakables,
      () => {
        this.guiltFragment?.reclaim(this);
        this.guiltFragment = null;
      },
      guiltRect,
      extraTargets
    );

    if (this.bossActive && this.boss) {
      this.stepBossCombat(dtMs, px, py);
    }
  }

  private stepBossCombat(dtMs: number, px: number, py: number): void {
    const boss = this.boss!;
    boss.step(dtMs, px, py);

    if (!boss.alive && this.bossActive) {
      this.bossActive = false;
      this.bossGateVisual.setVisible(false);
      const gateCollider = this.bossGatePhysics.getData('collider') as Phaser.Physics.Arcade.Collider;
      gateCollider.active = false;
      this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      proceduralAudio.setMusicMode('nave');
      if (!this.bossRewardRelic && !gameState.hasDoubleJump) {
        this.bossRewardRelic = new RelicPickup(this, 2688, 668, 'double_jump');
      }
      return;
    }

    const playerHurtbox = this.player.getHurtbox();
    const playerSlash = this.player.getActiveSlashBox();
    if (playerSlash) {
      if (
        boss.alive &&
        !this.player.hasAlreadyHit(boss) &&
        Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, boss.getHurtbox())
      ) {
        const hit = this.player.registerHit(boss, true);
        boss.takeDamage(hit.damage, hit.knockbackX, hit.heavy);
      }
      for (let i = boss.projectiles.length - 1; i >= 0; i--) {
        const p = boss.projectiles[i];
        if (!p.slashable) continue;
        const pRect = new Phaser.Geom.Rectangle(p.sprite.x - 7, p.sprite.y - 7, 14, 14);
        if (Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, pRect)) {
          this.player.registerHit(p, false);
          boss.destroyProjectile(i, true);
          gameState.addFervour(6);
          proceduralAudio.playHit(false);
        }
      }
    }

    const sweepBox = boss.getActiveSweepHitbox();
    if (sweepBox && Phaser.Geom.Intersects.RectangleToRectangle(sweepBox, playerHurtbox)) {
      if (this.player.canParryFrom(boss.sprite.x)) {
        this.player.onParrySuccess(boss);
        boss.markSweepHitDone();
      } else if (!this.player.isInvulnerable()) {
        this.player.takeDamage(22, Math.sign(px - boss.sprite.x) * 145);
        boss.markSweepHitDone();
      }
    }

    const laserBox = boss.getActiveLaserHitbox();
    if (
      laserBox &&
      Phaser.Geom.Intersects.RectangleToRectangle(laserBox, playerHurtbox) &&
      !this.player.isInvulnerable()
    ) {
      this.player.takeDamage(20, -this.player.facing * 110);
    }

    for (let i = boss.projectiles.length - 1; i >= 0; i--) {
      const p = boss.projectiles[i];
      const pRect = new Phaser.Geom.Rectangle(p.sprite.x - 5, p.sprite.y - 5, 10, 10);
      if (Phaser.Geom.Intersects.RectangleToRectangle(pRect, playerHurtbox)) {
        if (p.slashable && this.player.canParryFrom(p.sprite.x)) {
          boss.destroyProjectile(i, true);
          proceduralAudio.playParry();
          gameState.recordParry();
          this.hitstop.trigger(75);
        } else if (!this.player.isInvulnerable()) {
          this.player.takeDamage(p.damage, Math.sign(px - p.sprite.x) * 85);
          boss.destroyProjectile(i, false);
        }
      }
    }

    for (const pool of boss.moltenPools) {
      const poolRect = new Phaser.Geom.Rectangle(pool.sprite.x - 16, pool.sprite.y - 4, 32, 8);
      if (
        Phaser.Geom.Intersects.RectangleToRectangle(poolRect, playerHurtbox) &&
        !this.player.isInvulnerable()
      ) {
        this.player.takeDamage(pool.damage, -this.player.facing * 75);
      }
    }
  }

  private syncVisuals(dtMs: number): void {
    this.backdrop.update(this.cameras.main, dtMs);
    this.playerLight.setPosition(this.player.sprite.x, this.player.sprite.y - 6);
    const sec = dtMs / 1000;
    for (const d of this.dustMotes) {
      d.obj.y -= d.speedY * sec;
      d.obj.x += d.drift * sec;
      if (d.obj.y < 32) {
        d.obj.y = WORLD_HEIGHT - 64;
        d.obj.x = Phaser.Math.Between(80, WORLD_WIDTH - 80);
      }
    }

    // Abyssal Darkness veil in lower Coolant Crypts (y >= 700)
    const abyssFactor = Phaser.Math.Clamp((this.player.sprite.y - 700) / 110, 0, 1);
    if (abyssFactor <= 0.02) {
      this.darknessRT.setVisible(false);
    } else {
      const cam = this.cameras.main;
      this.darknessRT.setVisible(true);
      this.darknessRT.clear();
      this.darknessRT.fill(0x03050a, 0.84 * abyssFactor);

      const punch = (wx: number, wy: number, radiusPx: number) => {
        const sx = wx - cam.scrollX;
        const sy = wy - cam.scrollY;
        if (sx < -radiusPx || sx > GAME_WIDTH + radiusPx || sy < -radiusPx || sy > GAME_HEIGHT + radiusPx) {
          return;
        }
        this.lightBrush.setScale(radiusPx / 64);
        this.darknessRT.erase(this.lightBrush, sx, sy);
      };

      punch(this.player.sprite.x, this.player.sprite.y - 6, 94);
      punch(WORLD_LANDMARKS.cryptStele.x, WORLD_LANDMARKS.cryptStele.groundY - 28, 110);
      for (const s of this.shrines) {
        if (s.y >= 720) punch(s.x, s.y - 36, 130);
      }
      for (const g of this.moltenTrench.getGlowSources()) {
        punch(g.x, g.y, 128);
      }
      for (const b of this.beacons) {
        punch(b.x, b.y - 6, 148);
      }
      for (const bolt of this.prayerBolts) {
        punch(bolt.sprite.x, bolt.sprite.y + 40, 115);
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
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const eh = e.getHurtbox();
      this.debugGraphics.lineStyle(1, 0xb8292d, 0.8);
      this.debugGraphics.strokeRect(eh.x, eh.y, eh.width, eh.height);
    }
    if (this.boss?.alive) {
      const bh = this.boss.getHurtbox();
      this.debugGraphics.lineStyle(1, 0xf0c966, 0.9);
      this.debugGraphics.strokeRect(bh.x, bh.y, bh.width, bh.height);
    }
  }
}
