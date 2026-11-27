import Phaser from 'phaser';
import { debugOptions } from '../core/DebugOptions';
import { gameState, RoomId } from '../core/GameState';
import { generateProceduralTextures } from '../graphics/ProceduralSprites';

const PLAYER_SPRITE_KEYS = [
  'player_idle_0',
  'player_idle_1',
  'player_run_0',
  'player_run_1',
  'player_run_2',
  'player_jump',
  'player_fall',
  'player_slide',
  'player_slide_slash',
  'player_parry',
  'player_atk1_prep',
  'player_atk1',
  'player_atk2_prep',
  'player_atk2',
  'player_atk3_prep',
  'player_atk3',
  'player_up',
  'player_down',
  'player_heal',
  'player_pray',
] as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    this.load.image('bg_title_hero', './assets/art/bg_title_hero.png');
    this.load.image('bg_boss_sanctum', './assets/art/bg_boss_sanctum.png');
    this.load.image('bg_nave_layer', './assets/art/bg_nave_layer.png');
    this.load.image('bg_crypt_layer', './assets/art/bg_crypt_layer.png');
    this.load.image('art_flagellant', './assets/art/enemy_flagellant.png');
    this.load.image('art_cantor', './assets/art/enemy_cantor.png');
    this.load.image('art_martyr', './assets/art/enemy_martyr.png');
    for (const key of PLAYER_SPRITE_KEYS) {
      this.load.image(key, `./assets/art/player/${key}.png`);
    }
  }

  create(): void {
    generateProceduralTextures(this);
    const cfg = debugOptions.readLaunchConfig();
    if (cfg.unlockAllRelics) {
      gameState.unlockDebugAllRelics();
    }
    if (cfg.directRoom) {
      const sceneMap: Record<RoomId, string> = {
        nave: 'CathedralSliceScene',
        crypt: 'CoolantCryptScene',
        belfry: 'BelfryTowerScene',
        boss: 'BossSanctumScene',
      };
      this.scene.start(sceneMap[cfg.directRoom]);
      this.scene.launch('HudScene');
      return;
    }
    this.scene.start('TitleScene');
  }
}
