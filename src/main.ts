import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE_HEX } from './config/constants';
import { BelfryTowerScene } from './scenes/BelfryTowerScene';
import { BootScene } from './scenes/BootScene';
import { BossSanctumScene } from './scenes/BossSanctumScene';
import { CathedralSliceScene } from './scenes/CathedralSliceScene';
import { CoolantCryptScene } from './scenes/CoolantCryptScene';
import { HudScene } from './scenes/HudScene';
import { TitleScene } from './scenes/TitleScene';
import { WorldScene } from './scenes/WorldScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: PALETTE_HEX.voidBg,
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 860 },
      debug: false,
    },
  },
  scene: [
    BootScene,
    TitleScene,
    WorldScene,
    CathedralSliceScene,
    CoolantCryptScene,
    BelfryTowerScene,
    BossSanctumScene,
    HudScene,
  ],
};

new Phaser.Game(config);
