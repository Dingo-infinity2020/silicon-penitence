import Phaser from 'phaser';
import { PALETTE_HEX } from '../config/constants';
import { dot, makePixelTexture, px } from './SpriteCanvasUtils';

interface PlayerDrawOpts {
  bobY?: number;
  leanX?: number;
  cloakTrail?: number;
  stepPose?: number;
  swordMode?:
    | 'idle'
    | 'slash1'
    | 'slash2'
    | 'slash3'
    | 'up'
    | 'down'
    | 'parry'
    | 'heal'
    | 'slide'
    | 'slide_slash'
    | 'pray';
  visorColor?: string;
}

function drawPlayerFallback(ctx: CanvasRenderingContext2D, opts: PlayerDrawOpts): void {
  const b = Math.round(opts.bobY ?? 0);
  const lx = Math.round(opts.leanX ?? 0);
  const visor = opts.visorColor ?? PALETTE_HEX.goldBright;
  const mode = opts.swordMode ?? 'idle';

  if (mode === 'slide') {
    for (let row = 0; row < 12; row++) {
      const y = 41 + row;
      const startX = 4 + Math.floor(Math.sin(row * 0.45) * 2);
      const w = 23 - Math.floor(row * 0.5);
      px(
        ctx,
        startX,
        y,
        w,
        1,
        row < 4 ? PALETTE_HEX.crimsonBright : row < 8 ? PALETTE_HEX.crimson : PALETTE_HEX.crimsonDark
      );
    }
    px(ctx, 24, 39, 13, 11, PALETTE_HEX.slateDark);
    px(ctx, 28, 42, 7, 5, PALETTE_HEX.ivoryShadow);
    for (let i = 0; i < 11; i++) {
      const rx = 31 + Math.floor(i * 0.9);
      const ry = 37 - i;
      const rw = Math.max(2, 10 - Math.floor(i * 0.75));
      px(ctx, rx, ry, rw, 1, i % 4 === 2 ? PALETTE_HEX.verdigris : PALETTE_HEX.bronze);
      dot(ctx, rx, ry, PALETTE_HEX.gold);
    }
    px(ctx, 35, 36, 5, 2, visor);
    px(ctx, 2, 48, 22, 3, PALETTE_HEX.slateMid);
    px(ctx, 7, 50, 14, 1, PALETTE_HEX.goldBright);
    px(ctx, 34, 51, 13, 4, PALETTE_HEX.slateDark);
    px(ctx, 42, 54, 7, 4, PALETTE_HEX.slateLight);
    return;
  }

  const stride = Math.round(opts.stepPose ?? 0);
  px(ctx, 22 - stride, 44 + b * 0.25, 5, 6, PALETTE_HEX.slateDark);
  px(ctx, 21 - stride, 50 + b * 0.2, 4, 6, PALETTE_HEX.ivoryShadow);
  px(ctx, 20 - stride, 56, 6, 3, PALETTE_HEX.slateMid);
  px(ctx, 29 + stride, 44 + b * 0.25, 5, 6, PALETTE_HEX.slateDark);
  px(ctx, 30 + stride, 48 + b * 0.25, 4, 2, PALETTE_HEX.bronze);
  px(ctx, 30 + stride, 50 + b * 0.2, 4, 6, PALETTE_HEX.ivory);
  px(ctx, 30 + stride, 56, 7, 3, PALETTE_HEX.slateMid);

  const trail = Math.round(opts.cloakTrail ?? 0);
  for (let row = 0; row < 25; row++) {
    const ry = 24 + b + row;
    const curveBack = Math.floor(row * 0.38 + (trail * row) / 18);
    const x0 = 19 + Math.floor(lx * 0.5) - curveBack;
    const w = 8 + Math.floor(row * 0.25 + trail * 0.65);
    if (row > 20 && (row + x0) % 3 === 0) continue;
    const col = row < 6 ? PALETTE_HEX.crimsonBright : row < 16 ? PALETTE_HEX.crimson : PALETTE_HEX.crimsonDark;
    px(ctx, x0, ry, w, 1, col);
  }

  px(ctx, 22 + lx, 26 + b, 11, 15, PALETTE_HEX.slateDark);
  px(ctx, 26 + lx, 28 + b, 2, 11, PALETTE_HEX.bronze);
  px(ctx, 18 + lx, 23 + b, 18, 5, PALETTE_HEX.crimsonDark);
  px(ctx, 19 + lx, 23 + b, 15, 4, PALETTE_HEX.crimson);

  for (let row = 0; row < 21; row++) {
    const ry = 2 + b + row;
    const halfW = Math.floor((row + 1) * 0.28);
    const rx = 28 + lx - halfW;
    const rw = Math.max(1, halfW * 2 + 1);
    px(ctx, rx, ry, rw, 1, row < 12 ? PALETTE_HEX.bronze : PALETTE_HEX.bronzeDark);
    dot(ctx, rx, ry, row < 15 ? PALETTE_HEX.gold : PALETTE_HEX.bronze);
  }
  px(ctx, 26 + lx, 19 + b, 6, 1, visor);
  px(ctx, 28 + lx, 19 + b, 2, 4, visor);

  if (mode === 'idle') {
    px(ctx, 28 + lx, 29 + b, 6, 4, PALETTE_HEX.ivoryShadow);
    px(ctx, 33 + lx, 28 + b, 2, 9, PALETTE_HEX.verdigrisDark);
    for (let s = 0; s < 19; s++) {
      px(ctx, 36 + lx + s, Math.round(33 + b + s * 0.72), 1, s < 16 ? 3 : 2, PALETTE_HEX.slateDark);
    }
  } else if (mode === 'parry') {
    px(ctx, 36 + lx, 7 + b, 4, 30, PALETTE_HEX.goldBright);
  } else if (mode === 'up') {
    px(ctx, 28 + lx, 1 + b, 4, 17, PALETTE_HEX.goldBright);
  } else if (mode === 'down') {
    px(ctx, 27 + lx, 41 + b, 3, 17, PALETTE_HEX.goldBright);
  } else {
    px(ctx, 39 + lx, 27 + b, 16, 4, PALETTE_HEX.goldBright);
  }
}

