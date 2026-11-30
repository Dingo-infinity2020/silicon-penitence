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
  'player_hurt',
  'player_dead',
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
    this.load.image('bg_belfry_layer', './assets/art/bg_belfry_layer.png');
    this.load.image('art_flagellant', './assets/art/enemy_flagellant.png');
    this.load.image('art_cantor', './assets/art/enemy_cantor.png');
    this.load.image('art_martyr', './assets/art/enemy_martyr.png');
    this.load.image('art_sentinel', './assets/art/enemy_sentinel.png');
    this.load.image('boss_core', './assets/art/boss/boss_core.png');
    this.load.image('art_boss_wing', './assets/art/boss/boss_wing.png');
    this.load.image('boss_gyro_outer', './assets/art/boss/boss_gyro_outer.png');
    this.load.image('boss_gyro_inner', './assets/art/boss/boss_gyro_inner.png');
    this.load.image('cathedral_bay', './assets/art/props/cathedral_bay.png');
    this.load.image('crypt_bay', './assets/art/props/crypt_bay.png');
    this.load.image('server_monolith', './assets/art/props/server_monolith.png');
    this.load.image('hanging_cables_props', './assets/art/props/hanging_cables_props.png');
    this.load.image('boss_portcullis', './assets/art/props/boss_portcullis.png');
    this.load.image('saint_alcove', './assets/art/props/saint_alcove.png');
    this.load.image('brazier_0', './assets/art/props/brazier_0.png');
    this.load.image('brazier_1', './assets/art/props/brazier_1.png');
    this.load.image('brazier_2', './assets/art/props/brazier_0.png');
    this.load.image('brazier_3', './assets/art/props/brazier_1.png');
    this.load.image('ladder_tile', './assets/art/props/ladder_tile.png');
    this.load.image('stone_floor', './assets/art/props/stone_floor.png');
    this.load.image('stone_platform', './assets/art/props/stone_platform.png');
    this.load.image('spike_cables', './assets/art/props/spike_cables.png');
    this.load.image('shrine_lit', './assets/art/props/shrine_lit.png');
    this.load.image('shrine_idle', './assets/art/props/shrine_idle.png');
    this.load.image('lore_stele', './assets/art/props/lore_stele.png');
    this.load.image('breakable_urn', './assets/art/props/breakable_urn.png');
    this.load.image('breakable_urn_broken', './assets/art/props/breakable_urn_broken.png');
    this.load.image('breakable_crate', './assets/art/props/breakable_crate.png');
    this.load.image('breakable_crate_broken', './assets/art/props/breakable_crate_broken.png');
    this.load.image('crystal_wall_t1', './assets/art/props/crystal_wall_t1.png');
    this.load.image('crystal_wall_t2', './assets/art/props/crystal_wall_t2.png');
    this.load.image('coolant_sluice_locked', './assets/art/props/coolant_sluice_locked.png');
    this.load.image('coolant_sluice_open', './assets/art/props/coolant_sluice_open.png');
    this.load.image('wall_beacon_lit', './assets/art/props/wall_beacon_lit.png');
    this.load.image('molten_slag_tile', './assets/art/props/molten_slag_tile.png');
    this.load.image('cooled_bridge_tile', './assets/art/props/cooled_bridge_tile.png');
    this.load.image('npc_nun', './assets/art/props/npc_nun.png');
    this.load.image('npc_silent_penitent', './assets/art/props/npc_silent_penitent.png');
    this.load.image('art_server_rack', './assets/art/props/server_rack.png');

    this.load.image('crawler_walk', 'assets/art/enemies/crawler_walk_1795873604942.png');
    this.load.image('cenobite_idle', 'assets/art/enemies/cenobite_idle_1795873638101.png');

    for (const key of [
      'flagellant_walk',
      'flagellant_windup',
      'flagellant_slam',
      'martyr_walk',
      'martyr_windup',
      'martyr_whip',
      'cantor_float_1',
      'cantor_cast',
      'sentinel_walk',
      'sentinel_windup',
      'sentinel_bash',
    ]) {
      this.load.image(key, `./assets/art/enemies/${key}.png`);
    }

    for (const key of [
      'vfx_cleave_down',
      'vfx_cleave_up',
      'vfx_cleave_heavy',
      'vfx_up_slash',
      'vfx_down_slash',
      'vfx_thrust',
      'error_orb',
      'prayer_pillar',
    ]) {
      this.load.image(key, `./assets/art/vfx/${key}.png`);
    }
    this.load.image('art_guilt_shard', './assets/art/items/item_01_guilt_shard.png');
    this.load.image('art_coolant_flask', './assets/art/items/item_02_coolant_flask.png');
    this.load.image('art_chip_reliquary', './assets/art/items/item_03_chip_reliquary.png');
    this.load.image('relic_double_jump', './assets/art/items/relic_double_jump.png');
    this.load.image('relic_chalice', './assets/art/items/relic_chalice.png');
    this.load.image('relic_rosary', './assets/art/items/relic_rosary.png');
    this.load.image('relic_bell_seal', './assets/art/items/relic_bell_seal.png');
    this.load.image('art_punchcard_scroll', './assets/art/items/item_04_punchcard_scroll.png');
    this.load.image('art_bronze_censer', './assets/art/items/item_05_bronze_censer.png');
    this.load.image('art_wire_crown', './assets/art/items/item_06_wire_crown.png');

    for (const group of [
      'vfx_sword_wave',
      'vfx_parry_flash',
      'vfx_hit_spark',
      'vfx_prayer_burst',
    ]) {
      for (let i = 0; i < 8; i++) {
        this.load.image(`${group}_${i}`, `./assets/art/vfx/${group}_${i}.png`);
      }
    }

    for (const key of PLAYER_SPRITE_KEYS) {
      this.load.image(key, `./assets/art/player/${key}.png`);
    }
  }

  create(): void {
    generateProceduralTextures(this);
    this.registerVfxAnims();
    const cfg = debugOptions.readLaunchConfig();
    if (cfg.unlockAllRelics) {
      gameState.unlockDebugAllRelics();
    }
    if (cfg.directRoom) {
      const legacy = new URLSearchParams(window.location.search).get('legacy') === '1';
      if (legacy) {
        const sceneMap: Record<RoomId, string> = {
          nave: 'CathedralSliceScene',
          crypt: 'CoolantCryptScene',
          belfry: 'BelfryTowerScene',
          boss: 'BossSanctumScene',
        };
        this.scene.start(sceneMap[cfg.directRoom]);
      } else {
        this.scene.start('WorldScene', { spawnRoom: cfg.directRoom });
      }
      this.scene.launch('HudScene');
      return;
    }
    this.scene.start('TitleScene');
  }

  private registerVfxAnims(): void {
    const specs: { key: string; prefix: string; frameRate: number; repeat: number }[] = [
      { key: 'anim_sword_wave', prefix: 'vfx_sword_wave', frameRate: 18, repeat: -1 },
      { key: 'anim_parry_flash', prefix: 'vfx_parry_flash', frameRate: 24, repeat: 0 },
      { key: 'anim_hit_spark', prefix: 'vfx_hit_spark', frameRate: 26, repeat: 0 },
      { key: 'anim_prayer_burst', prefix: 'vfx_prayer_burst', frameRate: 18, repeat: 0 },
    ];
    for (const sp of specs) {
      if (this.anims.exists(sp.key)) continue;
      this.anims.create({
        key: sp.key,
        frames: Array.from({ length: 8 }, (_, i) => ({ key: `${sp.prefix}_${i}` })),
        frameRate: sp.frameRate,
        repeat: sp.repeat,
      });
    }
  }
}
