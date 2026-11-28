import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE, PALETTE_HEX } from '../config/constants';
import { BannerPayload, BossHudPayload, EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState, HudSnapshot, RoomId } from '../core/GameState';
import { debugOptions } from '../core/DebugOptions';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { WorldMapOverlay } from '../ui/WorldMapOverlay';

const GAMEPLAY_SCENE_KEYS = [
  'WorldScene',
  'CathedralSliceScene',
  'CoolantCryptScene',
  'BelfryTowerScene',
  'BossSanctumScene',
] as const;

interface RelicCardRefs {
  key: 'hasRelic' | 'hasDoubleJump' | 'hasChalice' | 'hasRosary' | 'hasBellSeal';
  box: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  title: Phaser.GameObjects.Text;
  desc: Phaser.GameObjects.Text;
  lockedTitle: string;
  unlockedTitle: string;
  unlockedDesc: string;
}

export class HudScene extends Phaser.Scene {
  private hpFill!: Phaser.GameObjects.Rectangle;
  private fervourFill!: Phaser.GameObjects.Rectangle;
  private guiltFill!: Phaser.GameObjects.Rectangle;
  private guiltTick!: Phaser.GameObjects.Rectangle;
  private flaskBoxes: Phaser.GameObjects.Image[] = [];
  private relicBadge!: Phaser.GameObjects.Image;
  private wingsBadge!: Phaser.GameObjects.Image;
  private chaliceBadge!: Phaser.GameObjects.Image;
  private rosaryBadge!: Phaser.GameObjects.Image;
  private bellSealBadge!: Phaser.GameObjects.Image;
  private statsText!: Phaser.GameObjects.Text;
  private debugText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private bannerTitle!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private bannerTween?: Phaser.Tweens.Tween;

  // Low-HP crimson heartbeat pulse border
  private lowHpFrame!: Phaser.GameObjects.Rectangle;
  private isLowHp = false;

  // Top-right 3-node pixel minimap + dropped Guilt marker
  private mapNodes: Record<RoomId, Phaser.GameObjects.Rectangle> = {} as Record<
    RoomId,
    Phaser.GameObjects.Rectangle
  >;
  private mapGuiltDot!: Phaser.GameObjects.Rectangle;
  private mapRoomLabel!: Phaser.GameObjects.Text;

  // Boss bottom bar
  private bossBarGroup: Phaser.GameObjects.GameObject[] = [];
  private bossFill!: Phaser.GameObjects.Rectangle;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossSubText!: Phaser.GameObjects.Text;

  // Esc Pause & Reliquary modal
  private pauseOpen = false;
  private pausedSceneKey: string | null = null;
  private pauseSelected = 0;
  private pauseOverlay!: Phaser.GameObjects.Container;
  private pauseOptionTexts: Phaser.GameObjects.Text[] = [];
  private pauseOptionBaseLabels = [
    '继续苦修 · RESUME PENANCE',
    '判定框透视 · TOGGLE HITBOX [F1]',
    '返回主圣殿标题 · RETURN TO TITLE',
  ];
  private relicCards: RelicCardRefs[] = [];

  // Victory Settlement Codex modal & World Map
  private victoryOpen = false;
  private victorySelected = 0;
  private victoryOverlay!: Phaser.GameObjects.Container;
  private worldMapOverlay!: WorldMapOverlay;
  private victoryStatsText!: Phaser.GameObjects.Text;
  private victoryRankText!: Phaser.GameObjects.Text;
  private victoryOptionTexts: Phaser.GameObjects.Text[] = [];
  private victoryOptionBaseLabels = [
    '继续朝圣探索 · CONTINUE EXPLORATION',
    '返回主圣殿标题 · RETURN TO TITLE',
  ];

  constructor() {
    super('HudScene');
  }

  create(): void {
    // Ultra-subtle CRT scanline texture overlay across viewport
    const scanGfx = this.add.graphics().setDepth(0).setAlpha(0.055);
    scanGfx.fillStyle(0x000000, 1);
    for (let y = 0; y < GAME_HEIGHT; y += 2) {
      scanGfx.fillRect(0, y, GAME_WIDTH, 1);
    }

    // Low-HP pulsing crimson border
    this.lowHpFrame = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH - 2, GAME_HEIGHT - 2)
      .setStrokeStyle(3, PALETTE.oracleRed, 0)
      .setDepth(25);

