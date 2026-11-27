"""Synthesizes 17 high-detail 96x64 pixel-art combat frames for The Silent Pruner
directly from docs/concepts/01_protagonist.jpg, ensuring consistent proportions,
unified palette, centered hitbox alignment (x=48), feet flush (y=62), and 1px outlines.
"""

from collections import deque
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

from build_pixel_assets import flood_remove_bg

ROOT = Path('/Users/dingo/.gemini/antigravity/scratch/silicon-penitence')
CONCEPT = ROOT / 'docs' / 'concepts' / '01_protagonist.jpg'
OUT_DIR = ROOT / 'public' / 'assets' / 'art' / 'player'
OUT_DIR.mkdir(parents=True, exist_ok=True)
PREVIEW_PATH = Path(
    '/Users/dingo/.gemini/antigravity/brain/1877aeb1-87fc-4832-9e9c-80320311c67b/scratch/hero_sheet_preview.png'
)

FRAME_W = 104
FRAME_H = 64
ANCHOR_X = 52
FEET_Y = 62
HI_SCALE = 58.0 / 810.0  # Maps high-res character height (~810px) -> 58px pixel height


def extract_clean_hi_res() -> Image.Image:
    src = Image.open(CONCEPT).convert('RGBA')
    arr = np.array(src, dtype=np.uint8)

    # Mask top-left candle sconce & floor flagstones/shadow strip
    arr[:170, :135] = [18, 17, 19, 255]
    arr[826:, :] = [16, 16, 18, 255]
    # Remove soft dark shadow on ground outside boots
    arr[795:, :175] = [16, 16, 18, 255]
    arr[785:, 275:455] = [16, 16, 18, 255]
    arr[785:, 615:] = [16, 16, 18, 255]

    clean = flood_remove_bg(Image.fromarray(arr, 'RGBA'), thresh=15.0)
    ca = np.array(clean, dtype=np.uint8)
    fg = ca[:, :, 3] > 0

    # Keep largest connected foreground island (the Penitent + Blade)
    h, w = fg.shape
    vis = np.zeros((h, w), dtype=bool)
    best_comp: list[tuple[int, int]] = []
    for y in range(250, 680, 28):
        for x in range(320, 680, 28):
            if fg[y, x] and not vis[y, x]:
                comp = []
                q = deque([(y, x)])
                vis[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not vis[ny, nx]:
                            vis[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) > len(best_comp):
                    best_comp = comp

    mask = np.zeros((h, w), dtype=bool)
    ys, xs = zip(*best_comp)
    mask[ys, xs] = True
    ca[~mask, 3] = 0

    # Slightly brighten & pop contrast on dark iron/cape so he reads clearly against dark cathedrals
    rgb = Image.fromarray(ca[:, :, :3], 'RGB')
    rgb = ImageEnhance.Brightness(rgb).enhance(1.22)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.16)
    ca[:, :, :3] = np.array(rgb, dtype=np.uint8)

    # Restore pure amber visor & sword PCB sparks intensity
    visor_roi = ca[240:285, 505:555]
    hot = (visor_roi[:, :, 0] > 140) & (visor_roi[:, :, 3] > 0)
    visor_roi[hot, 0] = 255
    visor_roi[hot, 1] = np.maximum(visor_roi[hot, 1], 195)
    visor_roi[hot, 2] = np.maximum(visor_roi[hot, 2], 95)

    return Image.fromarray(ca, 'RGBA')


def mask_region(img: Image.Image, poly_or_fn) -> Image.Image:
    arr = np.array(img, dtype=np.uint8)
    h, w, _ = arr.shape
    ys, xs = np.mgrid[0:h, 0:w]
    keep = poly_or_fn(xs, ys)
    arr[~keep, 3] = 0
    return Image.fromarray(arr, 'RGBA')


