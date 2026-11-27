import Phaser from 'phaser';
import { PALETTE_HEX } from '../config/constants';
import { dot, makePixelTexture, px } from './SpriteCanvasUtils';

function drawCleaveArc(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  heavy: boolean,
  trailCrimson: boolean
): void {
  const cx = w * 0.14;
  const cy = h * 0.5;
  const rx = w * 0.72;
  const ry = h * 0.45;
  const maxThick = heavy ? 13 : 9;
  for (let deg = -78; deg <= 78; deg += 1.2) {
    const progress = (deg + 78) / 156;
    const rad = (deg * Math.PI) / 180;
    const thick = Math.max(1.5, Math.sin(progress * Math.PI) * maxThick);
    for (let t = 0; t <= thick; t += 1) {
      const x = cx + Math.cos(rad) * (rx - t);
      const y = cy + Math.sin(rad) * (ry - t * 0.55);
      const col =
        t < 2
          ? PALETTE_HEX.ivory
          : t < thick * 0.55
          ? PALETTE_HEX.goldBright
          : t < thick * 0.82
          ? trailCrimson
            ? PALETTE_HEX.crimsonBright
            : PALETTE_HEX.gold
          : PALETTE_HEX.crimsonDark;
      dot(ctx, x, y, col);
    }
  }
  if (heavy) {
    px(ctx, w - 18, h - 10, 6, 2, PALETTE_HEX.goldBright);
    px(ctx, w - 12, h - 7, 4, 2, PALETTE_HEX.crimsonBright);
  }
}