    // Top-left Gothic bronze frame
    this.add
      .rectangle(12, 12, 178, 30, PALETTE.voidBg, 0.84)
      .setOrigin(0)
      .setStrokeStyle(1, PALETTE.bronze);

    this.add.rectangle(20, 18, 122, 7, PALETTE.voidDeep).setOrigin(0);
    this.hpFill = this.add
      .rectangle(21, 19, 120, 5, PALETTE.crimsonBright)
      .setOrigin(0);

    this.add.rectangle(20, 29, 102, 5, PALETTE.voidDeep).setOrigin(0);
    this.fervourFill = this.add
      .rectangle(21, 30, 40, 3, PALETTE.goldBright)
      .setOrigin(0);
    this.guiltFill = this.add
      .rectangle(121, 30, 0, 3, PALETTE.crimsonDark, 0.95)
      .setOrigin(1, 0)
      .setVisible(false);
    this.guiltTick = this.add
      .rectangle(121, 29, 1, 5, PALETTE.oracleRed, 0.95)
      .setOrigin(0.5, 0)
      .setVisible(false);

    for (let i = 0; i < 4; i++) {
      const box = this.add
        .image(149 + i * 10, 24, 'art_coolant_flask')
        .setOrigin(0.5)
        .setDisplaySize(10, 12);
      this.flaskBoxes.push(box);
    }

    this.relicBadge = this.add.image(202, 27, 'art_chip_reliquary').setDisplaySize(16, 16).setVisible(false);
    this.wingsBadge = this.add.image(219, 27, 'relic_double_jump').setDisplaySize(16, 16).setVisible(false);
    this.chaliceBadge = this.add.image(236, 27, 'relic_chalice').setDisplaySize(16, 16).setVisible(false);
    this.rosaryBadge = this.add.image(253, 27, 'relic_rosary').setDisplaySize(16, 16).setVisible(false);
    this.bellSealBadge = this.add.image(270, 27, 'relic_bell_seal').setDisplaySize(16, 16).setVisible(false);

