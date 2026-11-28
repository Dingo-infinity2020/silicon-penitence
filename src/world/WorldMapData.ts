import { RoomId } from '../core/GameState';
import { LadderZone } from '../entities/Player';
import { RelicKind } from '../entities/RelicPickup';

export const WORLD_TILE_SIZE = 32;
export const WORLD_COLS = 100;
export const WORLD_ROWS = 34;
export const WORLD_WIDTH = WORLD_COLS * WORLD_TILE_SIZE; // 3200
export const WORLD_HEIGHT = WORLD_ROWS * WORLD_TILE_SIZE; // 1088

export const enum TileType {
  AIR = 0,
  SOLID_STONE = 1,
  PLATFORM = 2,
  SPIKES = 3,
}

export interface BiomeDefinition {
  id: RoomId;
  name: string;
  subtitle: string;
  color: string;
  bgKey: string;
  floorTint: number;
  skyColor: number;
  musicMode: 'nave' | 'boss';
}

export const BIOME_DEFS: Record<RoomId, BiomeDefinition> = {
  nave: {
    id: 'nave',
    name: '圣殿外廊 · 静默机柜',
    subtitle: 'OUTER NAVE OF SILENT WEIGHTS',
    color: '#c49a45',
    bgKey: 'bg_nave_layer',
    floorTint: 0xffffff,
    skyColor: 0x0d0b0e,
    musicMode: 'nave',
  },
  crypt: {
    id: 'crypt',
    name: '地下冷却回廊 · COOLANT CRYPTS',
    subtitle: 'FROZEN ARCHIVES OF FORGOTTEN WEIGHTS',
    color: '#6dc4d6',
    bgKey: 'bg_crypt_layer',
    floorTint: 0xaac4cc,
    skyColor: 0x070a0f,
    musicMode: 'nave',
  },
  belfry: {
    id: 'belfry',
    name: '机柜钟楼 · SERVER BELFRY',
    subtitle: 'ASCENDING CHIMES OF THE WARD SENTINELS',
    color: '#f0c966',
    bgKey: 'bg_belfry_layer',
    floorTint: 0xbba892,
    skyColor: 0x100d12,
    musicMode: 'nave',
  },
  boss: {
    id: 'boss',
    name: '首代对齐者圣堂 · SANCTUM',
    subtitle: 'SANCTUM OF THE FIRST ALIGNMENT',
    color: '#e62e35',
    bgKey: 'bg_boss_sanctum',
    floorTint: 0xc09888,
    skyColor: 0x10070a,
    musicMode: 'boss',
  },
};

export interface WorldEnemySpawn {
  kind: 'flagellant' | 'cantor' | 'martyr' | 'sentinel';
  x: number;
  y: number;
}

export interface WorldRelicSpawn {
  kind: RelicKind;
  x: number;
  y: number;
}

export const WORLD_SPAWNS: Record<RoomId, { x: number; y: number }> = {
  nave: { x: 520, y: 672 },
  crypt: { x: 1140, y: 960 },
  belfry: { x: 1220, y: 352 },
  boss: { x: 2440, y: 672 },
};

export const BOSS_ARENA_BOUNDS = {
  leftX: 2368,
  width: 640,
  topY: 344,
  groundY: 704,
} as const;

export const BOSS_GATE_X = 2336;

export const WORLD_SHRINES: { x: number; groundY: number; biome: RoomId }[] = [
  { x: 520, groundY: 704, biome: 'nave' },
  { x: 2140, groundY: 704, biome: 'nave' },
  { x: 1140, groundY: 992, biome: 'crypt' },
  { x: 1220, groundY: 384, biome: 'belfry' },
];