function drawFlagellant(
  ctx: CanvasRenderingContext2D,
  pose: 'idle' | 'walk' | 'windup' | 'slam' | 'stagger',
  stepOffset = 0
): void {
  const hunch = pose === 'stagger' ? 5 : pose === 'slam' ? 3 : 0;
  const hsX = pose === 'slam' ? 16 : pose === 'windup' ? 33 : 26;
  const hsY = pose === 'slam' ? 14 : 5 + hunch;
  px(ctx, hsX, hsY, 18, 34, PALETTE_HEX.bronzeDark);
  px(ctx, hsX + 2, hsY + 1, 14, 32, PALETTE_HEX.bronze);
  px(ctx, hsX + 2, hsY + 1, 3, 32, PALETTE_HEX.gold);
  for (let fy = hsY + 3; fy < hsY + 32; fy += 3) {
    px(ctx, hsX - 2, fy, 20, 1, PALETTE_HEX.verdigris);
    px(ctx, hsX + 3, fy + 1, 11, 1, PALETTE_HEX.voidDeep);
  }
  px(ctx, 19 - stepOffset, 46, 6, 17, PALETTE_HEX.crimsonDark);
  px(ctx, 30 + stepOffset, 46, 6, 17, PALETTE_HEX.crimson);
  px(ctx, 15, 36 + hunch, 24, 15, PALETTE_HEX.crimsonDark);
  px(ctx, 17, 37 + hunch, 19, 11, PALETTE_HEX.crimson);
  px(ctx, 16, 22 + hunch, 16, 15, PALETTE_HEX.ivoryShadow);
  px(ctx, 14, 13 + hunch, 10, 10, PALETTE_HEX.ivory);
  px(ctx, 13, 15 + hunch, 11, 3, PALETTE_HEX.slateDark);
}

