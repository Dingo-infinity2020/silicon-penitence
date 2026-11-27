import Phaser from 'phaser';
import { generateBossAndPropTextures } from './BossAndPropSprites';
import { generateEnvironmentTextures } from './EnvironmentSprites';
import { generateHeroFallbackTextures } from './HeroFallbackSprites';

/**
 * Orchestrates procedural fallback textures & runtime pixel VFX/props.
 * Skips any key already loaded from /public/assets/art via BootScene.
 */
export function generateProceduralTextures(scene: Phaser.Scene): void {
  generateHeroFallbackTextures(scene);
  generateBossAndPropTextures(scene);
  generateEnvironmentTextures(scene);
}
