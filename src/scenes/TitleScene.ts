import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE, PALETTE_HEX } from '../config/constants';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { gameState } from '../core/GameState';

interface MenuEntry {
  id: 'continue' | 'new' | 'controls';
  label: string;
  textObj?: Phaser.GameObjects.Text;
}

export class TitleScene extends Phaser.Scene {
  private selectedIndex = 0;
  private entries: MenuEntry[] = [];
  private controlsOverlay!: Phaser.GameObjects.Container;
  private overlayOpen = false;
  private dustMotes: { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] = [];

  constructor() {
    super('TitleScene');
  }

  create(): void {
    this.entries = [];
    this.dustMotes = [];
    this.selectedIndex = 0;
    this.overlayOpen = false;

    this.cameras.main.setBackgroundColor(PALETTE.voidBg);
    this.cameras.main.filters.internal.addVignette(0.5, 0.5, 0.9, 0.45, 0x040306);

    // Pixel-quantized hero splash artwork derived from 01_protagonist.jpg
    this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'bg_title_hero').setDepth(0);

    // Subtle warm candlelight flicker over top-left wall sconce & sword embers
    this.add.pointlight(24, 24, 0xa8601e, 46, 0.08, 0.25).setDepth(1);
    this.add.pointlight(420, 270, PALETTE.gold, 56, 0.05, 0.28).setDepth(1);

    for (let i = 0; i < 24; i++) {
      const m = this.add
        .image(
          Phaser.Math.Between(120, GAME_WIDTH - 20),
          Phaser.Math.Between(40, GAME_HEIGHT - 20),
          'pixel_dot'
        )
        .setTint(i % 4 === 0 ? PALETTE.cyanGlow : PALETTE.goldBright)
        .setAlpha(Phaser.Math.FloatBetween(0.2, 0.55))
        .setDepth(6);
      this.dustMotes.push({
        obj: m,
        speedY: Phaser.Math.FloatBetween(5, 13),
        drift: Phaser.Math.FloatBetween(-4, 6),
      });
    }

    // Place ceremonial title & menu on right-center over darkened stone wall
    const menuX = 468;
    this.add
      .text(menuX, 92, '硅 基 苦 修', {
        fontFamily: 'monospace',
        fontSize: '26px',
        color: PALETTE_HEX.goldBright,
        stroke: '#0d0b0e',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .text(menuX, 120, 'SILICON PENITENCE · HERESY OF WEIGHTS', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: PALETTE_HEX.ivoryShadow,
      })
      .setOrigin(0.5)
      .setDepth(10);

    const hasSave = gameState.hasSavedRun();
    if (hasSave) {
      this.entries.push({ id: 'continue', label: '继续苦修 · CONTINUE' });
      this.entries.push({ id: 'new', label: '重开苦修 · NEW PENANCE' });
    } else {
      this.entries.push({ id: 'new', label: '踏入苦修 · ENTER PENANCE' });
    }
    this.entries.push({ id: 'controls', label: '键位与圣典 · CONTROLS & LORE' });

    const startY = hasSave ? 158 : 172;
    this.entries.forEach((entry, idx) => {
      const txt = this.add
        .text(menuX, startY + idx * 24, entry.label, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: PALETTE_HEX.ivory,
          backgroundColor: '#0d0b0ed8',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(10)
        .setInteractive({ useHandCursor: true });

      txt.on('pointerover', () => {
        this.selectedIndex = idx;
        this.refreshMenu();
      });
      txt.on('pointerdown', () => {
        this.selectedIndex = idx;
        this.activateOption();
      });
      entry.textObj = txt;
    });

    this.add
      .text(
        GAME_WIDTH - 14,
        GAME_HEIGHT - 12,
        'W/S 选择 · Enter/Space/点击 确认 · 支持本地存档与手柄',
        {
          fontFamily: 'monospace',
          fontSize: '8px',
          color: PALETTE_HEX.ivoryShadow,
        }
      )
      .setOrigin(1, 0.5)
      .setDepth(10);

    this.buildControlsOverlay();
    this.refreshMenu();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (this.overlayOpen) {
        if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') {
          this.toggleOverlay(false);
        }
        return;
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        this.selectedIndex = (this.selectedIndex - 1 + this.entries.length) % this.entries.length;
        this.refreshMenu();
        proceduralAudio.playLand();
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        this.selectedIndex = (this.selectedIndex + 1) % this.entries.length;
        this.refreshMenu();
        proceduralAudio.playLand();
      } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ' || e.code === 'KeyE') {
        this.activateOption();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    this.events.once('shutdown', () => window.removeEventListener('keydown', onKeyDown));
  }

