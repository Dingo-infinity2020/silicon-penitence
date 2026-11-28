import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/constants';
import { RoomId } from '../core/GameState';
import { BIOME_DEFS } from './WorldMapData';

/**
 * Manages seamless cross-fading TileSprite parallax layers across all 4 biomes
 * of the continuous 3200x1088 world without scene reloads or hard edges.
 */
export class WorldBackdrop {
  private scene: Phaser.Scene;
  private layers: Record<RoomId, Phaser.GameObjects.TileSprite>;
  private activeBiome: RoomId = 'nave';

  constructor(scene: Phaser.Scene, initialBiome: RoomId) {
    this.scene = scene;
    this.activeBiome = initialBiome;

    const makeLayer = (key: string, biome: RoomId) =>
      scene.add
        .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, key)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(0)
        .setAlpha(biome === initialBiome ? 1 : 0);

    this.layers = {
      nave: makeLayer(BIOME_DEFS.nave.bgKey, 'nave'),
      crypt: makeLayer(BIOME_DEFS.crypt.bgKey, 'crypt'),
      belfry: makeLayer(BIOME_DEFS.belfry.bgKey, 'belfry'),
      boss: makeLayer(BIOME_DEFS.boss.bgKey, 'boss'),
    };
  }

  setBiome(biome: RoomId): void {
    this.activeBiome = biome;
  }

  update(camera: Phaser.Cameras.Scene2D.Camera, dtMs: number): void {
    const step = Math.min(1, dtMs / 420);
    (Object.keys(this.layers) as RoomId[]).forEach((id) => {
      const layer = this.layers[id];
      const targetAlpha = id === this.activeBiome ? 1 : 0;
      layer.alpha = Phaser.Math.Linear(layer.alpha, targetAlpha, step);
      layer.tilePositionX = camera.scrollX * 0.28;
      // Layers are full 640x360 so keeping tilePositionY anchored prevents vertical wrap seams
      layer.tilePositionY = 0;
    });

    // Subtle background sky fill color matching biome ambience
    this.scene.cameras.main.setBackgroundColor(BIOME_DEFS[this.activeBiome].skyColor);
  }
}

export function spawnWorldAtmosphereMotes(
  scene: Phaser.Scene,
  worldWidth: number,
  worldHeight: number
): { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] {
  const motes: { obj: Phaser.GameObjects.Image; speedY: number; drift: number }[] = [];
  for (let i = 0; i < 80; i++) {
    const m = scene.add
      .image(
        Phaser.Math.Between(80, worldWidth - 80),
        Phaser.Math.Between(48, worldHeight - 80),
        'pixel_dot'
      )
      .setAlpha(Phaser.Math.FloatBetween(0.16, 0.44))
      .setTint(i % 3 === 0 ? PALETTE.cyanGlow : PALETTE.gold)
      .setDepth(14);
    motes.push({
      obj: m,
      speedY: Phaser.Math.FloatBetween(4, 12),
      drift: Phaser.Math.FloatBetween(-5, 5),
    });
  }
  return motes;
}
