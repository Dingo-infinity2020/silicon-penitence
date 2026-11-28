import Phaser from 'phaser';
import { PALETTE_HEX } from '../config/constants';
import { dot, hash2d, makePixelTexture, px } from './SpriteCanvasUtils';

function drawShrine(ctx: CanvasRenderingContext2D, lit: boolean): void {
  px(ctx, 2, 72, 60, 8, PALETTE_HEX.slateDark);
  px(ctx, 2, 72, 60, 2, PALETTE_HEX.slateLight);
  px(ctx, 6, 66, 52, 6, PALETTE_HEX.slateMid);
  px(ctx, 16, 18, 32, 48, PALETTE_HEX.voidDeep);
  px(ctx, 18, 20, 28, 44, PALETTE_HEX.slateDark);
  px(ctx, 22, 11, 20, 7, PALETTE_HEX.bronzeDark);
  px(ctx, 26, 6, 12, 6, PALETTE_HEX.bronze);
  px(ctx, 30, 1, 4, 6, PALETTE_HEX.goldBright);
  px(ctx, 16, 18, 3, 48, PALETTE_HEX.bronze);
  px(ctx, 45, 18, 3, 48, PALETTE_HEX.bronze);
  px(ctx, 18, 18, 28, 2, PALETTE_HEX.goldBright);
  px(ctx, 22, 26, 20, 13, PALETTE_HEX.voidBg);
  if (lit) {
    px(ctx, 23, 32, 18, 1, PALETTE_HEX.goldBright);
    px(ctx, 26, 28, 2, 8, PALETTE_HEX.goldBright);
    px(ctx, 30, 30, 3, 5, PALETTE_HEX.cyanGlow);
    px(ctx, 35, 29, 2, 7, PALETTE_HEX.goldBright);
  } else {
    px(ctx, 23, 32, 18, 1, PALETTE_HEX.bronze);
  }
  for (let row = 43; row <= 59; row += 4) {
    px(ctx, 22, row, 20, 2, PALETTE_HEX.voidBg);
    px(ctx, 24, row, 2, 1, lit ? PALETTE_HEX.cyanGlow : PALETTE_HEX.bronzeDark);
    px(ctx, 38, row, 2, 1, lit ? PALETTE_HEX.goldBright : PALETTE_HEX.crimson);
  }
  px(ctx, 10, 54, 4, 12, PALETTE_HEX.ivoryShadow);
  px(ctx, 50, 54, 4, 12, PALETTE_HEX.ivoryShadow);
  px(ctx, 11, 50, 2, 4, lit ? PALETTE_HEX.goldBright : PALETTE_HEX.bronze);
  px(ctx, 51, 50, 2, 4, lit ? PALETTE_HEX.goldBright : PALETTE_HEX.bronze);
}

function drawCathedralBay(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, 180, 296, 'rgba(13, 11, 15, 0.42)');
  for (let y = 0; y < 296; y += 16) {
    const rowShift = (y / 16) % 2 === 0 ? 0 : 18;
    for (let x = -rowShift; x < 180; x += 36) {
      if (hash2d(x + 11, y + 7) > 0.6) {
        px(ctx, Math.max(0, x + 1), y + 1, 34, 14, 'rgba(22, 19, 27, 0.45)');
      }
    }
  }
  for (let i = 0; i < 64; i++) {
    const archH = Math.floor(Math.pow(i / 64, 1.45) * 86);
    px(ctx, 24 + i, 12 + archH, 3, 18, '#1a1720');
    px(ctx, 153 - i, 12 + archH, 3, 18, '#1a1720');
  }
  px(ctx, 68, 44, 44, 108, 'rgba(9, 9, 13, 0.85)');
  px(ctx, 74, 34, 32, 12, 'rgba(9, 9, 13, 0.85)');
  for (let wy = 48; wy < 146; wy += 14) {
    px(ctx, 72, wy, 16, 10, wy % 28 === 0 ? '#183642' : '#2a2216');
    px(ctx, 92, wy, 16, 10, wy % 28 === 0 ? '#2a2216' : '#183642');
  }
  for (const pxStart of [0, 154]) {
    px(ctx, pxStart, 0, 26, 296, '#1a1720');
    px(ctx, pxStart + 3, 0, 4, 296, '#272330');
    px(ctx, pxStart - 2, 272, 30, 24, '#24212b');
    px(ctx, pxStart - 2, 18, 30, 10, '#292530');
  }
  for (let cx = 28; cx < 152; cx += 2) {
    const sag = Math.round(Math.sin(((cx - 28) / 124) * Math.PI) * 26);
    dot(ctx, cx, 4 + sag, PALETTE_HEX.crimsonDark);
  }
}