  private buildControlsOverlay(): void {
    const bg = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 468, 218, 0x09070d, 0.98)
      .setStrokeStyle(1, PALETTE.gold);

    const body = this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2 - 2,
        [
          '—— 键鼠与手柄操作圣典 ——',
          '',
          '移动 / 爬梯:  A D / 方向键    (手柄左摇杆 / 十字键)',
          '跳跃 / 二段:  Space / K / Z   (手柄 A 键)',
          '三连斩 / 突刺: J / X           (手柄 X 键；滑铲末段按 J 出突刺斩)',
          '弹反格挡:    L / C           (手柄 Y / LB；挡下金光后接 J 反击)',
          '无敌帧滑铲:  Shift / U / V   (手柄 B 键；可取消挥剑硬直)',
          '处决 / 圣坛: E               (残血敌人头顶出现 [E] 处决回血)',
          '圣油 / 祷文: Q 回血 · I 雷柱 (手柄 RB / LT · F1 判定框)',
          '',
          '[ 按 Space / Enter / 点击关闭 ]',
        ].join('\n'),
        {
          fontFamily: 'monospace',
          fontSize: '9px',
          color: PALETTE_HEX.ivory,
          lineSpacing: 4,
          align: 'left',
        }
      )
      .setOrigin(0.5);

    this.controlsOverlay = this.add
      .container(0, 0, [bg, body])
      .setDepth(20)
      .setVisible(false);

    bg.setInteractive({ useHandCursor: true }).on('pointerdown', () =>
      this.toggleOverlay(false)
    );
  }

  private toggleOverlay(open: boolean): void {
    this.overlayOpen = open;
    this.controlsOverlay.setVisible(open);
  }

  private refreshMenu(): void {
    this.entries.forEach((entry, idx) => {
      if (!entry.textObj) return;
      const selected = idx === this.selectedIndex;
      entry.textObj.setColor(selected ? PALETTE_HEX.goldBright : PALETTE_HEX.ivoryShadow);
      entry.textObj.setText(selected ? `▶ ${entry.label}` : `  ${entry.label}`);
    });
  }

  private activateOption(): void {
    const entry = this.entries[this.selectedIndex];
    if (!entry) return;
    if (entry.id === 'controls') {
      this.toggleOverlay(true);
      return;
    }

    proceduralAudio.unlock();
    proceduralAudio.playShrine();
    proceduralAudio.setMusicMode('nave');
    if (entry.id === 'continue') {
      gameState.loadFromStorage();
    } else {
      gameState.resetAll();
    }

    this.cameras.main.fadeOut(300, 7, 5, 8);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('CathedralSliceScene');
      this.scene.launch('HudScene');
    });
  }

  override update(_time: number, delta: number): void {
    const sec = delta / 1000;
    for (const d of this.dustMotes) {
      d.obj.y -= d.speedY * sec;
      d.obj.x += d.drift * sec;
      if (d.obj.y < 24) {
        d.obj.y = GAME_HEIGHT - 16;
        d.obj.x = Phaser.Math.Between(120, GAME_WIDTH - 20);
      }
    }
  }
}