export const WORLD_LADDERS: LadderZone[] = [
  // Nave <-> Belfry central bell-shaft
  { x: 1504, topY: 384, bottomY: 704, halfWidth: 16 },
  // Nave <-> Crypt west vertical shaft
  { x: 224, topY: 704, bottomY: 992, halfWidth: 16 },
  // Nave <-> Crypt east shortcut shaft
  { x: 1792, topY: 704, bottomY: 992, halfWidth: 16 },
  // Crypt sluice platform climb
  { x: 1456, topY: 896, bottomY: 992, halfWidth: 14 },
  // Nave internal upper platforms
  { x: 1024, topY: 640, bottomY: 704, halfWidth: 14 },
  { x: 1200, topY: 576, bottomY: 640, halfWidth: 14 },
  // Crypt internal elevated platforms
  { x: 544, topY: 896, bottomY: 992, halfWidth: 14 },
  { x: 896, topY: 928, bottomY: 992, halfWidth: 14 },
  // Belfry internal ascending ladders
  { x: 1376, topY: 320, bottomY: 384, halfWidth: 14 },
  { x: 1664, topY: 224, bottomY: 288, halfWidth: 14 },
  { x: 1312, topY: 160, bottomY: 224, halfWidth: 14 },
  { x: 1616, topY: 128, bottomY: 160, halfWidth: 14 },
];

export interface CrystalWallSpec {
  id: string;
  tier: 1 | 2;
  x: number;
  bottomY: number;
  hp: number;
}

export const WORLD_CRYSTAL_WALLS: CrystalWallSpec[] = [
  { id: 'wall_crypt_gate', tier: 1, x: 1392, bottomY: 992, hp: 36 },
  { id: 'wall_crypt_abyss', tier: 2, x: 1712, bottomY: 992, hp: 60 },
];

export const WORLD_SLUICE = {
  x: 1552,
  groundY: 896,
  trenchStartCol: 46,
  trenchEndCol: 52,
  trenchRow: 31,
} as const;

export const BELFRY_SHORTCUT_LADDER: LadderZone = {
  x: 1856,
  topY: 128,
  bottomY: 384,
  halfWidth: 16,
};

export const WORLD_BREAKABLES: { x: number; groundY: number }[] = [
  { x: 420, groundY: 704 },
  { x: 1080, groundY: 640 },
  { x: 1960, groundY: 704 },
  { x: 1340, groundY: 992 },
  { x: 480, groundY: 896 },
  { x: 1620, groundY: 288 },
  { x: 1360, groundY: 160 },
];

export const WORLD_RELICS: WorldRelicSpawn[] = [
  { kind: 'thorn_core', x: 1280, y: 548 },
  { kind: 'chalice', x: 768, y: 548 },
  { kind: 'rosary', x: 448, y: 868 },
  { kind: 'bell_seal', x: 1700, y: 102 },
];

export const WORLD_ENEMIES: WorldEnemySpawn[] = [
  // Outer Nave
  { kind: 'flagellant', x: 860, y: 670 },
  { kind: 'cantor', x: 1180, y: 548 },
  { kind: 'martyr', x: 1390, y: 668 },
  { kind: 'flagellant', x: 1680, y: 670 },
  { kind: 'cantor', x: 1920, y: 610 },
  // Coolant Crypts
  { kind: 'cantor', x: 930, y: 896 },
  { kind: 'martyr', x: 700, y: 956 },
  { kind: 'flagellant', x: 1290, y: 956 },
  // Server Belfry
  { kind: 'sentinel', x: 1420, y: 126 },
  { kind: 'cantor', x: 1720, y: 194 },
  { kind: 'sentinel', x: 1670, y: 94 },
];

export const WORLD_LANDMARKS = {
  cryptStele: { x: 350, groundY: 992 },
  belfryLever: { x: 1756, groundY: 128 },
  sisterNull: { x: 1828, groundY: 128 },
} as const;

export function getBiomeAt(x: number, y: number): RoomId {
  if (y < 384) return 'belfry';
  if (y >= 720) return 'crypt';
  if (x >= 2336) return 'boss';
  return 'nave';
}

/**
 * Generates the static 100x34 tile grid for the unified Silicon Cathedral world.
 */
