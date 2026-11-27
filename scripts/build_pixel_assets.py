"""Offline pixel-art asset extraction and palette quantization pipeline."""

from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance

ROOT = Path('/Users/dingo/.gemini/antigravity/scratch/silicon-penitence')
CONCEPTS = ROOT / 'docs' / 'concepts'
OUT = ROOT / 'public' / 'assets' / 'art'
OUT.mkdir(parents=True, exist_ok=True)


def flood_remove_bg(img: Image.Image, thresh: float = 28.0) -> Image.Image:
    """Removes connected exterior dark background via border-seeded BFS flood-fill."""
    rgba = img.convert('RGBA')
    arr = np.array(rgba, dtype=np.int16)
    h, w, _ = arr.shape

    corners = np.array([
        arr[0, 0, :3],
        arr[0, w - 1, :3],
        arr[h - 1, 0, :3],
        arr[h - 1, w - 1, :3],
        arr[2, w // 2, :3],
    ])
    bg_ref = np.median(corners, axis=0)

    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        q.append((0, x))
        q.append((h - 1, x))
    for y in range(h):
        q.append((y, 0))
        q.append((y, w - 1))

    rgb = arr[:, :, :3]
    dist = np.sqrt(np.sum((rgb - bg_ref) ** 2, axis=2))

    while q:
        cy, cx = q.popleft()
        if visited[cy, cx]:
            continue
        visited[cy, cx] = True
        if dist[cy, cx] <= thresh:
            bg_mask[cy, cx] = True
            if cy > 0 and not visited[cy - 1, cx]:
                q.append((cy - 1, cx))
            if cy + 1 < h and not visited[cy + 1, cx]:
                q.append((cy + 1, cx))
            if cx > 0 and not visited[cy, cx - 1]:
                q.append((cy, cx - 1))
            if cx + 1 < w and not visited[cy, cx + 1]:
                q.append((cy, cx + 1))

    out = np.array(rgba, dtype=np.uint8)
    out[bg_mask, 3] = 0

    fg = ~bg_mask
    padded = np.pad(bg_mask, 1, mode='constant', constant_values=True)
    border_fg = fg & (
        padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
    )
    fringe_dark = border_fg & (dist < thresh * 1.35)
    out[fringe_dark, 3] = 0
    return Image.fromarray(out, 'RGBA')


def downscale_pixel_sprite(
    img: Image.Image,
    target_h: int,
    colors: int = 40,
    add_outline: bool = True,
) -> Image.Image:
    """Crops tight foreground, resizes cleanly, quantizes palette, and adds 1px dark outline."""
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)

    w, h = img.size
    target_w = max(1, round(w * (target_h / h)))
    resized = img.resize((target_w, target_h), Image.Resampling.BOX)
    arr = np.array(resized, dtype=np.uint8)

    alpha = arr[:, :, 3] >= 125
    arr[:, :, 3] = np.where(alpha, 255, 0)

    rgb_img = Image.fromarray(arr[:, :, :3], 'RGB').quantize(
        colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    ).convert('RGB')
    arr[:, :, :3] = np.array(rgb_img, dtype=np.uint8)

    fg = arr[:, :, 3] > 0
    neighbors = (
        np.roll(fg, 1, axis=0).astype(int)
        + np.roll(fg, -1, axis=0).astype(int)
        + np.roll(fg, 1, axis=1).astype(int)
        + np.roll(fg, -1, axis=1).astype(int)
    )
    arr[fg & (neighbors == 0), 3] = 0

    if add_outline:
        padded = np.zeros((target_h + 2, target_w + 2, 4), dtype=np.uint8)
        padded[1:-1, 1:-1] = arr
        fg2 = padded[:, :, 3] > 0
        dilated = (
            np.roll(fg2, 1, axis=0)
            | np.roll(fg2, -1, axis=0)
            | np.roll(fg2, 1, axis=1)
            | np.roll(fg2, -1, axis=1)
        )
        outline_mask = dilated & (~fg2)
        padded[outline_mask] = [13, 11, 14, 255]
        return Image.fromarray(padded, 'RGBA')

    return Image.fromarray(arr, 'RGBA')


