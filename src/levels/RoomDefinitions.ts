import { GROUND_Y, LEVEL_HEIGHT, LEVEL_WIDTH } from '../config/constants';
import { LadderZone } from '../entities/Player';

export interface PlatformSpec {
  startX: number;
  count: number;
  y: number;
}

export interface RoomLayoutSpec {
  width: number;
  height: number;
  groundY: number;
  platforms: PlatformSpec[];
  ladders: LadderZone[];
  spikes: number[];
  breakables: { x: number; groundY: number }[];
}

export const NAVE_LAYOUT: RoomLayoutSpec = {
  width: LEVEL_WIDTH,
  height: LEVEL_HEIGHT,
  groundY: GROUND_Y,
  platforms: [
    { startX: 304, count: 2, y: GROUND_Y - 46 },
    { startX: 384, count: 3, y: GROUND_Y - 134 },
    { startX: 736, count: 6, y: GROUND_Y - 64 },
    { startX: 896, count: 4, y: GROUND_Y - 118 },
    { startX: 1120, count: 3, y: GROUND_Y - 64 },
  ],
  ladders: [
    { x: 754, topY: GROUND_Y - 71, bottomY: GROUND_Y, halfWidth: 14 },
    { x: 896, topY: GROUND_Y - 125, bottomY: GROUND_Y - 71, halfWidth: 14 },
  ],
  spikes: [864, 896, 928],
  breakables: [
    { x: 224, groundY: GROUND_Y },
    { x: 780, groundY: GROUND_Y - 71 },
    { x: 1456, groundY: GROUND_Y },
  ],
};

export const CRYPT_LAYOUT: RoomLayoutSpec = {
  width: 1160,
  height: LEVEL_HEIGHT,
  groundY: GROUND_Y,
  platforms: [
    { startX: 608, count: 5, y: GROUND_Y - 62 },
    { startX: 192, count: 4, y: GROUND_Y - 102 },
    { startX: 304, count: 3, y: GROUND_Y - 56 },
  ],
  ladders: [
    { x: 752, topY: GROUND_Y - 69, bottomY: GROUND_Y, halfWidth: 14 },
    { x: 288, topY: GROUND_Y - 109, bottomY: GROUND_Y, halfWidth: 14 },
  ],
  spikes: [640, 672, 704],
  breakables: [
    { x: 910, groundY: GROUND_Y },
    { x: 264, groundY: GROUND_Y - 109 },
  ],
};

export const BELFRY_GROUND_Y = 612;

export const BELFRY_LAYOUT: RoomLayoutSpec = {
  width: 840,
  height: 680,
  groundY: BELFRY_GROUND_Y,
  platforms: [
    // Tier 1 step stones & base bridge
    { startX: 256, count: 4, y: BELFRY_GROUND_Y - 64 },
    { startX: 432, count: 6, y: BELFRY_GROUND_Y - 96 },
    // Tier 2 right balcony
    { startX: 528, count: 5, y: BELFRY_GROUND_Y - 160 },
    // Tier 3 central Ward Sentinel bridge
    { startX: 208, count: 9, y: BELFRY_GROUND_Y - 256 },
    // Tier 4 upper bell-approach parapet
    { startX: 144, count: 7, y: BELFRY_GROUND_Y - 348 },
    // Tier 5 Summit Altar & Sister Null sanctuary
    { startX: 416, count: 9, y: BELFRY_GROUND_Y - 372 },
  ],
  ladders: [
    { x: 296, topY: BELFRY_GROUND_Y - 71, bottomY: BELFRY_GROUND_Y, halfWidth: 14 },
    { x: 576, topY: BELFRY_GROUND_Y - 167, bottomY: BELFRY_GROUND_Y - 103, halfWidth: 14 },
    { x: 240, topY: BELFRY_GROUND_Y - 263, bottomY: BELFRY_GROUND_Y - 167, halfWidth: 14 },
    { x: 320, topY: BELFRY_GROUND_Y - 355, bottomY: BELFRY_GROUND_Y - 263, halfWidth: 14 },
  ],
  spikes: [],
  breakables: [
    { x: 370, groundY: BELFRY_GROUND_Y },
    { x: 560, groundY: BELFRY_GROUND_Y - 103 },
    { x: 230, groundY: BELFRY_GROUND_Y - 355 },
  ],
};