    this.statsText = this.add
      .text(GAME_WIDTH - 12, 12, '', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.ivory,
        align: 'right',
      })
      .setOrigin(1, 0);

    // Top-right 4-node Cyber-Baroque Minimap (with vertical Belfry Tower branch above Nave)
    this.add
      .rectangle(GAME_WIDTH - 12, 25, 74, 29, PALETTE.voidBg, 0.84)
      .setOrigin(1, 0)
      .setStrokeStyle(1, PALETTE.bronzeDark);
    this.add.rectangle(GAME_WIDTH - 48, 45, 42, 1, PALETTE.slateMid);
    this.add.rectangle(GAME_WIDTH - 48, 39, 1, 10, PALETTE.slateMid);

    this.mapNodes.belfry = this.add
      .rectangle(GAME_WIDTH - 48, 32, 14, 7, PALETTE.bronzeDark)
      .setStrokeStyle(1, PALETTE.bronze);
    this.mapNodes.crypt = this.add
      .rectangle(GAME_WIDTH - 68, 45, 14, 8, PALETTE.slateDark)
      .setStrokeStyle(1, PALETTE.slateLight);
    this.mapNodes.nave = this.add
      .rectangle(GAME_WIDTH - 48, 45, 18, 8, PALETTE.bronze)
      .setStrokeStyle(1, PALETTE.gold);
    this.mapNodes.boss = this.add
      .rectangle(GAME_WIDTH - 28, 45, 14, 8, PALETTE.crimsonDark)
      .setStrokeStyle(1, PALETTE.crimsonBright);
    this.mapGuiltDot = this.add
      .rectangle(GAME_WIDTH - 48, 45, 4, 4, PALETTE.cyanGlow)
      .setStrokeStyle(1, PALETTE.ivory)
      .setVisible(false);

    this.mapRoomLabel = this.add
      .text(GAME_WIDTH - 12, 57, '圣殿外廊', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(1, 0);

    this.debugText = this.add
      .text(12, 48, '', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.cyanGlow,
        backgroundColor: '#0d0b0ecc',
        padding: { x: 4, y: 3 },
      })
      .setVisible(false);

    this.promptText = this.add
      .text(GAME_WIDTH / 2, 306, '', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE_HEX.goldBright,
        backgroundColor: '#0d0b0edd',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    // Bottom Boss health bar (y: 318..338)
    const bossFrame = this.add
      .rectangle(GAME_WIDTH / 2, 326, 336, 11, PALETTE.voidBg, 0.9)
      .setStrokeStyle(1, PALETTE.bronze);
    this.bossFill = this.add
      .rectangle(GAME_WIDTH / 2 - 166, 326, 332, 7, PALETTE.crimsonBright)
      .setOrigin(0, 0.5);
    this.bossNameText = this.add
      .text(GAME_WIDTH / 2 - 166, 311, '', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.goldBright,
      })
      .setOrigin(0, 0);
    this.bossSubText = this.add
      .text(GAME_WIDTH / 2 + 166, 311, '', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(1, 0);
    this.bossBarGroup = [bossFrame, this.bossFill, this.bossNameText, this.bossSubText];
    this.setBossHudVisible(false);

    this.add
      .text(
        GAME_WIDTH / 2,
        351,
        'AD 移动 · WS 爬梯 · Space 跳跃 · J 斩击 · L 弹反 · Shift 滑铲 · Q 回血 · I 祷文 · Tab 全图 · Esc 圣典',
        {
          fontFamily: 'monospace',
          fontSize: '8px',
          color: PALETTE_HEX.ivoryShadow,
        }
      )
      .setOrigin(0.5);

    this.bannerTitle = this.add
      .text(GAME_WIDTH / 2, 74, '', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: PALETTE_HEX.goldBright,
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(GAME_WIDTH / 2, 92, '', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.buildPauseOverlay();
    this.buildVictoryOverlay();
    this.worldMapOverlay = new WorldMapOverlay(this);

    const onSync = (snap: HudSnapshot) => this.sync(snap);
    const onBanner = (payload: BannerPayload) => this.showBanner(payload);
    const onBoss = (payload: BossHudPayload) => this.syncBoss(payload);
    const onVictory = () => this.openVictoryOverlay();
    const onKeyDown = (e: KeyboardEvent) => this.handleModalKey(e);

    GameEvents.on(EVENT_NAMES.HUD_SYNC, onSync);
    GameEvents.on(EVENT_NAMES.BANNER_SHOW, onBanner);
    GameEvents.on(EVENT_NAMES.BOSS_HUD, onBoss);
    GameEvents.on(EVENT_NAMES.VICTORY_SHOW, onVictory);
    window.addEventListener('keydown', onKeyDown);

    this.events.once('shutdown', () => {
      GameEvents.off(EVENT_NAMES.HUD_SYNC, onSync);
      GameEvents.off(EVENT_NAMES.BANNER_SHOW, onBanner);
      GameEvents.off(EVENT_NAMES.BOSS_HUD, onBoss);
      GameEvents.off(EVENT_NAMES.VICTORY_SHOW, onVictory);
      window.removeEventListener('keydown', onKeyDown);
    });

    this.sync(gameState.snapshot());
  }

  private getActiveGameplayKey(): string | null {
    for (const key of GAMEPLAY_SCENE_KEYS) {
      if (this.scene.isActive(key) || this.scene.isPaused(key)) {
        return key;
      }
    }
    return null;
  }

  private buildPauseOverlay(): void {
    this.pauseOptionTexts = [];
    this.relicCards = [];

    const backdrop = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x050307, 0.72)
      .setInteractive();
    const panel = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 476, 260, 0x0d0b0e, 0.96)
      .setStrokeStyle(2, PALETTE.bronze);
    const inner = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 468, 252, 0x0d0b0e, 0)
      .setStrokeStyle(1, PALETTE.bronzeDark);

    const header = this.add
      .text(GAME_WIDTH / 2, 68, '圣 骸 停 滞 · PILGRIMAGE PAUSED', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: PALETTE_HEX.goldBright,
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(GAME_WIDTH / 2, 85, '已收集圣骸与苦修圣物 · RELIQUARY', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5);

    const specs: {
      key: RelicCardRefs['key'];
      tex: string;
      unlockedTitle: string;
      unlockedDesc: string;
      lockedTitle: string;
    }[] = [
      {
        key: 'hasRelic',
        tex: 'art_chip_reliquary',
        unlockedTitle: '圣骸磁芯',
        unlockedDesc: '剑伤+25% · 算力120 · 三段剑气波',
        lockedTitle: '圣骸磁芯 (外廊高台)',
      },
      {
        key: 'hasDoubleJump',
        tex: 'relic_double_jump',
        unlockedTitle: '梯度双跃磁芯',
        unlockedDesc: '解锁空中二段跳 · 可登顶高台圣杯',
        lockedTitle: '梯度双跃 (首代圣殿)',
      },
      {
        key: 'hasChalice',
        tex: 'relic_chalice',
        unlockedTitle: '原初权重圣杯',
        unlockedDesc: 'HP120 · 圣油瓶+1 · 剑伤+20%',
        lockedTitle: '权重圣杯 (二段跳秘台)',
      },
      {
        key: 'hasRosary',
        tex: 'relic_rosary',
        unlockedTitle: '过拟合念珠',
        unlockedDesc: '弹反窗延长 · 弹反成功恢复+8 HP',
        lockedTitle: '过拟合念珠 (冷却回廊)',
      },
      {
        key: 'hasBellSeal',
        tex: 'relic_bell_seal',
        unlockedTitle: '钟楼余烬印记',
        unlockedDesc: '祷文威力+35% · 重剑三段破盾',
        lockedTitle: '余烬钟印 (机柜钟楼顶层)',
      },
    ];

    const children: Phaser.GameObjects.GameObject[] = [backdrop, panel, inner, header, sub];

    specs.forEach((sp, i) => {
      const isFullBottom = i === 4;
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = isFullBottom ? GAME_WIDTH / 2 : GAME_WIDTH / 2 - 110 + col * 220;
      const cy = isFullBottom ? 179 : 107 + row * 36;
      const boxW = isFullBottom ? 430 : 210;
      const boxH = isFullBottom ? 28 : 32;

      const box = this.add
        .rectangle(cx, cy, boxW, boxH, 0x161218, 0.92)
        .setStrokeStyle(1, PALETTE.slateMid);
      const iconX = cx - boxW / 2 + 17;
      const textX = cx - boxW / 2 + 32;
      const icon = this.add.image(iconX, cy, sp.tex).setDisplaySize(17, 17);
      const title = this.add
        .text(textX, isFullBottom ? cy - 5 : cy - 10, sp.unlockedTitle, {
          fontFamily: 'monospace',
          fontSize: '9px',
          color: PALETTE_HEX.goldBright,
        })
        .setOrigin(0, 0);
      const desc = this.add
        .text(isFullBottom ? textX + 86 : textX, isFullBottom ? cy - 4 : cy + 2, sp.unlockedDesc, {
          fontFamily: 'monospace',
          fontSize: '8px',
          color: PALETTE_HEX.ivoryShadow,
        })
        .setOrigin(0, 0);

      children.push(box, icon, title, desc);
      this.relicCards.push({
        key: sp.key,
        box,
        icon,
        title,
        desc,
        lockedTitle: sp.lockedTitle,
        unlockedTitle: sp.unlockedTitle,
        unlockedDesc: sp.unlockedDesc,
      });
    });

    this.pauseOptionBaseLabels.forEach((lbl, idx) => {
      const opt = this.add
        .text(GAME_WIDTH / 2, 212 + idx * 20, lbl, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: PALETTE_HEX.ivory,
          backgroundColor: '#161218ee',
          padding: { x: 10, y: 3 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      opt.on('pointerover', () => {
        this.pauseSelected = idx;
        this.refreshModalSelection('pause');
      });
      opt.on('pointerdown', () => {
        this.pauseSelected = idx;
        this.confirmPauseOption();
      });
      this.pauseOptionTexts.push(opt);
      children.push(opt);
    });

    const footer = this.add
      .text(GAME_WIDTH / 2, 286, 'W/S 选择 · Enter/Space 确认 · Esc 恢复游戏', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5);
    children.push(footer);

    this.pauseOverlay = this.add.container(0, 0, children).setDepth(40).setVisible(false);
  }

  private buildVictoryOverlay(): void {
    this.victoryOptionTexts = [];

    const backdrop = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x050307, 0.78)
      .setInteractive();
    const panel = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 464, 248, 0x0d0b0e, 0.97)
      .setStrokeStyle(2, PALETTE.gold);
    const inner = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 456, 240, 0x0d0b0e, 0)
      .setStrokeStyle(1, PALETTE.bronzeDark);

    const title = this.add
      .text(GAME_WIDTH / 2, 76, '神谕已修剪 · PENITENCE FULFILLED', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: PALETTE_HEX.goldBright,
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(GAME_WIDTH / 2, 95, '首代对齐者核心已被终结 · 朝圣圣典结算', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5);

    this.victoryStatsText = this.add
      .text(GAME_WIDTH / 2 - 42, 148, '', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.ivory,
        lineSpacing: 5,
      })
      .setOrigin(0.5);

    this.victoryRankText = this.add
      .text(GAME_WIDTH / 2 + 122, 148, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: PALETTE_HEX.goldBright,
        align: 'center',
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [
      backdrop,
      panel,
      inner,
      title,
      subtitle,
      this.victoryStatsText,
      this.victoryRankText,
    ];

    this.victoryOptionBaseLabels.forEach((lbl, idx) => {
      const opt = this.add
        .text(GAME_WIDTH / 2, 224 + idx * 24, lbl, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: PALETTE_HEX.ivory,
          backgroundColor: '#161218ee',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      opt.on('pointerover', () => {
        this.victorySelected = idx;
        this.refreshModalSelection('victory');
      });
      opt.on('pointerdown', () => {
        this.victorySelected = idx;
        this.confirmVictoryOption();
      });
      this.victoryOptionTexts.push(opt);
      children.push(opt);
    });

    const footer = this.add
      .text(GAME_WIDTH / 2, 282, '继续探索可于圣坛中心拾取【二段跳】并重返外廊秘密圣龛', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.cyanGlow,
      })
      .setOrigin(0.5);
    children.push(footer);

    this.victoryOverlay = this.add.container(0, 0, children).setDepth(42).setVisible(false);
  }

  private handleModalKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    if (this.victoryOpen) {
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown') {
        this.victorySelected = 1 - this.victorySelected;
        this.refreshModalSelection('victory');
        proceduralAudio.playLand();
      } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Escape') {
        this.confirmVictoryOption();
      }
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      if (this.pauseOpen) return;
      const nextOpen = !this.worldMapOverlay.isOpen();
      const activeKey = this.getActiveGameplayKey();
      if (nextOpen && activeKey && this.scene.isActive(activeKey)) {
        this.pausedSceneKey = activeKey;
        this.scene.pause(activeKey);
      } else if (!nextOpen && this.pausedSceneKey && this.scene.isPaused(this.pausedSceneKey)) {
        this.scene.resume(this.pausedSceneKey);
        this.pausedSceneKey = null;
      }
      this.worldMapOverlay.setOpen(nextOpen);
      proceduralAudio.playLand();
      return;
    }

    if (e.code === 'Escape') {
      if (this.worldMapOverlay.isOpen()) {
        this.worldMapOverlay.setOpen(false);
        if (this.pausedSceneKey && this.scene.isPaused(this.pausedSceneKey)) {
          this.scene.resume(this.pausedSceneKey);
          this.pausedSceneKey = null;
        }
        return;
      }
      if (this.pauseOpen) {
        this.closePauseOverlay();
      } else {
        this.openPauseOverlay();
      }
      return;
    }

    if (gameState.debugVisible && !this.pauseOpen && !this.worldMapOverlay.isOpen()) {
      if (e.code === 'F2') {
        gameState.refillDebugVitals();
        this.sync(gameState.snapshot());
        proceduralAudio.playPrayer();
        return;
      }
      if (e.code === 'F3') {
        debugOptions.toggleGodMode();
        this.sync(gameState.snapshot());
        proceduralAudio.playPrayer();
        return;
      }
      if (e.code === 'F4') {
        const activeKey = this.getActiveGameplayKey();
        if (activeKey === 'WorldScene') {
          const order: RoomId[] = ['nave', 'crypt', 'belfry', 'boss'];
          const idx = order.indexOf(gameState.currentRoom);
          const nextBiome = order[(idx + 1) % order.length];
          GameEvents.emit(EVENT_NAMES.TELEPORT_BIOME, nextBiome);
          proceduralAudio.playPrayer();
        } else if (activeKey) {
          const idx = GAMEPLAY_SCENE_KEYS.indexOf(
            activeKey as (typeof GAMEPLAY_SCENE_KEYS)[number]
          );
          const nextKey =
            GAMEPLAY_SCENE_KEYS[(idx + 1) % GAMEPLAY_SCENE_KEYS.length];
          this.scene.get(activeKey).scene.start(nextKey);
        }
        return;
      }
    }

    if (!this.pauseOpen) return;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      this.pauseSelected = (this.pauseSelected + 2) % 3;
      this.refreshModalSelection('pause');
      proceduralAudio.playLand();
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      this.pauseSelected = (this.pauseSelected + 1) % 3;
      this.refreshModalSelection('pause');
      proceduralAudio.playLand();
    } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') {
      this.confirmPauseOption();
    }
  }

  private openPauseOverlay(): void {
    const key = this.getActiveGameplayKey();
    if (!key) return;
    this.pausedSceneKey = key;
    this.scene.pause(key);
    this.pauseOpen = true;
    this.pauseSelected = 0;
    this.syncRelicCards(gameState.snapshot());
    this.refreshModalSelection('pause');
    this.pauseOverlay.setVisible(true);
    proceduralAudio.playLand();
  }

  private closePauseOverlay(): void {
    this.pauseOpen = false;
    this.pauseOverlay.setVisible(false);
    if (this.pausedSceneKey && this.scene.isPaused(this.pausedSceneKey)) {
      this.scene.resume(this.pausedSceneKey);
    }
    this.pausedSceneKey = null;
  }

  private openVictoryOverlay(): void {
    if (this.pauseOpen) this.closePauseOverlay();
    const key = this.getActiveGameplayKey();
    if (key && this.scene.isActive(key)) {
      this.pausedSceneKey = key;
      this.scene.pause(key);
    }
    const snap = gameState.snapshot();
    const secs = Math.floor(snap.elapsedRunMs / 1000);
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    const relicCount =
      (snap.hasRelic ? 1 : 0) +
      (snap.hasDoubleJump ? 1 : 0) +
      (snap.hasChalice ? 1 : 0) +
      (snap.hasRosary ? 1 : 0) +
      (snap.hasBellSeal ? 1 : 0);
    const rank =
      snap.deathCount === 0 && snap.parryCount >= 3
        ? 'S'
        : snap.deathCount <= 2
        ? 'A'
        : 'B';

    this.victoryStatsText.setText(
      [
        `朝圣耗时 · TIME:      ${mm}:${ss}`,
        `成功弹反 · PARRIES:   ${snap.parryCount}`,
        `处决净化 · EXECUTIONS:${snap.executionCount}  (共净化 ${snap.killCount})`,
        `堕落次数 · DEATHS:    ${snap.deathCount}`,
        `圣物收集 · RELICS:    ${relicCount} / 5`,
      ].join('\n')
    );
    this.victoryRankText.setText(`评级 · RANK\n[ ${rank} ]`);
    this.victoryOpen = true;
    this.victorySelected = 0;
    this.refreshModalSelection('victory');
    this.victoryOverlay.setVisible(true);
  }

  private confirmPauseOption(): void {
    if (this.pauseSelected === 0) {
      this.closePauseOverlay();
    } else if (this.pauseSelected === 1) {
      gameState.toggleDebug();
      this.refreshModalSelection('pause');
      proceduralAudio.playLand();
    } else {
      this.returnToTitle();
    }
  }

  private confirmVictoryOption(): void {
    this.victoryOpen = false;
    this.victoryOverlay.setVisible(false);
    if (this.victorySelected === 0) {
      if (this.pausedSceneKey && this.scene.isPaused(this.pausedSceneKey)) {
        this.scene.resume(this.pausedSceneKey);
      }
      this.pausedSceneKey = null;
      proceduralAudio.playRelicPickup();
    } else {
      this.returnToTitle();
    }
  }

  private returnToTitle(): void {
    const key = this.pausedSceneKey ?? this.getActiveGameplayKey();
    this.pauseOpen = false;
    this.victoryOpen = false;
    this.pausedSceneKey = null;
    proceduralAudio.setMusicMode('silent');
    if (key) {
      this.scene.stop(key);
    }
    this.scene.start('TitleScene');
  }

  private syncRelicCards(snap: HudSnapshot): void {
    for (const c of this.relicCards) {
      const owned = snap[c.key];
      c.box.setStrokeStyle(1, owned ? PALETTE.gold : PALETTE.slateMid);
      c.icon.setAlpha(owned ? 1 : 0.25);
      c.title
        .setText(owned ? c.unlockedTitle : c.lockedTitle)
        .setColor(owned ? PALETTE_HEX.goldBright : PALETTE_HEX.slateLight);
      c.desc
        .setText(owned ? c.unlockedDesc : '尚未寻获 · 探索圣殿各域以觉醒')
        .setColor(owned ? PALETTE_HEX.ivory : PALETTE_HEX.ivoryShadow);
    }
  }

  private refreshModalSelection(mode: 'pause' | 'victory'): void {
    if (mode === 'pause') {
      const debugTag = gameState.debugVisible ? '开' : '关';
      this.pauseOptionTexts.forEach((t, i) => {
        const selected = i === this.pauseSelected;
        const base = i === 1 ? `判定框透视 [${debugTag}] · DEBUG [F1]` : this.pauseOptionBaseLabels[i];
        t.setColor(selected ? PALETTE_HEX.goldBright : PALETTE_HEX.ivoryShadow);
        t.setText(selected ? `▶ ${base}` : `  ${base}`);
      });
    } else {
      this.victoryOptionTexts.forEach((t, i) => {
        const selected = i === this.victorySelected;
        t.setColor(selected ? PALETTE_HEX.goldBright : PALETTE_HEX.ivoryShadow);
        t.setText(selected ? `▶ ${this.victoryOptionBaseLabels[i]}` : `  ${this.victoryOptionBaseLabels[i]}`);
      });
    }
  }

  override update(time: number): void {
    if (this.isLowHp) {
      const pulse = 0.25 + Math.abs(Math.sin(time * 0.008)) * 0.45;
      this.lowHpFrame.setStrokeStyle(3, PALETTE.oracleRed, pulse);
    } else {
      this.lowHpFrame.setStrokeStyle(3, PALETTE.oracleRed, 0);
    }
  }

  private setBossHudVisible(visible: boolean): void {
    for (const obj of this.bossBarGroup) {
      (obj as unknown as Phaser.GameObjects.Components.Visible).setVisible(visible);
    }
  }

  private syncBoss(payload: BossHudPayload): void {
    this.setBossHudVisible(payload.visible);
    if (!payload.visible) return;
    this.bossNameText.setText(payload.name);
    this.bossSubText.setText(payload.subtitle ?? '');
    this.bossFill.width = Math.max(
      0,
      Math.round((payload.hp / payload.maxHp) * 332)
    );
    this.bossFill.setFillStyle(
      payload.staggered ? PALETTE.goldBright : PALETTE.crimsonBright
    );
  }

  private sync(snap: HudSnapshot): void {
    this.hpFill.width = Math.max(0, Math.round((snap.hp / snap.maxHp) * 120));
    this.fervourFill.width = Math.max(
      0,
      Math.round((snap.fervour / snap.maxFervour) * 100)
    );
    if (snap.guilt > 0) {
      const guiltW = Math.min(100, Math.max(2, Math.round((snap.guilt / snap.maxFervour) * 100)));
      this.guiltFill.setVisible(true).width = guiltW;
      this.guiltTick.setPosition(121 - guiltW, 29).setVisible(true);
    } else {
      this.guiltFill.setVisible(false);
      this.guiltTick.setVisible(false);
    }
    this.isLowHp = snap.hp > 0 && snap.hp / snap.maxHp <= 0.35;

    this.relicBadge.setVisible(snap.hasRelic);
    this.wingsBadge.setVisible(snap.hasDoubleJump);
    this.chaliceBadge.setVisible(snap.hasChalice);
    this.rosaryBadge.setVisible(snap.hasRosary);
    this.bellSealBadge.setVisible(snap.hasBellSeal);

    this.flaskBoxes.forEach((box, idx) => {
      const full = idx < snap.flasks;
      box
        .setVisible(idx < snap.maxFlasks)
        .setTint(full ? 0xffffff : 0x3b3844)
        .setAlpha(full ? 1 : 0.42);
    });

    const muteLabel = snap.muted ? '静音' : '音效开';
    const jumpTag = snap.hasDoubleJump ? ' [二段跳]' : '';
    this.statsText.setText(
      `烛芯:${snap.beacons} [F] · 弹反:${snap.parryCount} · 处决:${snap.executionCount}${jumpTag} · [M]${muteLabel}`
    );

    // Sync Minimap nodes
    const roomNames: Record<RoomId, string> = {
      crypt: '冷却回廊',
      nave: '圣殿外廊',
      belfry: '机柜钟楼',
      boss: '首代圣殿',
    };
    (['crypt', 'nave', 'belfry', 'boss'] as RoomId[]).forEach((r) => {
      const node = this.mapNodes[r];
      const active = snap.currentRoom === r;
      const seen = snap.discoveredRooms.includes(r);
      if (active) {
        node.setFillStyle(r === 'boss' ? PALETTE.oracleRed : PALETTE.goldBright);
        node.setStrokeStyle(1, PALETTE.ivory);
      } else if (seen) {
        node.setFillStyle(r === 'crypt' ? PALETTE.verdigrisDark : r === 'boss' ? PALETTE.crimsonDark : PALETTE.bronzeDark);
        node.setStrokeStyle(1, PALETTE.bronze);
      } else {
        node.setFillStyle(PALETTE.voidDeep);
        node.setStrokeStyle(1, PALETTE.slateDark);
      }
    });
    this.mapRoomLabel.setText(`${roomNames[snap.currentRoom]} [Tab]全图`);
    if (this.worldMapOverlay?.isOpen()) {
      this.worldMapOverlay.redraw();
    }
    if (snap.guiltFragment) {
      const gx =
        snap.guiltFragment.room === 'crypt'
          ? GAME_WIDTH - 68
          : snap.guiltFragment.room === 'belfry'
          ? GAME_WIDTH - 48
          : GAME_WIDTH - 48;
      const gy = snap.guiltFragment.room === 'belfry' ? 27 : 40;
      this.mapGuiltDot.setPosition(gx, gy).setVisible(true);
    } else {
      this.mapGuiltDot.setVisible(false);
    }

    this.debugText
      .setVisible(snap.debugVisible)
      .setText(
        `STATE: ${snap.playerState} | HP: ${snap.hp}/${snap.maxHp} | COMPUTE: ${snap.fervour}/${snap.maxFervour} | GUILT: ${snap.guilt} | GOD: ${debugOptions.godMode ? 'ON' : 'OFF'} | [F2]回满 [F3]无敌 [F4]切房`
      );

    if (snap.promptHint) {
      this.promptText.setText(snap.promptHint).setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }
  }

  private showBanner(payload: BannerPayload): void {
    this.bannerTween?.stop();
    this.bannerTitle
      .setText(payload.title)
      .setColor(payload.color ?? PALETTE_HEX.goldBright)
      .setAlpha(0);
    this.bannerSub.setText(payload.subtitle ?? '').setAlpha(0);

    this.bannerTween = this.tweens.add({
      targets: [this.bannerTitle, this.bannerSub],
      alpha: 1,
      duration: 240,
      hold: payload.durationMs ?? 1800,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });
  }
}
