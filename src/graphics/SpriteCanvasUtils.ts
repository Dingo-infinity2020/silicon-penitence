import Phaser from 'phaser';

export type Drawer = (ctx: CanvasRenderingContext2D) => void;

export function makePixelTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: Drawer,
  addOutline = false
): void {
  if (scene.textures.exists(key)) return;
  const canvasTex = scene.textures.createCanvas(key, width, height);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  draw(ctx);
  if (addOutline) {
    applyPixelOutline(ctx, width, height);
  }
  canvasTex.refresh();
}

export function applyPixelOutline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (src[idx + 3] > 0) continue;
      const hasOpaqueNeighbor =
        (x > 0 && src[(y * width + (x - 1)) * 4 + 3] > 0) ||
        (x + 1 < width && src[(y * width + (x + 1)) * 4 + 3] > 0) ||
        (y > 0 && src[((y - 1) * width + x) * 4 + 3] > 0) ||
        (y + 1 < height && src[((y + 1) * width + x) * 4 + 3] > 0);
      if (hasOpaqueNeighbor) {
        out[idx] = 13;
        out[idx + 1] = 11;
        out[idx + 2] = 14;
        out[idx + 3] = 255;
      }
    }
  }
  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
}

export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Deterministic hash for procedural stone masonry & pixel dithering. */
export function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