function drawCantor(ctx: CanvasRenderingContext2D, casting: boolean, bob: number): void {
  px(ctx, 15, 23 + bob, 18, 24, PALETTE_HEX.voidDeep);
  px(ctx, 17, 24 + bob, 14, 21, PALETTE_HEX.slateDark);
  px(ctx, 17, 23 + bob, 3, 20, PALETTE_HEX.ivoryShadow);
  px(ctx, 28, 23 + bob, 3, 20, PALETTE_HEX.ivoryShadow);
  px(ctx, 13, 6 + bob, 22, 17, PALETTE_HEX.bronzeDark);
  px(ctx, 14, 7 + bob, 19, 15, PALETTE_HEX.bronze);
  px(ctx, 17, 10 + bob, 13, 10, PALETTE_HEX.voidBg);
  px(ctx, 20, 13 + bob, 6, 3, PALETTE_HEX.oracleRed);
  const sx = casting ? 7 : 8;
  px(ctx, sx, 3 + bob, 2, 46, PALETTE_HEX.gold);
  if (casting) px(ctx, sx - 3, 1 + bob, 8, 8, PALETTE_HEX.goldBright);
}

export function generateHeroFallbackTextures(scene: Phaser.Scene): void {
  const playerSpecs: [string, PlayerDrawOpts][] = [
    ['player_idle_0', { bobY: 0, swordMode: 'idle' }],
    ['player_idle_1', { bobY: 1, swordMode: 'idle' }],
    ['player_run_0', { bobY: 0, leanX: 1, cloakTrail: 5, stepPose: 4, swordMode: 'idle' }],
    ['player_run_1', { bobY: 1, leanX: 2, cloakTrail: 6, stepPose: 0, swordMode: 'idle' }],
    ['player_run_2', { bobY: 0, leanX: 1, cloakTrail: 5, stepPose: -4, swordMode: 'idle' }],
    ['player_jump', { bobY: -1, cloakTrail: 4, stepPose: 3, swordMode: 'idle' }],
    ['player_fall', { bobY: 1, cloakTrail: 6, stepPose: -3, swordMode: 'idle' }],
    ['player_slide', { swordMode: 'slide' }],
    ['player_slide_slash', { bobY: 3, leanX: 4, cloakTrail: 8, stepPose: 5, swordMode: 'slide_slash' }],
    ['player_parry', { swordMode: 'parry', visorColor: PALETTE_HEX.cyanGlow }],
    ['player_atk1_prep', { leanX: -1, cloakTrail: 2, swordMode: 'up' }],
    ['player_atk1', { leanX: 2, cloakTrail: 4, swordMode: 'slash1' }],
    ['player_atk2_prep', { leanX: 1, cloakTrail: 3, swordMode: 'idle' }],
    ['player_atk2', { leanX: 2, cloakTrail: 5, swordMode: 'slash2' }],
    ['player_atk3_prep', { leanX: -1, cloakTrail: 2, swordMode: 'up' }],
    ['player_atk3', { leanX: 3, cloakTrail: 6, swordMode: 'slash3' }],
    ['player_up', { swordMode: 'up' }],
    ['player_down', { swordMode: 'down' }],
    ['player_heal', { bobY: 2, swordMode: 'heal', visorColor: PALETTE_HEX.cyanGlow }],
    ['player_pray', { bobY: -1, swordMode: 'pray', visorColor: PALETTE_HEX.goldBright }],
  ];
  for (const [key, opts] of playerSpecs) {
    makePixelTexture(scene, key, 56, 60, (ctx) => drawPlayerFallback(ctx, opts), true);
  }

  makePixelTexture(scene, 'flagellant_idle', 64, 64, (ctx) => drawFlagellant(ctx, 'idle', 0));
  makePixelTexture(scene, 'flagellant_walk', 64, 64, (ctx) => drawFlagellant(ctx, 'walk', 3));
  makePixelTexture(scene, 'flagellant_windup', 64, 64, (ctx) => drawFlagellant(ctx, 'windup', 1));
  makePixelTexture(scene, 'flagellant_slam', 64, 64, (ctx) => drawFlagellant(ctx, 'slam', 2));
  makePixelTexture(scene, 'flagellant_stagger', 64, 64, (ctx) => drawFlagellant(ctx, 'stagger', 0));

  makePixelTexture(scene, 'cantor_0', 48, 56, (ctx) => drawCantor(ctx, false, 0));
  makePixelTexture(scene, 'cantor_1', 48, 56, (ctx) => drawCantor(ctx, false, 2));
  makePixelTexture(scene, 'cantor_cast', 48, 56, (ctx) => drawCantor(ctx, true, 0));
}
