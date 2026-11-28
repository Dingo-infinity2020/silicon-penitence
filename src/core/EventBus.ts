import Phaser from 'phaser';

export const GameEvents = new Phaser.Events.EventEmitter();

export const EVENT_NAMES = {
  HUD_SYNC: 'hud:sync',
  BANNER_SHOW: 'banner:show',
  DEBUG_TOGGLE: 'debug:toggle',
  SHRINE_RESTED: 'shrine:rested',
  PLAYER_DIED: 'player:died',
  BOSS_HUD: 'boss:hud',
  FX_PULSE: 'fx:pulse',
  VICTORY_SHOW: 'victory:show',
  WORLD_MAP_TOGGLE: 'worldmap:toggle',
  TELEPORT_BIOME: 'debug:teleport_biome',
} as const;

export type FxPulseKind =
  | 'parry'
  | 'riposte'
  | 'execution'
  | 'hurt'
  | 'boss_phase'
  | 'reclaim';

export interface BannerPayload {
  title: string;
  subtitle?: string;
  color?: string;
  durationMs?: number;
}

export interface BossHudPayload {
  visible: boolean;
  name: string;
  subtitle?: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  staggered: boolean;
}