export function generateEnvironmentTextures(scene: Phaser.Scene): void {
  makePixelTexture(scene, 'shrine_idle', 64, 80, (ctx) => drawShrine(ctx, false), true);
  makePixelTexture(scene, 'shrine_lit', 64, 80, (ctx) => drawShrine(ctx, true), true);

  for (let f = 0; f < 4; f++) {
    makePixelTexture(scene, `brazier_${f}`, 28, 38, (ctx) => {
      px(ctx, 6, 19, 16, 6, PALETTE_HEX.bronzeDark);
      px(ctx, 11, 25, 6, 13, PALETTE_HEX.slateDark);
      px(ctx, 8, 35, 12, 3, PALETTE_HEX.slateMid);
      const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
      const tipH = f % 2 === 0 ? 11 : 13;
      px(ctx, 8, 14, 12, 5, PALETTE_HEX.crimsonDark);
      px(ctx, 9 + sway, 10, 10, 8, PALETTE_HEX.crimsonBright);
      px(ctx, 11 + sway, 17 - tipH, 6, tipH, PALETTE_HEX.goldBright);
      px(ctx, 13 + sway, 18 - tipH, 2, tipH - 3, PALETTE_HEX.ivory);
    });
  }

  makePixelTexture(scene, 'cathedral_bay', 180, 296, drawCathedralBay);
  makePixelTexture(scene, 'server_monolith', 72, 260, (ctx) => {
    px(ctx, 10, 20, 52, 240, '#100f15');
    px(ctx, 18, 4, 36, 20, '#13121a');
    for (let y = 34; y < 245; y += 10) {
      px(ctx, 16, y, 40, 6, '#151720');
      if (hash2d(y, 3) > 0.35) px(ctx, 20, y + 2, 5, 1, '#2f6575');
      if (hash2d(y, 9) > 0.55) px(ctx, 44, y + 2, 4, 1, '#6d4e21');
    }
  });
  makePixelTexture(scene, 'saint_alcove', 52, 104, (ctx) => {
    px(ctx, 4, 12, 44, 92, '#1c1922');
    px(ctx, 8, 14, 36, 86, '#08070b');
    px(ctx, 21, 24, 10, 12, '#47444e');
    px(ctx, 20, 28, 12, 3, PALETTE_HEX.voidDeep);
    px(ctx, 23, 31, 1, 8, PALETTE_HEX.gold);
    px(ctx, 16, 36, 20, 60, '#3c3942');
    px(ctx, 25, 52, 2, 42, PALETTE_HEX.bronze);
  });

  makePixelTexture(scene, 'crypt_bay', 180, 296, (ctx) => {
    px(ctx, 0, 0, 180, 296, 'rgba(9, 13, 18, 0.44)');
    for (let y = 0; y < 296; y += 16) {
      const rowShift = (y / 16) % 2 === 0 ? 0 : 18;
      for (let x = -rowShift; x < 180; x += 36) {
        if (hash2d(x + 29, y + 13) > 0.6) {
          px(ctx, Math.max(0, x + 1), y + 1, 34, 14, 'rgba(18, 25, 34, 0.45)');
        }
      }
    }
    for (const pxStart of [0, 156]) {
      px(ctx, pxStart, 0, 24, 296, '#141a22');
      px(ctx, pxStart + 11, 0, 2, 296, PALETTE_HEX.verdigrisDark);
    }
    px(ctx, 64, 48, 52, 92, '#080b0f');
    for (let cy = 58; cy < 130; cy += 12) {
      px(ctx, 72, cy, 36, 3, '#1a3c47');
      px(ctx, 76, cy + 1, 8, 1, PALETTE_HEX.cyanCold);
    }
  });

  makePixelTexture(scene, 'godray_beam', 96, 296, (ctx) => {
    for (let y = 0; y < 296; y++) {
      const shiftX = Math.floor(y * 0.14);
      const alpha = Math.max(0, 0.08 * (1 - y / 310));
      ctx.fillStyle = `rgba(110, 175, 190, ${alpha.toFixed(3)})`;
      ctx.fillRect(10 + shiftX, y, 36, 1);
    }
  });
  makePixelTexture(scene, 'mist_ribbon', 160, 26, (ctx) => {
    for (let x = 0; x < 160; x += 2) {
      const env = Math.sin((x / 160) * Math.PI);
      const h = Math.round(4 + env * 12);
      ctx.fillStyle = `rgba(109, 196, 214, ${(env * 0.09).toFixed(3)})`;
      ctx.fillRect(x, 26 - h, 2, h);
    }
  });

  makePixelTexture(scene, 'stone_floor', 32, 24, (ctx) => {
    px(ctx, 0, 0, 32, 24, '#1b1921');
    px(ctx, 0, 0, 32, 3, PALETTE_HEX.slateLight);
    px(ctx, 0, 3, 32, 2, PALETTE_HEX.slateMid);
    px(ctx, 0, 12, 32, 1, PALETTE_HEX.voidBg);
    px(ctx, 3, 1, 7, 1, PALETTE_HEX.verdigris);
    px(ctx, 19, 2, 5, 1, PALETTE_HEX.bronze);
  });
  makePixelTexture(scene, 'stone_platform', 32, 14, (ctx) => {
    px(ctx, 0, 0, 32, 14, '#1d1b24');
    px(ctx, 0, 0, 32, 3, PALETTE_HEX.slateLight);
    px(ctx, 0, 3, 32, 2, PALETTE_HEX.bronze);
    px(ctx, 0, 12, 32, 2, PALETTE_HEX.voidBg);
  });
  makePixelTexture(scene, 'prayer_pillar', 24, 240, (ctx) => {
    px(ctx, 2, 0, 20, 240, PALETTE_HEX.bronze);
    px(ctx, 5, 0, 14, 240, PALETTE_HEX.gold);
    px(ctx, 8, 0, 8, 240, PALETTE_HEX.goldBright);
    px(ctx, 11, 0, 2, 240, PALETTE_HEX.ivory);
  });
  makePixelTexture(scene, 'pixel_dot', 4, 4, (ctx) => px(ctx, 0, 0, 4, 4, '#ffffff'));
  makePixelTexture(scene, 'ladder_tile', 20, 16, (ctx) => {
    px(ctx, 2, 0, 2, 16, PALETTE_HEX.bronzeDark);
    px(ctx, 16, 0, 2, 16, PALETTE_HEX.bronzeDark);
    px(ctx, 3, 3, 14, 2, PALETTE_HEX.gold);
    px(ctx, 3, 11, 14, 2, PALETTE_HEX.gold);
  });
  makePixelTexture(scene, 'spike_cables', 32, 14, (ctx) => {
    px(ctx, 0, 11, 32, 3, PALETTE_HEX.voidDeep);
    for (let sx = 2; sx < 30; sx += 7) {
      px(ctx, sx, 6, 5, 6, PALETTE_HEX.crimsonDark);
      px(ctx, sx + 1, 2, 3, 8, PALETTE_HEX.crimsonBright);
      px(ctx, sx + 2, 0, 1, 5, PALETTE_HEX.oracleRed);
    }
  });
  makePixelTexture(scene, 'lore_stele', 34, 56, (ctx) => {
    px(ctx, 4, 10, 26, 46, PALETTE_HEX.slateDark);
    px(ctx, 6, 12, 22, 42, '#18161f');
    px(ctx, 11, 18, 12, 2, PALETTE_HEX.cyanGlow);
    px(ctx, 9, 24, 16, 1, PALETTE_HEX.gold);
    px(ctx, 11, 29, 12, 1, PALETTE_HEX.cyanCold);
    px(ctx, 2, 50, 30, 6, PALETTE_HEX.slateMid);
  });

  if (!scene.textures.exists('light_halo')) {
    const tex = scene.textures.createCanvas('light_halo', 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.72)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      tex.refresh();
    }
  }
}