def build_enemies() -> None:
    src = Image.open(CONCEPTS / '03_enemies.jpg').convert('RGBA')
    crops = {
        'enemy_flagellant.png': ((25, 80, 520, 686), 66, 28.0),
        'enemy_cantor.png': ((530, 50, 935, 646), 60, 28.0),
        'enemy_martyr.png': ((935, 50, 1345, 686), 72, 28.0),
    }
    for name, (box, target_h, thresh) in crops.items():
        part = src.crop(box)
        clean = flood_remove_bg(part, thresh=thresh)
        sprite = downscale_pixel_sprite(clean, target_h=target_h, colors=40, add_outline=True)
        bbox = sprite.getbbox()
        if bbox:
            sprite = sprite.crop((0, 0, sprite.width, bbox[3]))
        sprite.save(OUT / name)
        print(f'Saved {name}: {sprite.size}')


def build_backdrops() -> None:
    src = Image.open(CONCEPTS / '04_boss.jpg').convert('RGB')
    arr = np.array(src, dtype=np.uint8)

    # Completely remove tiny warrior, raised sword, and water reflection (x: 265..455, y: 410..768)
    # by patching from the clean misty stone/water column strip (x: 455..645)
    arr[410:768, 265:455] = arr[410:768, 455:645]

    # Mirror clean left basilica (x: 0..550) + clean central apse (x: 412..550) -> 1376x768
    left_panel = Image.fromarray(arr[:, :550, :], 'RGB')
    center_apse = Image.fromarray(arr[:, 412:550, :], 'RGB')
    center_apse_r = center_apse.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    right_panel = left_panel.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

    sym = Image.new('RGB', (1376, 768))
    sym.paste(left_panel, (0, 0))
    sym.paste(center_apse, (550, 0))
    sym.paste(center_apse_r, (688, 0))
    sym.paste(right_panel, (826, 0))

    # Align the painted stone walkway top in 04_boss.jpg (y ~ 614 in 768h -> y = 286 in 360h)
    # Crop slightly off the top (y: 12..768) so 614 -> 286 cleanly!
    sym_aligned = sym.crop((0, 12, 1376, 768))
    bg_640 = sym_aligned.resize((640, 360), Image.Resampling.BOX)
    bg_640 = ImageEnhance.Brightness(bg_640).enhance(0.76)
    bg_640 = ImageEnhance.Contrast(bg_640).enhance(1.06)
    bg_q = bg_640.quantize(
        colors=52, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG
    ).convert('RGB')
    bg_q.save(OUT / 'bg_boss_sanctum.png')
    print(f'Saved clean symmetric bg_boss_sanctum.png: {bg_q.size}')

    # Far parallax apse backdrops (upper 286px, braziers gently dimmed so foreground pops)
    nave_wall = bg_q.crop((0, 0, 640, 286))
    nave_wall = ImageEnhance.Brightness(nave_wall).enhance(0.68)
    nave_wall.save(OUT / 'bg_nave_layer.png')

    crypt_arr = np.array(nave_wall, dtype=np.float32)
    crypt_arr[:, :, 0] *= 0.56
    crypt_arr[:, :, 1] *= 0.94
    crypt_arr[:, :, 2] = np.clip(crypt_arr[:, :, 2] * 1.32 + 8, 0, 255)
    crypt_wall = Image.fromarray(crypt_arr.astype(np.uint8), 'RGB')
    crypt_wall.save(OUT / 'bg_crypt_layer.png')
    print('Saved bg_nave_layer.png and bg_crypt_layer.png')


def build_title_art() -> None:
    src = Image.open(CONCEPTS / '01_protagonist.jpg').convert('RGB')
    w, h = src.size  # 1200 x 896
    crop_h = round(w * 9 / 16)  # 675
    wide = src.crop((0, 0, w, crop_h))
    title_bg = wide.resize((640, 360), Image.Resampling.BOX)

    # Smooth horizontal chiaroscuro vignette so the right half softly deepens for the menu text
    arr = np.array(title_bg, dtype=np.float32)
    xs = np.linspace(0.0, 1.0, 640)[None, :, None]
    fade = np.clip(1.0 - np.maximum(0.0, (xs - 0.36) / 0.64) * 0.72, 0.25, 1.0)
    arr = arr * fade * 0.82
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').quantize(
        colors=48, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG
    ).convert('RGB')
    out.save(OUT / 'bg_title_hero.png')
    print(f'Saved bg_title_hero.png: {out.size}')


if __name__ == '__main__':
    build_enemies()
    build_backdrops()
    build_title_art()