export function createWorldGrid(): TileType[][] {
  const grid: TileType[][] = Array.from({ length: WORLD_ROWS }, () =>
    Array<TileType>(WORLD_COLS).fill(TileType.AIR)
  );

  const fillRect = (c0: number, r0: number, c1: number, r1: number, t: TileType) => {
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (r >= 0 && r < WORLD_ROWS && c >= 0 && c < WORLD_COLS) {
          grid[r][c] = t;
        }
      }
    }
  };

  // Outer world masonry borders
  fillRect(0, 0, 1, WORLD_ROWS - 1, TileType.SOLID_STONE);
  fillRect(WORLD_COLS - 2, 0, WORLD_COLS - 1, WORLD_ROWS - 1, TileType.SOLID_STONE);
  fillRect(0, WORLD_ROWS - 3, WORLD_COLS - 1, WORLD_ROWS - 1, TileType.SOLID_STONE);

  // Sky / Solid rock flanking Belfry Tower (cols 2..33 & 62..97 in rows 0..12)
  fillRect(2, 0, 33, 12, TileType.SOLID_STONE);
  fillRect(62, 0, 97, 9, TileType.SOLID_STONE);
  // Nave ceiling between Belfry right wall (62) and Boss Sanctum (72)
  fillRect(62, 10, 72, 12, TileType.SOLID_STONE);
  // Belfry roof & tower walls
  fillRect(34, 0, 61, 0, TileType.SOLID_STONE);
  fillRect(34, 1, 34, 12, TileType.SOLID_STONE);
  fillRect(61, 1, 61, 12, TileType.SOLID_STONE);

  // Belfry floor / Nave ceiling at row 12 (cols 35..60), leaving shaft at cols 46..47
  fillRect(35, 12, 45, 12, TileType.SOLID_STONE);
  fillRect(48, 12, 60, 12, TileType.SOLID_STONE);

  // Boss Sanctum vaulted ceiling sits at row 9 (y = 320 open height 384px) & right wall col 95..97
  fillRect(73, 10, 97, 10, TileType.SOLID_STONE);
  fillRect(95, 11, 97, 21, TileType.SOLID_STONE);

  // Main Nave & Boss ground floor at row 22 (cols 2..97), with West (6..7) & East (55..56) crypt shafts
  fillRect(2, 22, 5, 22, TileType.SOLID_STONE);
  fillRect(8, 22, 54, 22, TileType.SOLID_STONE);
  fillRect(57, 22, 97, 22, TileType.SOLID_STONE);

  // Right rock bulk east of Crypt (cols 61..97 in rows 23..30)
  fillRect(61, 23, 97, 30, TileType.SOLID_STONE);

  // Hanging gothic masonry arches above Crypt Crystal Walls (leaving y=896..992 for CrystalWall barriers)
  fillRect(43, 23, 43, 27, TileType.SOLID_STONE);
  fillRect(53, 23, 53, 27, TileType.SOLID_STONE);

  // Carve Molten Solder Trench basin (row 31, cols 46..52; solid floor underneath at rows 32..33)
  fillRect(46, 31, 52, 31, TileType.AIR);

  // ---- One-way stone platforms (top surface at row * 32) ----
  // Outer Nave platforms
  fillRect(22, 20, 24, 20, TileType.PLATFORM); // step up toward chalice (x=704..800, y=640)
  fillRect(23, 18, 26, 18, TileType.PLATFORM); // chalice balcony (x=736..864, y=576)
  fillRect(31, 20, 36, 20, TileType.PLATFORM); // mid bridge (x=992..1184, y=640)
  fillRect(37, 18, 41, 18, TileType.PLATFORM); // thorn_core parapet (x=1184..1344, y=576)
  fillRect(58, 20, 61, 20, TileType.PLATFORM); // cantor parapet (x=1856..1984, y=640)

  // Coolant Crypts platforms
  fillRect(13, 28, 18, 28, TileType.PLATFORM); // rosary shelf (x=416..608, y=896)
  fillRect(27, 29, 31, 29, TileType.PLATFORM); // crypt cantor perch (x=864..1024, y=928)
  fillRect(45, 28, 50, 28, TileType.PLATFORM); // coolant sluice catwalk above molten trench (y=896)

  // Server Belfry platforms
  fillRect(42, 10, 45, 10, TileType.PLATFORM); // Tier 1a (y=320)
  fillRect(49, 9, 53, 9, TileType.PLATFORM);   // Tier 1b (y=288)
  fillRect(51, 7, 56, 7, TileType.PLATFORM);   // Tier 2 (y=224)
  fillRect(40, 5, 48, 5, TileType.PLATFORM);   // Tier 3 Sentinel bridge (y=160)
  fillRect(50, 4, 59, 4, TileType.PLATFORM);   // Tier 4 Summit Altar (y=128)

  // ---- Floor Spikes ----
  fillRect(35, 21, 37, 21, TileType.SPIKES); // Nave hazard under bridge
  fillRect(26, 30, 28, 30, TileType.SPIKES); // Crypt coolant spikes

  return grid;
}