def rotate_around_pivot(
    part: Image.Image,
    pivot_src: tuple[float, float],
    angle_deg: float,
    dst_canvas: Image.Image,
    pivot_dst: tuple[float, float],
    scale: float = 1.0,
) -> None:
    """Rotates a high-res part cleanly around pivot_src and composites onto dst_canvas."""
    bbox = part.getbbox()
    if not bbox:
        return
    crop = part.crop(bbox)
    px = pivot_src[0] - bbox[0]
    py = pivot_src[1] - bbox[1]

    # Expand symmetric square around pivot so PIL rotate with expand=False keeps pivot invariant
    rad = int(math.ceil(max(px, crop.width - px, py, crop.height - py) * scale)) + 8
    sq_size = rad * 2 + 1
    sq = Image.new('RGBA', (sq_size, sq_size), (0, 0, 0, 0))
    if scale != 1.0:
        crop = crop.resize(
            (max(1, round(crop.width * scale)), max(1, round(crop.height * scale))),
            Image.Resampling.BILINEAR,
        )
        px *= scale
        py *= scale
    sq.paste(crop, (round(rad - px), round(rad - py)), crop)
    rot = sq.rotate(angle_deg, resample=Image.Resampling.BILINEAR, expand=False)
    dst_canvas.alpha_composite(rot, (round(pivot_dst[0] - rad), round(pivot_dst[1] - rad)))


