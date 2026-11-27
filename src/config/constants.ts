export const GAME_WIDTH = 640;
export const GAME_HEIGHT = 360;

export const LEVEL_WIDTH = 1760;
export const LEVEL_HEIGHT = 360;
export const GROUND_Y = 286;

/**
 * Locked palette extracted from docs/VISUAL_BIBLE.md (Cyber-Baroque Theology).
 */
export const PALETTE = {
  voidBg: 0x0d0b0e,
  voidDeep: 0x161218,
  slateDark: 0x242228,
  slateMid: 0x3b3942,
  slateLight: 0x5c5a66,
  crimsonDark: 0x4b1214,
  crimson: 0x7c1c1e,
  crimsonBright: 0xb8292d,
  bronzeDark: 0x59411b,
  bronze: 0x8b672b,
  gold: 0xc49a45,
  goldBright: 0xf0c966,
  verdigrisDark: 0x264841,
  verdigris: 0x3b6e64,
  verdigrisBright: 0x62a696,
  cyanCold: 0x3b7a8c,
  cyanGlow: 0x6dc4d6,
  oracleRed: 0xe62e35,
  ivory: 0xd6cfc2,
  ivoryShadow: 0x8d8578,
} as const;

export const PALETTE_HEX = {
  voidBg: '#0d0b0e',
  voidDeep: '#161218',
  slateDark: '#242228',
  slateMid: '#3b3942',
  slateLight: '#5c5a66',
  crimsonDark: '#4b1214',
  crimson: '#7c1c1e',
  crimsonBright: '#b8292d',
  bronzeDark: '#59411b',
  bronze: '#8b672b',
  gold: '#c49a45',
  goldBright: '#f0c966',
  verdigrisDark: '#264841',
  verdigris: '#3b6e64',
  verdigrisBright: '#62a696',
  cyanCold: '#3b7a8c',
  cyanGlow: '#6dc4d6',
  oracleRed: '#e62e35',
  ivory: '#d6cfc2',
  ivoryShadow: '#8d8578',
} as const;

export const PLAYER_TUNING = {
  bodyWidth: 16,
  bodyHeight: 38,
  moveSpeed: 132,
  gravity: 860,
  jumpVelocity: -292,
  jumpCutMultiplier: 0.45,
  maxFallSpeed: 390,
  coyoteTimeMs: 100,
  jumpBufferMs: 120,
  attackBufferMs: 150,
  slideSpeed: 286,
  slideDurationMs: 280,
  slideInvulnMs: 245,
  slideCooldownMs: 360,
  parryDurationMs: 260,
  parryCooldownMs: 340,
  riposteWindowMs: 1100,
  comboResetMs: 460,
  pogoBounceVelocity: -235,
  healDurationMs: 400,
  healAmount: 40,
  prayerCost: 40,
  prayerDurationMs: 360,
  hurtDurationMs: 240,
  hurtInvulnMs: 750,
  hitstopLightMs: 40,
  hitstopHeavyMs: 78,
  hitstopParryMs: 120,
  hitstopRiposteMs: 155,
} as const;
