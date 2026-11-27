import { PLAYER_TUNING } from '../config/constants';

export type WeaponId = 'greatsword_overfit';

export type AttackKind =
  | 'slash1'
  | 'slash2'
  | 'slash3'
  | 'up'
  | 'down'
  | 'riposte'
  | 'slide_slash';

export interface AttackSpec {
  windupMs: number;
  activeMs: number;
  totalMs: number;
  baseDamage: number;
  knockbackX: number;
  heavy: boolean;
  hitboxW: number;
  hitboxH: number;
  hitboxOffsetY: number;
  vfxTexture: string;
  vfxOffsetX: number;
  vfxOffsetY: number;
  vfxFlipY?: boolean;
  prepSpriteKey?: string;
  activeSpriteKey: string;
  audioStep: 1 | 2 | 3;
}

export interface WeaponProfile {
  id: WeaponId;
  name: string;
  subtitle: string;
  style: 'heavy_cleave';
  attacks: Record<AttackKind, AttackSpec>;
}

/**
 * Primary starter weapon: "过拟合巨剑 · Blade of Overfit".
 * Tuned for heavy overhead/rising wide-arc cleaves (劈砍式) on ground combos,
 * reserving horizontal piercing thrusts strictly for late-slide lunge follow-ups.
 */
export const GREATSWORD_OVERFIT: WeaponProfile = {
  id: 'greatsword_overfit',
  name: '过拟合之刃',
  subtitle: 'BLADE OF OVERFIT · HEAVY CLEAVE',
  style: 'heavy_cleave',
  attacks: {
    slash1: {
      windupMs: 65,
      activeMs: 125,
      totalMs: 265,
      baseDamage: 20,
      knockbackX: 82,
      heavy: false,
      hitboxW: 44,
      hitboxH: 44,
      hitboxOffsetY: -18,
      vfxTexture: 'vfx_cleave_down',
      vfxOffsetX: 25,
      vfxOffsetY: -2,
      prepSpriteKey: 'player_atk1_prep',
      activeSpriteKey: 'player_atk1',
      audioStep: 1,
    },
    slash2: {
      windupMs: 65,
      activeMs: 130,
      totalMs: 270,
      baseDamage: 22,
      knockbackX: 90,
      heavy: false,
      hitboxW: 44,
      hitboxH: 46,
      hitboxOffsetY: -22,
      vfxTexture: 'vfx_cleave_up',
      vfxOffsetX: 25,
      vfxOffsetY: -6,
      prepSpriteKey: 'player_atk2_prep',
      activeSpriteKey: 'player_atk2',
      audioStep: 2,
    },
    slash3: {
      windupMs: 95,
      activeMs: 155,
      totalMs: 360,
      baseDamage: 34,
      knockbackX: 145,
      heavy: true,
      hitboxW: 52,
      hitboxH: 52,
      hitboxOffsetY: -22,
      vfxTexture: 'vfx_cleave_heavy',
      vfxOffsetX: 28,
      vfxOffsetY: -4,
      prepSpriteKey: 'player_atk3_prep',
      activeSpriteKey: 'player_atk3',
      audioStep: 3,
    },
    up: {
      windupMs: 48,
      activeMs: 125,
      totalMs: 245,
      baseDamage: 19,
      knockbackX: 55,
      heavy: false,
      hitboxW: 36,
      hitboxH: 38,
      hitboxOffsetY: -48,
      vfxTexture: 'vfx_slash_v',
      vfxOffsetX: 2,
      vfxOffsetY: -28,
      activeSpriteKey: 'player_up',
      audioStep: 2,
    },
    down: {
      windupMs: 42,
      activeMs: 145,
      totalMs: 255,
      baseDamage: 19,
      knockbackX: 60,
      heavy: false,
      hitboxW: 34,
      hitboxH: 36,
      hitboxOffsetY: 6,
      vfxTexture: 'vfx_slash_v',
      vfxOffsetX: 2,
      vfxOffsetY: 22,
      vfxFlipY: true,
      activeSpriteKey: 'player_down',
      audioStep: 2,
    },
    riposte: {
      windupMs: 60,
      activeMs: 175,
      totalMs: 350,
      baseDamage: 54,
      knockbackX: 195,
      heavy: true,
      hitboxW: 54,
      hitboxH: 52,
      hitboxOffsetY: -22,
      vfxTexture: 'vfx_cleave_heavy',
      vfxOffsetX: 28,
      vfxOffsetY: -4,
      prepSpriteKey: 'player_atk3_prep',
      activeSpriteKey: 'player_atk3',
      audioStep: 3,
    },
    slide_slash: {
      windupMs: 35,
      activeMs: 145,
      totalMs: 265,
      baseDamage: 24,
      knockbackX: 108,
      heavy: false,
      hitboxW: 50,
      hitboxH: 28,
      hitboxOffsetY: -6,
      vfxTexture: 'vfx_thrust',
      vfxOffsetX: 32,
      vfxOffsetY: 4,
      activeSpriteKey: 'player_slide_slash',
      audioStep: 2,
    },
  },
};

export function getComboStepDurationScale(): number {
  return PLAYER_TUNING.comboResetMs;
}
