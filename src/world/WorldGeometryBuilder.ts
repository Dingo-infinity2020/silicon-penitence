import Phaser from 'phaser';
import { PALETTE } from '../config/constants';
import { BreakableProp } from '../entities/BreakableProp';
import { LadderZone, LedgeZone } from '../entities/Player';
import {
  getBiomeAt,
  TileType,
  WORLD_BREAKABLES,
  WORLD_COLS,
  WORLD_LADDERS,
  WORLD_ROWS,
  WORLD_TILE_SIZE,
  BIOME_DEFS,
} from './WorldMapData';

export interface BuiltWorldGeometry {
  platforms: Phaser.Physics.Arcade.StaticGroup;
  oneWayPlatforms: Phaser.Physics.Arcade.StaticGroup;
  ladders: LadderZone[];
  ledgeZones: LedgeZone[];
  spikeRects: Phaser.Geom.Rectangle[];
  breakables: BreakableProp[];
}

/**
 * Instantiates minimal horizontal-run-merged Arcade physics bodies & visual tile artwork
 * from the 100x34 WorldGrid so large continuous worlds run cleanly at 60/120fps.
 */
export function buildWorldGeometry(
  scene: Phaser.Scene,
  grid: TileType[][]
): BuiltWorldGeometry {
  const platforms = scene.physics.add.staticGroup();
  const oneWayPlatforms = scene.physics.add.staticGroup();
  const ladders: LadderZone[] = [];
  const ledgeZones: LedgeZone[] = [];
  const spikeRects: Phaser.Geom.Rectangle[] = [];
  const breakables: BreakableProp[] = [];

  // Single Graphics pass for solid stone body blocks & subtle masonry bevels
  const wallGfx = scene.add.graphics().setDepth(4);

  for (let r = 0; r < WORLD_ROWS; r++) {
    let runStart = -1;
    for (let c = 0; c <= WORLD_COLS; c++) {
      const isSolid = c < WORLD_COLS && grid[r][c] === TileType.SOLID_STONE;
      if (isSolid && runStart === -1) {
        runStart = c;
      } else if (!isSolid && runStart !== -1) {
        const runCols = c - runStart;
        const w = runCols * WORLD_TILE_SIZE;
        const h = WORLD_TILE_SIZE;
        const cx = runStart * WORLD_TILE_SIZE + w / 2;
        const cy = r * WORLD_TILE_SIZE + h / 2;

        // Visual dark obsidian cathedral block fill
        wallGfx.fillStyle(0x100e14, 1);
        wallGfx.fillRect(runStart * WORLD_TILE_SIZE, r * WORLD_TILE_SIZE, w, h);
        wallGfx.lineStyle(1, 0x1d1a24, 0.7);
        wallGfx.strokeRect(runStart * WORLD_TILE_SIZE, r * WORLD_TILE_SIZE, w, h);

        // Merged static physics collider
        const rect = scene.add.rectangle(cx, cy, w, h, 0x000000, 0);
        scene.physics.add.existing(rect, true);
        platforms.add(rect);
        runStart = -1;
      }
    }
  }

  // Render crisp HD stone_floor cap tiles on exposed floor surfaces, plus platforms & spikes
  for (let r = 0; r < WORLD_ROWS; r++) {
    let platRunStart = -1;

    for (let c = 0; c <= WORLD_COLS; c++) {
      const cell = c < WORLD_COLS ? grid[r][c] : TileType.AIR;
      const biomeTint =
        c < WORLD_COLS
          ? BIOME_DEFS[getBiomeAt(c * WORLD_TILE_SIZE + 16, r * WORLD_TILE_SIZE + 16)].floorTint
          : 0xffffff;

      if (c < WORLD_COLS && cell === TileType.SOLID_STONE) {
        const exposedTop = r > 0 && grid[r - 1][c] !== TileType.SOLID_STONE;
        if (exposedTop) {
          const tile = scene.add
            .image(
              c * WORLD_TILE_SIZE + 16,
              r * WORLD_TILE_SIZE + 12,
              'stone_floor'
            )
            .setDisplaySize(32, 24)
            .setDepth(5);
          if (biomeTint !== 0xffffff) tile.setTint(biomeTint);
        }
      } else if (c < WORLD_COLS && cell === TileType.SPIKES) {
        const wx = c * WORLD_TILE_SIZE + 16;
        const wy = (r + 1) * WORLD_TILE_SIZE;
        scene.add
          .image(wx, wy - 7, 'spike_cables')
          .setDisplaySize(32, 14)
          .setDepth(6);
        spikeRects.push(new Phaser.Geom.Rectangle(wx - 14, wy - 12, 28, 12));
      }

      if (c < WORLD_COLS && cell === TileType.PLATFORM) {
        if (platRunStart === -1) platRunStart = c;
        const p = oneWayPlatforms.create(
          c * WORLD_TILE_SIZE + 16,
          r * WORLD_TILE_SIZE + 7,
          'stone_platform'
        ) as Phaser.Physics.Arcade.Sprite;
        if (biomeTint !== 0xffffff) p.setTint(biomeTint);
        p.setDisplaySize(32, 14).setDepth(5).refreshBody();
        const body = p.body as Phaser.Physics.Arcade.StaticBody;
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      } else if (platRunStart !== -1) {
        ledgeZones.push({
          leftX: platRunStart * WORLD_TILE_SIZE,
          rightX: c * WORLD_TILE_SIZE,
          topY: r * WORLD_TILE_SIZE,
        });
        platRunStart = -1;
      }
    }
  }

  for (const ls of WORLD_LADDERS) {
    const biomeTint = BIOME_DEFS[getBiomeAt(ls.x, (ls.topY + ls.bottomY) / 2)].floorTint;
    const h = ls.bottomY - ls.topY;
    const img = scene.add
      .tileSprite(ls.x, ls.topY + h / 2, 24, h, 'ladder_tile')
      .setDepth(4);
    if (biomeTint !== 0xffffff) img.setTint(biomeTint);
    ladders.push({ ...ls });
  }

  for (const bp of WORLD_BREAKABLES) {
    breakables.push(new BreakableProp(scene, bp.x, bp.groundY));
  }

  // Subtle ambient rim highlight along Boss Sanctum floor
  scene.add
    .rectangle(2688, 704, 640, 1, PALETTE.crimsonBright, 0.28)
    .setDepth(5);

  return { platforms, oneWayPlatforms, ladders, ledgeZones, spikeRects, breakables };
}