def draw_motion_arc(
    canvas: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    start_deg: float,
    end_deg: float,
    color_outer: tuple[int, int, int, int],
    color_inner: tuple[int, int, int, int],
    width: int = 44,
) -> None:
    draw = ImageDraw.Draw(canvas, 'RGBA')
    bbox = [cx - rx, cy - ry, cx + rx, cy + ry]
    draw.arc(bbox, start=start_deg, end=end_deg, fill=color_outer, width=width)
    inner_bbox = [cx - rx + 18, cy - ry + 18, cx + rx - 18, cy + ry - 18]
    draw.arc(inner_bbox, start=start_deg, end=end_deg, fill=color_inner, width=max(8, width // 3))


def finalize_pixel_frame(hi_canvas: Image.Image, visor_override: tuple[int, int, int] | None = None) -> Image.Image:
    """Downsamples 1200x896 canvas to 96x64 pixel art, quantizes palette, adds 1px #0d0b0e outline."""
    small = hi_canvas.resize((FRAME_W, FRAME_H), Image.Resampling.BOX)
    arr = np.array(small, dtype=np.uint8)

    alpha = arr[:, :, 3] >= 110
    arr[:, :, 3] = np.where(alpha, 255, 0)

    # Quantize visible colors while preserving darks & crimson/bronze richness
    rgb_img = Image.fromarray(arr[:, :, :3], 'RGB').quantize(
        colors=40, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    ).convert('RGB')
    arr[:, :, :3] = np.array(rgb_img, dtype=np.uint8)

    # Prune disconnected pixel islands (< 24 pixels) except bright cyan heal vial so zero specks survive
    fg = arr[:, :, 3] > 0
    h, w = fg.shape
    vis = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if fg[y, x] and not vis[y, x]:
                comp = []
                q = deque([(y, x)])
                vis[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not vis[ny, nx]:
                            vis[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) < 24:
                    # Preserve cyan cooling vial if explicitly tinted cyan
                    is_cyan_vial = any(arr[ry, rx, 2] > 180 and arr[ry, rx, 0] < 130 for ry, rx in comp)
                    if not is_cyan_vial:
                        for ry, rx in comp:
                            arr[ry, rx, 3] = 0

    _ = visor_override  # Authentic painted visor inside cone already reads cleanly without box tinting

    # Add crisp 1px #0d0b0e outline
    fg2 = arr[:, :, 3] > 0
    dilated = (
        np.roll(fg2, 1, axis=0)
        | np.roll(fg2, -1, axis=0)
        | np.roll(fg2, 1, axis=1)
        | np.roll(fg2, -1, axis=1)
    )
    # Prevent wrap-around artifacts at edges
    dilated[0, :] = False
    dilated[-1, :] = False
    dilated[:, 0] = False
    dilated[:, -1] = False
    outline_mask = dilated & (~fg2)
    arr[outline_mask] = [13, 11, 14, 255]
    return Image.fromarray(arr, 'RGBA')


def build_all() -> None:
    hero = extract_clean_hi_res()

    # Segment modular anatomical layers in source 1200x896 coordinates
    # Torso center sits around x=450, feet bottom y=824
    back_leg = mask_region(
        hero, lambda x, y: (x >= 170) & (x <= 345) & (y >= 675) & (y <= 828)
    )
    front_leg = mask_region(
        hero, lambda x, y: (x >= 425) & (x <= 630) & (y >= 555) & (y <= 828)
    )
    cape_tail = mask_region(
        hero, lambda x, y: (x <= 405) & (y >= 340) & (y <= 785) & (x + 0.35 * y < 610)
    )
    sword_arm = mask_region(
        hero,
        lambda x, y: (x >= 455) & (y >= 450) & ((x >= 565) | ((y >= 468) & (y <= 592))),
    )
    torso_helm = mask_region(
        hero,
        lambda x, y: (y <= 665)
        & (x >= 215)
        & ((x <= 562) & ((y <= 325) | (x <= 530)))
        & ~((x >= 455) & (y >= 458) & (y <= 598))
        & ~((x <= 360) & (y >= 430)),
    )

    # High-res working canvas aligned cleanly to FRAME_W x FRAME_H at 1 / HI_SCALE
    HI_W = round(FRAME_W / HI_SCALE)
    HI_H = round(FRAME_H / HI_SCALE)
    DST_CENTER_X = HI_W * 0.5
    DST_FEET_Y = HI_H * (FEET_Y / FRAME_H)

    # Map source point (450, 824) -> (DST_CENTER_X, DST_FEET_Y)
    OX = DST_CENTER_X - 450
    OY = DST_FEET_Y - 824

    def to_dst(sx: float, sy: float, dx: float = 0.0, dy: float = 0.0) -> tuple[float, float]:
        return (sx + OX + dx, sy + OY + dy)

    def compose(
        body_dx: float = 0.0,
        body_dy: float = 0.0,
        body_rot: float = 0.0,
        cape_rot: float = 0.0,
        cape_dx: float = 0.0,
        cape_dy: float = 0.0,
        cape_scale: float = 1.0,
        leg_b_rot: float = 0.0,
        leg_b_dx: float = 0.0,
        leg_b_dy: float = 0.0,
        leg_f_rot: float = 0.0,
        leg_f_dx: float = 0.0,
        leg_f_dy: float = 0.0,
        sword_rot: float = 0.0,
        sword_dx: float = 0.0,
        sword_dy: float = 0.0,
        sword_scale: float = 1.0,
        arc: tuple | None = None,
        vial: bool = False,
        slide_pose: bool = False,
        visor_override: tuple[int, int, int] | None = None,
    ) -> Image.Image:
        canvas = Image.new('RGBA', (HI_W, HI_H), (0, 0, 0, 0))

        if slide_pose:
            # Low lunging forward slide pose with seamlessly attached flowing cape
            rotate_around_pivot(cape_tail, (340, 380), 46, canvas, to_dst(340, 500, -72, 22), 0.96)
            rotate_around_pivot(front_leg, (460, 570), 58, canvas, to_dst(470, 660, 42, 74), 0.95)
            rotate_around_pivot(back_leg, (280, 680), 48, canvas, to_dst(320, 700, -35, 55), 0.92)
            rotate_around_pivot(torso_helm, (450, 460), -18, canvas, to_dst(430, 565, 0, 50), 0.95)
            rotate_around_pivot(
                sword_arm, (485, 515), sword_rot, canvas, to_dst(470, 605, sword_dx, sword_dy), sword_scale
            )
            if arc is not None:
                draw_motion_arc(canvas, *arc)
            return finalize_pixel_frame(canvas, visor_override)

        # Back billowing cape
        rotate_around_pivot(
            cape_tail, (340, 380), cape_rot, canvas, to_dst(340, 380, cape_dx, cape_dy), cape_scale
        )
        # Rear & front legs
        rotate_around_pivot(
            back_leg, (295, 680), leg_b_rot, canvas, to_dst(295, 680, leg_b_dx, leg_b_dy)
        )
        rotate_around_pivot(
            front_leg, (460, 570), leg_f_rot, canvas, to_dst(460, 570, leg_f_dx, leg_f_dy)
        )
        # Upper body + helmet
        rotate_around_pivot(
            torso_helm, (450, 430), body_rot, canvas, to_dst(450, 430, body_dx, body_dy)
        )

        # Optional glowing cooling vial held during HEAL
        if vial:
            draw = ImageDraw.Draw(canvas, 'RGBA')
            vx, vy = to_dst(590, 465, body_dx, body_dy)
            draw.ellipse([vx - 46, vy - 46, vx + 46, vy + 46], fill=(109, 196, 214, 90))
            draw.rectangle([vx - 20, vy - 36, vx + 20, vy + 36], fill=(59, 122, 140, 255))
            draw.rectangle([vx - 12, vy - 24, vx + 12, vy + 24], fill=(109, 196, 214, 255))
            draw.rectangle([vx - 10, vy - 48, vx + 10, vy - 34], fill=(240, 201, 102, 255))

        # Greatsword & gauntlets
        rotate_around_pivot(
            sword_arm,
            (485, 515),
            sword_rot,
            canvas,
            to_dst(485, 515, body_dx + sword_dx, body_dy + sword_dy),
            sword_scale,
        )

        if arc is not None:
            draw_motion_arc(canvas, *arc)

        return finalize_pixel_frame(canvas, visor_override)

    # Anchor coordinates for arcs in HI canvas space
    ax, ay = to_dst(520, 480)

    frames: dict[str, Image.Image] = {
        'player_idle_0': compose(),
        'player_idle_1': compose(body_dy=12, cape_rot=3, cape_dx=-6, sword_dy=10),
        'player_run_0': compose(
            body_dx=18,
            body_dy=10,
            body_rot=-7,
            cape_rot=14,
            cape_dx=-28,
            leg_b_rot=-22,
            leg_b_dx=35,
            leg_b_dy=-10,
            leg_f_rot=24,
            leg_f_dx=-25,
            sword_rot=-12,
            sword_dx=-20,
            sword_dy=18,
        ),
        'player_run_1': compose(
            body_dx=22,
            body_dy=-12,
            body_rot=-9,
            cape_rot=20,
            cape_dx=-36,
            leg_b_rot=8,
            leg_b_dx=75,
            leg_b_dy=-25,
            leg_f_rot=-16,
            leg_f_dx=10,
            sword_rot=-15,
            sword_dx=-24,
            sword_dy=12,
        ),
        'player_run_2': compose(
            body_dx=18,
            body_dy=14,
            body_rot=-8,
            cape_rot=17,
            cape_dx=-32,
            leg_b_rot=26,
            leg_b_dx=95,
            leg_b_dy=-20,
            leg_f_rot=-30,
            leg_f_dx=-40,
            leg_f_dy=12,
            sword_rot=-10,
            sword_dx=-18,
            sword_dy=18,
        ),
        'player_jump': compose(
            body_dy=-24,
            body_rot=-5,
            cape_rot=-12,
            cape_dy=24,
            leg_b_rot=20,
            leg_b_dx=45,
            leg_b_dy=-55,
            leg_f_rot=-18,
            leg_f_dx=10,
            leg_f_dy=-48,
            sword_rot=-18,
            sword_dy=10,
        ),
        'player_fall': compose(
            body_dy=-10,
            body_rot=4,
            cape_rot=28,
            cape_dx=-35,
            cape_dy=-25,
            leg_b_rot=-14,
            leg_b_dy=-18,
            leg_f_rot=10,
            leg_f_dy=-22,
            sword_rot=12,
            sword_dy=-14,
        ),
        'player_slide': compose(
            slide_pose=True,
            sword_rot=194,
            sword_dx=-22,
            sword_dy=48,
            sword_scale=0.92,
        ),
        'player_slide_slash': compose(
            slide_pose=True,
            sword_rot=19,
            sword_dx=48,
            sword_dy=-10,
            sword_scale=1.05,
        ),
        'player_parry': compose(
            body_dx=-10,
            body_rot=6,
            cape_rot=-6,
            leg_b_dx=22,
            leg_f_rot=6,
            sword_rot=80,
            sword_dx=34,
            sword_dy=-38,
            visor_override=(240, 201, 102),
        ),
        'player_atk1_prep': compose(
            body_dx=-12,
            body_dy=-4,
            body_rot=11,
            cape_rot=-14,
            leg_b_dx=14,
            leg_f_rot=8,
            sword_rot=126,
            sword_dx=-28,
            sword_dy=-38,
        ),
        'player_atk1': compose(
            body_dx=24,
            body_dy=8,
            body_rot=-11,
            cape_rot=18,
            cape_dx=-26,
            leg_b_rot=-10,
            leg_f_rot=-14,
            leg_f_dx=24,
            sword_rot=-12,
            sword_dx=22,
            sword_dy=12,
        ),
        'player_atk2_prep': compose(
            body_dx=12,
            body_dy=12,
            body_rot=-10,
            cape_rot=14,
            cape_dx=-16,
            leg_f_dx=16,
            sword_rot=-24,
            sword_dx=-12,
            sword_dy=24,
        ),
        'player_atk2': compose(
            body_dx=18,
            body_dy=-6,
            body_rot=7,
            cape_rot=8,
            leg_f_dx=18,
            sword_rot=68,
            sword_dx=42,
            sword_dy=-40,
        ),
        'player_atk3_prep': compose(
            body_dx=-12,
            body_dy=-8,
            body_rot=14,
            cape_rot=-18,
            leg_b_dx=18,
            leg_f_rot=10,
            sword_rot=136,
            sword_dx=-34,
            sword_dy=-44,
            sword_scale=1.06,
        ),
        'player_atk3': compose(
            body_dx=34,
            body_dy=14,
            body_rot=-15,
            cape_rot=24,
            cape_dx=-36,
            leg_b_rot=-14,
            leg_f_rot=-18,
            leg_f_dx=36,
            sword_rot=-18,
            sword_dx=32,
            sword_dy=18,
            sword_scale=1.08,
            visor_override=(255, 224, 130),
        ),
        'player_up': compose(
            body_dy=-10,
            body_rot=8,
            cape_rot=-10,
            sword_rot=98,
            sword_dx=72,
            sword_dy=-18,
            sword_scale=0.95,
        ),
        'player_down': compose(
            body_dy=-20,
            body_rot=-10,
            cape_rot=22,
            cape_dx=-28,
            leg_b_rot=24,
            leg_b_dy=-45,
            leg_f_rot=-18,
            leg_f_dy=-40,
            sword_rot=-72,
            sword_dx=4,
            sword_dy=24,
        ),
        'player_heal': compose(
            body_dy=8,
            cape_rot=-4,
            sword_rot=-22,
            sword_dx=-30,
            sword_dy=28,
            sword_scale=0.88,
            vial=True,
            visor_override=(109, 196, 214),
        ),
        'player_pray': compose(
            body_rot=8,
            cape_rot=-8,
            sword_rot=92,
            sword_dx=64,
            sword_dy=-28,
            visor_override=(255, 232, 150),
        ),
    }

    for name, sprite in frames.items():
        sprite.save(OUT_DIR / f'{name}.png')

    # Save 4x5 zoomed contact sheet for visual verification
    cols, rows = 4, 5
    cell_w, cell_h = FRAME_W * 2, FRAME_H * 2
    sheet = Image.new('RGBA', (cols * cell_w, rows * cell_h + 20 * rows), (24, 22, 28, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (name, sprite) in enumerate(frames.items()):
        r, c = divmod(idx, cols)
        x0 = c * cell_w
        y0 = r * (cell_h + 20)
        zoomed = sprite.resize((cell_w, cell_h), Image.Resampling.NEAREST)
        sheet.alpha_composite(zoomed, (x0, y0))
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + cell_h - 1], outline=(70, 62, 74, 255))
        draw.text((x0 + 4, y0 + cell_h + 3), name.replace('player_', ''), fill=(240, 201, 102, 255))

    sheet.save(PREVIEW_PATH)
    print(f'Generated {len(frames)} player sprites ({FRAME_W}x{FRAME_H}) in {OUT_DIR}')


if __name__ == '__main__':
    build_all()