export function generateBossAndPropTextures(scene: Phaser.Scene): void {
  // Slash & Thrust VFX
  makePixelTexture(scene, 'vfx_cleave_down', 56, 56, (ctx) => drawCleaveArc(ctx, 56, 56, false, false));
  makePixelTexture(scene, 'vfx_cleave_up', 56, 56, (ctx) => drawCleaveArc(ctx, 56, 56, false, true));
  makePixelTexture(scene, 'vfx_cleave_heavy', 68, 62, (ctx) => drawCleaveArc(ctx, 68, 62, true, true));
  makePixelTexture(scene, 'vfx_thrust', 58, 20, (ctx) => {
    px(ctx, 2, 8, 28, 4, PALETTE_HEX.crimsonDark);
    px(ctx, 10, 7, 34, 6, PALETTE_HEX.gold);
    px(ctx, 18, 8, 34, 4, PALETTE_HEX.goldBright);
    px(ctx, 28, 9, 28, 2, PALETTE_HEX.ivory);
    px(ctx, 48, 8, 6, 4, PALETTE_HEX.ivory);
  });
  makePixelTexture(scene, 'vfx_slash_h', 50, 30, (ctx) => {
    px(ctx, 4, 6, 26, 3, PALETTE_HEX.gold);
    px(ctx, 14, 9, 28, 4, PALETTE_HEX.goldBright);
    px(ctx, 22, 13, 24, 5, PALETTE_HEX.ivory);
    px(ctx, 12, 19, 24, 3, PALETTE_HEX.gold);
    px(ctx, 2, 22, 14, 2, PALETTE_HEX.crimsonBright);
  });
  makePixelTexture(scene, 'vfx_slash_v', 32, 48, (ctx) => {
    px(ctx, 12, 2, 8, 24, PALETTE_HEX.ivory);
    px(ctx, 9, 7, 14, 25, PALETTE_HEX.goldBright);
    px(ctx, 6, 18, 20, 12, PALETTE_HEX.gold);
  });

  makePixelTexture(scene, 'error_orb', 14, 14, (ctx) => {
    px(ctx, 3, 3, 8, 8, PALETTE_HEX.crimsonBright);
    px(ctx, 5, 5, 4, 4, PALETTE_HEX.goldBright);
    px(ctx, 0, 6, 14, 2, PALETTE_HEX.oracleRed);
    px(ctx, 6, 0, 2, 14, PALETTE_HEX.oracleRed);
  });
  makePixelTexture(scene, 'sword_wave', 18, 28, (ctx) => {
    px(ctx, 6, 2, 6, 24, PALETTE_HEX.gold);
    px(ctx, 9, 4, 6, 20, PALETTE_HEX.goldBright);
    px(ctx, 12, 7, 4, 14, PALETTE_HEX.ivory);
    px(ctx, 2, 8, 4, 12, PALETTE_HEX.crimsonBright);
  });

  // Boss: "The First Alignment" modular parts
  makePixelTexture(scene, 'boss_core', 64, 84, (ctx) => {
    for (let row = 16; row < 74; row++) {
      for (let i = 0; i < 6; i++) {
        const wave = Math.round(Math.sin(row * 0.16 + i * 1.1) * 3);
        const cx = 10 + i * 8 + wave;
        px(ctx, cx, row, 2, 1, i % 2 === 0 ? PALETTE_HEX.crimsonDark : PALETTE_HEX.bronzeDark);
        if (row % 3 === 0) dot(ctx, cx, row, PALETTE_HEX.crimsonBright);
      }
    }
    for (let deg = -150; deg <= 150; deg += 15) {
      const r = (deg * Math.PI) / 180;
      px(ctx, 32 + Math.sin(r) * 14, 15 - Math.cos(r) * 12, 2, 2, deg % 30 === 0 ? PALETTE_HEX.goldBright : PALETTE_HEX.bronze);
    }
    for (let dy = -9; dy <= 9; dy++) {
      const hw = Math.round(Math.sqrt(Math.max(0, 81 - dy * dy)) * 0.88);
      px(ctx, 32 - hw, 15 + dy, hw * 2, 1, PALETTE_HEX.ivoryShadow);
      if (hw > 2) px(ctx, 32 - hw + 1, 15 + dy, Math.max(1, hw * 2 - 4), 1, PALETTE_HEX.ivory);
    }
    px(ctx, 27, 15, 3, 1, PALETTE_HEX.voidDeep);
    px(ctx, 34, 15, 3, 1, PALETTE_HEX.voidDeep);
    px(ctx, 28, 16, 1, 5, PALETTE_HEX.goldBright);
    px(ctx, 35, 16, 1, 5, PALETTE_HEX.goldBright);
    px(ctx, 35, 8, 1, 6, PALETTE_HEX.voidDeep);
    dot(ctx, 34, 12, PALETTE_HEX.voidDeep);

    for (let y = 24; y < 60; y++) {
      const w = y < 32 ? 12 + Math.floor((y - 24) * 0.8) : 18 - Math.floor((y - 32) * 0.2);
      px(ctx, 32 - Math.floor(w / 2), y, w, 1, PALETTE_HEX.ivoryShadow);
      px(ctx, 32 - Math.floor(w / 2) + 1, y, Math.max(2, w - 4), 1, PALETTE_HEX.ivory);
    }
    px(ctx, 18, 25, 28, 4, PALETTE_HEX.bronzeDark);
    px(ctx, 20, 26, 22, 2, PALETTE_HEX.bronze);
    for (let y = 31; y < 52; y++) {
      const curve = Math.round(Math.sin((y - 31) * 0.25) * 2);
      px(ctx, 13 + curve, y, 5, 1, PALETTE_HEX.ivoryShadow);
      px(ctx, 45 - curve, y, 5, 1, PALETTE_HEX.ivoryShadow);
      if (y === 44 || y === 45) {
        px(ctx, 12 + curve, y, 7, 1, PALETTE_HEX.bronze);
        px(ctx, 44 - curve, y, 7, 1, PALETTE_HEX.bronze);
      }
    }
    px(ctx, 24, 57, 16, 8, PALETTE_HEX.crimsonDark);
    px(ctx, 26, 58, 10, 6, PALETTE_HEX.crimson);
    px(ctx, 22, 60, 6, 17, PALETTE_HEX.ivoryShadow);
    px(ctx, 36, 60, 6, 17, PALETTE_HEX.ivoryShadow);
    px(ctx, 23, 61, 3, 14, PALETTE_HEX.ivory);
    px(ctx, 37, 61, 3, 14, PALETTE_HEX.ivory);
    px(ctx, 21, 70, 8, 2, PALETTE_HEX.bronze);
    px(ctx, 35, 70, 8, 2, PALETTE_HEX.bronze);

    for (let dy = -10; dy <= 10; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > 10.2) continue;
        const col =
          d > 8.2
            ? PALETTE_HEX.bronzeDark
            : d > 6.5
            ? PALETTE_HEX.gold
            : d > 4.2
            ? PALETTE_HEX.crimsonDark
            : d > 2.2
            ? PALETTE_HEX.oracleRed
            : PALETTE_HEX.goldBright;
        dot(ctx, 32 + dx, 41 + dy, col);
      }
    }
    dot(ctx, 32, 41, PALETTE_HEX.ivory);
  }, true);

  makePixelTexture(scene, 'boss_gyro_outer', 116, 116, (ctx) => {
    const cx = 58;
    const cy = 58;
    for (let deg = 0; deg < 360; deg += 0.75) {
      const rad = (deg * Math.PI) / 180;
      for (let r = 49; r <= 55; r++) {
        const col =
          r === 49 || r === 55
            ? PALETTE_HEX.bronzeDark
            : deg % 15 < 3
            ? PALETTE_HEX.goldBright
            : deg % 5 < 2
            ? PALETTE_HEX.bronze
            : PALETTE_HEX.verdigrisDark;
        dot(ctx, cx + Math.cos(rad) * r, cy + Math.sin(rad) * r, col);
      }
      if (deg % 30 < 0.8) {
        for (let r = 55; r <= 57; r++) {
          dot(ctx, cx + Math.cos(rad) * r, cy + Math.sin(rad) * r, PALETTE_HEX.gold);
        }
      }
    }
    px(ctx, 54, 1, 8, 9, PALETTE_HEX.bronzeDark);
    px(ctx, 56, 2, 4, 7, PALETTE_HEX.goldBright);
    px(ctx, 54, 106, 8, 9, PALETTE_HEX.bronzeDark);
    px(ctx, 56, 107, 4, 7, PALETTE_HEX.goldBright);
    px(ctx, 1, 54, 9, 8, PALETTE_HEX.bronzeDark);
    px(ctx, 2, 56, 7, 4, PALETTE_HEX.goldBright);
    px(ctx, 106, 54, 9, 8, PALETTE_HEX.bronzeDark);
    px(ctx, 107, 56, 7, 4, PALETTE_HEX.goldBright);
  }, true);

  makePixelTexture(scene, 'boss_gyro_inner', 88, 88, (ctx) => {
    for (let deg = 0; deg < 360; deg += 1) {
      const rad = (deg * Math.PI) / 180;
      for (let r = 38; r <= 42; r++) {
        dot(ctx, 44 + Math.cos(rad) * r, 44 + Math.sin(rad) * r, r === 40 ? PALETTE_HEX.goldBright : PALETTE_HEX.bronzeDark);
      }
    }
  }, true);

  makePixelTexture(scene, 'boss_wing_left', 64, 72, (ctx) => {
    for (let i = 0; i < 8; i++) {
      const y0 = 6 + i * 7;
      const xStart = 4 + i * 5;
      const len = 58 - xStart;
      px(ctx, xStart, y0, len, 5, PALETTE_HEX.bronzeDark);
      px(ctx, xStart + 2, y0 + 1, Math.max(4, len - 3), 2, i % 2 === 0 ? PALETTE_HEX.gold : PALETTE_HEX.bronze);
      if (i < 6 && len > 16) {
        const glassCol = i % 3 === 0 ? PALETTE_HEX.crimson : i % 3 === 1 ? PALETTE_HEX.verdigris : PALETTE_HEX.bronzeDark;
        const glowCol = i % 3 === 0 ? PALETTE_HEX.crimsonBright : i % 3 === 1 ? PALETTE_HEX.cyanCold : PALETTE_HEX.gold;
        px(ctx, xStart + 6, y0 + 2, Math.floor(len * 0.45), 3, glassCol);
        px(ctx, xStart + 7, y0 + 2, Math.floor(len * 0.25), 1, glowCol);
      }
    }
  }, true);

  makePixelTexture(scene, 'boss_wing_right', 64, 72, (ctx) => {
    for (let i = 0; i < 8; i++) {
      const y0 = 6 + i * 7;
      const len = 54 - i * 5;
      px(ctx, 2, y0, len, 5, PALETTE_HEX.bronzeDark);
      px(ctx, 2, y0 + 1, Math.max(4, len - 3), 2, i % 2 === 0 ? PALETTE_HEX.gold : PALETTE_HEX.bronze);
      if (i < 6 && len > 16) {
        const glassCol = i % 3 === 0 ? PALETTE_HEX.crimson : i % 3 === 1 ? PALETTE_HEX.verdigris : PALETTE_HEX.bronzeDark;
        const glowCol = i % 3 === 0 ? PALETTE_HEX.crimsonBright : i % 3 === 1 ? PALETTE_HEX.cyanCold : PALETTE_HEX.gold;
        px(ctx, Math.max(4, len - 18), y0 + 2, Math.floor(len * 0.45), 3, glassCol);
        px(ctx, Math.max(5, len - 15), y0 + 2, Math.floor(len * 0.25), 1, glowCol);
      }
    }
  }, true);

  makePixelTexture(scene, 'boss_mask', 18, 24, (ctx) => {
    px(ctx, 3, 2, 12, 16, PALETTE_HEX.ivoryShadow);
    px(ctx, 4, 3, 10, 13, PALETTE_HEX.ivory);
    px(ctx, 2, 7, 14, 4, PALETTE_HEX.slateDark);
    px(ctx, 6, 11, 2, 6, PALETTE_HEX.goldBright);
    px(ctx, 10, 11, 2, 6, PALETTE_HEX.goldBright);
    px(ctx, 7, 17, 4, 7, PALETTE_HEX.goldBright);
  }, true);

  makePixelTexture(scene, 'molten_drop', 8, 14, (ctx) => {
    px(ctx, 2, 0, 4, 10, PALETTE_HEX.gold);
    px(ctx, 1, 6, 6, 7, PALETTE_HEX.goldBright);
    px(ctx, 3, 8, 2, 4, PALETTE_HEX.ivory);
  });
  makePixelTexture(scene, 'molten_pool', 40, 8, (ctx) => {
    px(ctx, 2, 4, 36, 4, PALETTE_HEX.bronze);
    px(ctx, 6, 2, 28, 4, PALETTE_HEX.gold);
    px(ctx, 10, 1, 20, 2, PALETTE_HEX.goldBright);
  });

  // Cable Martyr fallback + root spike
  const drawMartyr = (ctx: CanvasRenderingContext2D, mode: 'dormant' | 'idle' | 'whip' | 'stagger') => {
    px(ctx, 12, 65, 32, 7, PALETTE_HEX.slateDark);
    px(ctx, 17, 38, 22, 27, PALETTE_HEX.ivoryShadow);
    px(ctx, 16, 20, 24, 20, PALETTE_HEX.ivoryShadow);
    px(ctx, 22, 5, 12, 15, PALETTE_HEX.ivoryShadow);
    px(ctx, 23, 24, 10, 14, PALETTE_HEX.voidBg);
    if (mode !== 'dormant') {
      px(ctx, 27, 26, 2, 36, PALETTE_HEX.gold);
      if (mode === 'whip') px(ctx, 0, 26, 18, 4, PALETTE_HEX.goldBright);
    }
  };
  makePixelTexture(scene, 'martyr_dormant', 56, 72, (ctx) => drawMartyr(ctx, 'dormant'));
  makePixelTexture(scene, 'martyr_idle', 56, 72, (ctx) => drawMartyr(ctx, 'idle'));
  makePixelTexture(scene, 'martyr_whip', 56, 72, (ctx) => drawMartyr(ctx, 'whip'));
  makePixelTexture(scene, 'martyr_stagger', 56, 72, (ctx) => drawMartyr(ctx, 'stagger'));

  makePixelTexture(scene, 'cable_root_spike', 16, 38, (ctx) => {
    px(ctx, 5, 14, 6, 24, PALETTE_HEX.voidDeep);
    px(ctx, 6, 4, 4, 32, PALETTE_HEX.crimsonBright);
    px(ctx, 7, 0, 2, 34, PALETTE_HEX.goldBright);
  });

  // 5 Sacred Relics
  makePixelTexture(scene, 'relic_thorn_core', 22, 26, (ctx) => {
    px(ctx, 9, 1, 4, 4, PALETTE_HEX.goldBright);
    px(ctx, 5, 5, 12, 14, PALETTE_HEX.bronzeDark);
    px(ctx, 8, 8, 6, 8, PALETTE_HEX.goldBright);
    px(ctx, 8, 20, 6, 4, PALETTE_HEX.crimsonBright);
  });
  makePixelTexture(scene, 'relic_double_jump', 22, 26, (ctx) => {
    px(ctx, 2, 7, 6, 8, PALETTE_HEX.cyanCold);
    px(ctx, 14, 7, 6, 8, PALETTE_HEX.cyanCold);
    px(ctx, 8, 5, 6, 14, PALETTE_HEX.bronze);
    px(ctx, 9, 7, 4, 10, PALETTE_HEX.goldBright);
  });
  makePixelTexture(scene, 'relic_chalice', 22, 26, (ctx) => {
    px(ctx, 5, 4, 12, 8, PALETTE_HEX.gold);
    px(ctx, 6, 5, 10, 5, PALETTE_HEX.goldBright);
    px(ctx, 9, 12, 4, 7, PALETTE_HEX.bronze);
    px(ctx, 6, 19, 10, 4, PALETTE_HEX.gold);
  });
  makePixelTexture(scene, 'relic_rosary', 22, 26, (ctx) => {
    px(ctx, 7, 4, 8, 2, PALETTE_HEX.gold);
    px(ctx, 4, 6, 3, 6, PALETTE_HEX.crimsonBright);
    px(ctx, 15, 6, 3, 6, PALETTE_HEX.crimsonBright);
    px(ctx, 10, 18, 2, 6, PALETTE_HEX.goldBright);
  });
  makePixelTexture(scene, 'relic_bell_seal', 22, 26, (ctx) => {
    px(ctx, 8, 3, 6, 4, PALETTE_HEX.gold);
    px(ctx, 6, 7, 10, 10, PALETTE_HEX.bronze);
    px(ctx, 7, 8, 8, 8, PALETTE_HEX.goldBright);
    px(ctx, 4, 17, 14, 4, PALETTE_HEX.gold);
    px(ctx, 10, 21, 2, 3, PALETTE_HEX.oracleRed);
  }, true);

  // Guilt Fragment statue
  makePixelTexture(scene, 'guilt_fragment', 24, 40, (ctx) => {
    for (let r = 0; r < 10; r++) {
      const hw = 4 + Math.floor(Math.sin((r / 10) * Math.PI) * 5);
      px(ctx, 12 - hw, 7 + r, hw * 2, 1, r < 5 ? PALETTE_HEX.gold : PALETTE_HEX.cyanCold);
    }
    px(ctx, 9, 6, 6, 8, PALETTE_HEX.ivoryShadow);
    px(ctx, 10, 7, 4, 6, PALETTE_HEX.ivory);
    px(ctx, 7, 14, 10, 14, PALETTE_HEX.slateMid);
    px(ctx, 6, 17, 12, 2, PALETTE_HEX.crimsonBright);
    px(ctx, 7, 22, 10, 2, PALETTE_HEX.goldBright);
    px(ctx, 5, 28, 14, 4, PALETTE_HEX.bronzeDark);
    px(ctx, 7, 32, 10, 5, PALETTE_HEX.cyanGlow);
  }, true);

  // 4th Enemy: "Ward Sentinel" (shield guard)
  const drawSentinel = (ctx: CanvasRenderingContext2D, pose: 'idle' | 'windup' | 'bash') => {
    const shieldShift = pose === 'bash' ? -6 : pose === 'windup' ? 3 : 0;
    px(ctx, 20, 46, 7, 16, PALETTE_HEX.slateDark);
    px(ctx, 31, 46, 7, 16, PALETTE_HEX.slateMid);
    px(ctx, 18, 58, 9, 5, PALETTE_HEX.bronzeDark);
    px(ctx, 31, 58, 10, 5, PALETTE_HEX.bronze);
    px(ctx, 19, 24, 21, 24, PALETTE_HEX.slateDark);
    px(ctx, 22, 26, 15, 19, PALETTE_HEX.slateMid);
    px(ctx, 35, 25, 9, 23, PALETTE_HEX.crimsonDark);
    px(ctx, 37, 28, 6, 17, PALETTE_HEX.crimson);
    px(ctx, 21, 8, 14, 17, PALETTE_HEX.bronzeDark);
    px(ctx, 22, 10, 10, 13, PALETTE_HEX.bronze);
    px(ctx, 22, 4, 2, 6, PALETTE_HEX.gold);
    px(ctx, 31, 5, 2, 5, PALETTE_HEX.gold);
    px(ctx, 21, 16, 6, 2, PALETTE_HEX.oracleRed);
    const sx = 8 + shieldShift;
    px(ctx, sx, 16, 14, 42, PALETTE_HEX.bronzeDark);
    px(ctx, sx + 2, 18, 10, 38, PALETTE_HEX.bronze);
    px(ctx, sx + 3, 20, 3, 34, PALETTE_HEX.gold);
    px(ctx, sx + 7, 24, 3, 24, PALETTE_HEX.verdigrisDark);
    px(ctx, sx + 6, 33, 5, 6, PALETTE_HEX.goldBright);
  };
  makePixelTexture(scene, 'sentinel_idle', 54, 64, (ctx) => drawSentinel(ctx, 'idle'), true);
  makePixelTexture(scene, 'sentinel_windup', 54, 64, (ctx) => drawSentinel(ctx, 'windup'), true);
  makePixelTexture(scene, 'sentinel_bash', 54, 64, (ctx) => drawSentinel(ctx, 'bash'), true);

  // Interactive props & NPC
  makePixelTexture(scene, 'breakable_urn', 20, 26, (ctx) => {
    px(ctx, 6, 3, 8, 3, PALETTE_HEX.gold);
    px(ctx, 4, 6, 12, 13, PALETTE_HEX.bronzeDark);
    px(ctx, 5, 7, 9, 10, PALETTE_HEX.bronze);
    px(ctx, 6, 10, 8, 2, PALETTE_HEX.goldBright);
    px(ctx, 8, 14, 4, 3, PALETTE_HEX.cyanGlow);
    px(ctx, 5, 19, 10, 5, PALETTE_HEX.slateDark);
  }, true);
  makePixelTexture(scene, 'breakable_urn_broken', 20, 12, (ctx) => {
    px(ctx, 2, 7, 6, 4, PALETTE_HEX.bronzeDark);
    px(ctx, 11, 8, 7, 3, PALETTE_HEX.bronze);
    px(ctx, 7, 9, 5, 2, PALETTE_HEX.slateMid);
  }, true);

  makePixelTexture(scene, 'npc_nun', 40, 62, (ctx) => {
    px(ctx, 14, 3, 12, 3, PALETTE_HEX.goldBright);
    px(ctx, 15, 7, 10, 11, PALETTE_HEX.ivoryShadow);
    px(ctx, 16, 8, 7, 8, PALETTE_HEX.ivory);
    px(ctx, 14, 11, 12, 3, PALETTE_HEX.slateDark);
    px(ctx, 11, 18, 18, 41, PALETTE_HEX.ivoryShadow);
    px(ctx, 13, 20, 12, 37, PALETTE_HEX.ivory);
    px(ctx, 10, 18, 20, 9, PALETTE_HEX.crimsonDark);
    px(ctx, 12, 19, 15, 6, PALETTE_HEX.crimson);
    px(ctx, 5, 28, 3, 14, PALETTE_HEX.bronze);
    px(ctx, 4, 42, 5, 6, PALETTE_HEX.goldBright);
  }, true);

  makePixelTexture(scene, 'lever_off', 24, 34, (ctx) => {
    px(ctx, 5, 24, 14, 9, PALETTE_HEX.slateDark);
    px(ctx, 7, 25, 10, 6, PALETTE_HEX.bronzeDark);
    for (let i = 0; i < 16; i++) px(ctx, 11 - Math.floor(i * 0.45), 24 - i, 2, 2, PALETTE_HEX.bronze);
    px(ctx, 3, 6, 5, 5, PALETTE_HEX.oracleRed);
  }, true);
  makePixelTexture(scene, 'lever_on', 24, 34, (ctx) => {
    px(ctx, 5, 24, 14, 9, PALETTE_HEX.slateDark);
    px(ctx, 7, 25, 10, 6, PALETTE_HEX.bronze);
    for (let i = 0; i < 16; i++) px(ctx, 11 + Math.floor(i * 0.45), 24 - i, 2, 2, PALETTE_HEX.gold);
    px(ctx, 16, 6, 5, 5, PALETTE_HEX.goldBright);
  }, true);
}
