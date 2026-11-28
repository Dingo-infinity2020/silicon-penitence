import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE, PALETTE_HEX } from '../config/constants';
import { gameState, RoomId } from '../core/GameState';
import {
  BOSS_ARENA_BOUNDS,
  createWorldGrid,
  getBiomeAt,
  TileType,
  WORLD_COLS,
  WORLD_CRYSTAL_WALLS,
  WORLD_RELICS,
  WORLD_ROWS,
  WORLD_SHRINES,
  WORLD_SLUICE,
  WORLD_TILE_SIZE,
} from '../world/WorldMapData';

/**
 * Terraria-inspired full-screen Fog-of-War Cathedral Cartography Modal ([Tab]).
 */
export class WorldMapOverlay {
  readonly container: Phaser.GameObjects.Container;
  private gfx: Phaser.GameObjects.Graphics;
  private infoText: Phaser.GameObjects.Text;
  private grid = createWorldGrid();
  private visible = false;

  constructor(scene: Phaser.Scene) {
    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x050408, 0.84);
    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 540, 250, 0x0e0c12, 0.97)
      .setStrokeStyle(1, PALETTE.gold);
    const inner = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 534, 244)
      .setStrokeStyle(1, PALETTE.bronzeDark);

    const title = scene.add
      .text(GAME_WIDTH / 2, 68, '圣殿全域勘测图 · CATHEDRAL CARTOGRAPHY', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: PALETTE_HEX.goldBright,
      })
      .setOrigin(0.5);

    const legend = scene.add
      .text(
        GAME_WIDTH / 2,
        83,
        '◆当前方位  ●校准神龛  ★未获圣物  ◈遗落罪孽  ☠首代圣堂  [Tab / Esc] 关闭',
        {
          fontFamily: 'monospace',
          fontSize: '8px',
          color: PALETTE_HEX.ivoryShadow,
        }
      )
      .setOrigin(0.5);

    this.gfx = scene.add.graphics();
    this.infoText = scene.add
      .text(GAME_WIDTH / 2, 286, '', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE_HEX.cyanGlow,
      })
      .setOrigin(0.5);

    this.container = scene.add
      .container(0, 0, [backdrop, panel, inner, title, legend, this.gfx, this.infoText])
      .setDepth(45)
      .setVisible(false);
  }

  isOpen(): boolean {
    return this.visible;
  }

  setOpen(open: boolean): void {
    this.visible = open;
    this.container.setVisible(open);
    if (open) {
      this.redraw();
    }
  }

  redraw(): void {
    if (!this.visible) return;
    const cell = 5;
    const originX = Math.floor((GAME_WIDTH - WORLD_COLS * cell) / 2); // 70
    const originY = 96; // 96..266
    const explored = gameState.getExploredSet();

    this.gfx.clear();
    this.gfx.fillStyle(0x060509, 1);
    this.gfx.fillRect(originX - 2, originY - 2, WORLD_COLS * cell + 4, WORLD_ROWS * cell + 4);

    const stoneColor: Record<RoomId, number> = {
      nave: 0x3b3646,
      crypt: 0x243e47,
      belfry: 0x4b3d2c,
      boss: 0x4b2025,
    };
    const airColor: Record<RoomId, number> = {
      nave: 0x181520,
      crypt: 0x101d24,
      belfry: 0x1c1714,
      boss: 0x211116,
    };

    for (let r = 0; r < WORLD_ROWS; r++) {
      for (let c = 0; c < WORLD_COLS; c++) {
        if (!explored.has(`${c},${r}`)) continue;
        const px = originX + c * cell;
        const py = originY + r * cell;
        const biome = getBiomeAt(c * WORLD_TILE_SIZE + 16, r * WORLD_TILE_SIZE + 16);
        const t = this.grid[r][c];
        if (t === TileType.SOLID_STONE) {
          this.gfx.fillStyle(stoneColor[biome], 1);
          this.gfx.fillRect(px, py, cell, cell);
        } else if (t === TileType.PLATFORM) {
          this.gfx.fillStyle(airColor[biome], 1);
          this.gfx.fillRect(px, py, cell, cell);
          this.gfx.fillStyle(PALETTE.gold, 1);
          this.gfx.fillRect(px, py, cell, 2);
        } else if (t === TileType.SPIKES) {
          this.gfx.fillStyle(airColor[biome], 1);
          this.gfx.fillRect(px, py, cell, cell);
          this.gfx.fillStyle(PALETTE.oracleRed, 1);
          this.gfx.fillRect(px, py + cell - 2, cell, 2);
        } else {
          this.gfx.fillStyle(airColor[biome], 1);
          this.gfx.fillRect(px, py, cell, cell);
        }
      }
    }

    const toMap = (wx: number, wy: number) => ({
      x: originX + (wx / WORLD_TILE_SIZE) * cell,
      y: originY + (wy / WORLD_TILE_SIZE) * cell,
    });

    // Molten Trench vs Cooled Bridge inside explored Crypt columns
    for (let c = WORLD_SLUICE.trenchStartCol; c <= WORLD_SLUICE.trenchEndCol; c++) {
      const r = WORLD_SLUICE.trenchRow;
      if (!explored.has(`${c},${r}`)) continue;
      this.gfx.fillStyle(gameState.coolantDrained ? PALETTE.cyanCold : PALETTE.oracleRed, 1);
      this.gfx.fillRect(originX + c * cell, originY + r * cell, cell, 3);
    }

    // Unbroken crystal walls inside explored cells
    for (const w of WORLD_CRYSTAL_WALLS) {
      if (gameState.isWallBroken(w.id)) continue;
      const wc = Math.floor(w.x / WORLD_TILE_SIZE);
      const wr = Math.floor((w.bottomY - 32) / WORLD_TILE_SIZE);
      if (!explored.has(`${wc},${wr}`)) continue;
      const pt = toMap(w.x, w.bottomY - 48);
      this.gfx.fillStyle(w.tier === 1 ? PALETTE.cyanGlow : PALETTE.goldBright, 1);
      this.gfx.fillRect(pt.x - 1.5, pt.y - 6, 3, 12);
    }

    // Placed Ember Beacons
    for (const b of gameState.placedBeacons) {
      const pt = toMap(b.x, b.y);
      this.gfx.fillStyle(PALETTE.goldBright, 0.95);
      this.gfx.fillCircle(pt.x, pt.y, 1.8);
    }

    // Shrines (show green/gold marker if explored)
    for (const s of WORLD_SHRINES) {
      const sc = Math.floor(s.x / WORLD_TILE_SIZE);
      const sr = Math.floor((s.groundY - 16) / WORLD_TILE_SIZE);
      if (!explored.has(`${sc},${sr}`)) continue;
      const pt = toMap(s.x, s.groundY - 16);
      this.gfx.fillStyle(0x44ff88, 1);
      this.gfx.fillCircle(pt.x, pt.y, 2.5);
    }

    // Uncollected relics inside explored cells
    for (const rel of WORLD_RELICS) {
      const owned =
        (rel.kind === 'thorn_core' && gameState.hasRelic) ||
        (rel.kind === 'double_jump' && gameState.hasDoubleJump) ||
        (rel.kind === 'chalice' && gameState.hasChalice) ||
        (rel.kind === 'rosary' && gameState.hasRosary) ||
        (rel.kind === 'bell_seal' && gameState.hasBellSeal);
      if (owned) continue;
      const rc = Math.floor(rel.x / WORLD_TILE_SIZE);
      const rr = Math.floor(rel.y / WORLD_TILE_SIZE);
      if (!explored.has(`${rc},${rr}`)) continue;
      const pt = toMap(rel.x, rel.y);
      this.gfx.fillStyle(PALETTE.goldBright, 1);
      this.gfx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }

    // Guilt Fragment marker
    if (gameState.guiltFragment) {
      const pt = toMap(gameState.guiltFragment.x, gameState.guiltFragment.y - 12);
      this.gfx.fillStyle(PALETTE.cyanGlow, 1);
      this.gfx.fillCircle(pt.x, pt.y, 3);
    }

    // Boss Sanctum skull / gate marker
    const bossPt = toMap(
      BOSS_ARENA_BOUNDS.leftX + BOSS_ARENA_BOUNDS.width / 2,
      BOSS_ARENA_BOUNDS.groundY - 40
    );
    this.gfx.fillStyle(gameState.bossDefeated ? PALETTE.slateLight : PALETTE.oracleRed, 0.9);
    this.gfx.fillCircle(bossPt.x, bossPt.y, 3);

    // Player current location
    const pPt = toMap(gameState.worldX, gameState.worldY);
    this.gfx.fillStyle(PALETTE.goldBright, 1);
    this.gfx.lineStyle(1, PALETTE.ivory, 1);
    this.gfx.fillRect(pPt.x - 2.5, pPt.y - 2.5, 5, 5);
    this.gfx.strokeRect(pPt.x - 2.5, pPt.y - 2.5, 5, 5);

    const pct = Math.min(100, Math.round((explored.size / (WORLD_COLS * WORLD_ROWS)) * 100));
    this.infoText.setText(
      `探索完成度: ${pct}% (${explored.size}/${WORLD_COLS * WORLD_ROWS} 格)  ·  当前区域: ${gameState.currentRoom.toUpperCase()}`
    );
  }
}
