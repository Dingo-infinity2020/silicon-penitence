import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX } from '../config/constants';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { CombatTarget } from '../entities/CombatTarget';
import { spawnFloatingText } from '../ui/FloatingText';
import { CrystalWallSpec, WORLD_SLUICE, WORLD_TILE_SIZE } from './WorldMapData';

/**
 * Tiered Overfit Crystal Barrier blocking major world shortcuts.
 * Implements CombatTarget so weapon swings, sword waves, and prayers hit it uniformly.
 */
export class CrystalWallEntity implements CombatTarget {
  readonly id: string;
  readonly tier: 1 | 2;
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private scene: Phaser.Scene;
  private barrierCollider: Phaser.Physics.Arcade.Collider | null = null;
  private hp: number;
  alive = true;

  constructor(
    scene: Phaser.Scene,
    spec: CrystalWallSpec,
    playerSprite: Phaser.Physics.Arcade.Sprite
  ) {
    this.scene = scene;
    this.id = spec.id;
    this.tier = spec.tier;
    this.hp = spec.hp;

    const alreadyBroken = gameState.isWallBroken(spec.id);
    this.alive = !alreadyBroken;

    const tex = spec.tier === 1 ? 'crystal_wall_t1' : 'crystal_wall_t2';
    this.sprite = scene.physics.add
      .sprite(spec.x, spec.bottomY - 48, tex)
      .setDisplaySize(44, 96)
      .setDepth(6);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(52, 96);
    body.setOffset(6, 0);

    if (alreadyBroken) {
      this.sprite.setVisible(false);
      body.enable = false;
    } else {
      this.barrierCollider = scene.physics.add.collider(playerSprite, this.sprite);
    }
  }

  getHurtbox(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(
      this.sprite.x - 20,
      this.sprite.y - 48,
      40,
      96
    );
  }

  isStaggered(): boolean {
    return false;
  }

  onParried(): void {}

  takeDamage(amount: number, _knockbackX: number, heavy = false): boolean {
    if (!this.alive) return false;

    if (this.tier === 1 && !heavy) {
      proceduralAudio.playParry();
      spawnFloatingText(
        this.scene,
        this.sprite.x,
        this.sprite.y - 40,
        '需重剑三段或祷文劈碎',
        PALETTE_HEX.goldBright
      );
      return false;
    }

    if (this.tier === 2 && (!heavy || (!gameState.hasRelic && !gameState.hasBellSeal))) {
      proceduralAudio.playParry();
      spawnFloatingText(
        this.scene,
        this.sprite.x,
        this.sprite.y - 40,
        '需持【圣骸磁芯】或【钟印】重击',
        PALETTE_HEX.oracleRed
      );
      return false;
    }

    this.hp = Math.max(0, this.hp - amount);
    proceduralAudio.playHit(true);
    this.sprite.setTint(PALETTE.ivory).setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(90, () => {
      if (this.alive) this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    });
    this.scene.cameras.main.shake(95, 0.006);

    if (this.hp <= 0) {
      this.shatter();
      return true;
    }
    return false;
  }

  private shatter(): void {
    this.alive = false;
    this.sprite.setVisible(false);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = false;
    if (this.barrierCollider) this.barrierCollider.active = false;

    gameState.breakWall(this.id);
    gameState.addBeacons(1);
    proceduralAudio.playExecution();
    this.scene.cameras.main.shake(220, 0.014);

    for (let i = 0; i < 24; i++) {
      const p = this.scene.add
        .image(
          this.sprite.x + Phaser.Math.Between(-16, 16),
          this.sprite.y + Phaser.Math.Between(-42, 42),
          'pixel_dot'
        )
        .setTint(
          this.tier === 1
            ? i % 2 === 0
              ? PALETTE.cyanGlow
              : PALETTE.bronze
            : i % 2 === 0
            ? PALETTE.goldBright
            : PALETTE.oracleRed
        )
        .setDepth(16);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-46, 46),
        y: p.y + Phaser.Math.Between(-50, 26),
        alpha: 0,
        duration: Phaser.Math.Between(340, 680),
        onComplete: () => p.destroy(),
      });
    }

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: this.tier === 1 ? '过拟合晶壁已破拆 · 通道开启' : '高阶封印已粉碎 · 捷径贯通',
      subtitle: '地形永久重构 · 获得 +1 校准余烬烛芯',
      color: PALETTE_HEX.goldBright,
      durationMs: 2400,
    });
  }
}

/**
 * Interactive molten solder trench transformed into solid walkable obsidian bridge
 * when the upper Coolant Sluice is cleaved open.
 */
export class MoltenTrenchHazard {
  private scene: Phaser.Scene;
  private tiles: Phaser.GameObjects.Image[] = [];
  private bridgeColliders: Phaser.Physics.Arcade.StaticGroup;
  private glowLights: Phaser.GameObjects.PointLight[] = [];
  private hazardRect: Phaser.Geom.Rectangle;
  cooled = false;

  constructor(
    scene: Phaser.Scene,
    playerSprite: Phaser.Physics.Arcade.Sprite
  ) {
    this.scene = scene;
    this.cooled = gameState.coolantDrained;
    this.bridgeColliders = scene.physics.add.staticGroup();
    scene.physics.add.collider(playerSprite, this.bridgeColliders);

    const { trenchStartCol, trenchEndCol, trenchRow } = WORLD_SLUICE;
    const x0 = trenchStartCol * WORLD_TILE_SIZE;
    const w = (trenchEndCol - trenchStartCol + 1) * WORLD_TILE_SIZE;
    const topY = trenchRow * WORLD_TILE_SIZE; // 992
    this.hazardRect = new Phaser.Geom.Rectangle(x0 + 4, topY + 2, w - 8, 22);

    for (let c = trenchStartCol; c <= trenchEndCol; c++) {
      const cx = c * WORLD_TILE_SIZE + 16;
      const img = scene.add
        .image(cx, topY + 12, this.cooled ? 'cooled_bridge_tile' : 'molten_slag_tile')
        .setDisplaySize(32, 24)
        .setDepth(5);
      this.tiles.push(img);

      if (c % 2 === 0 && !this.cooled) {
        const lt = scene.add
          .pointlight(cx, topY + 4, PALETTE.oracleRed, 52, 0.08, 0.25)
          .setDepth(4);
        this.glowLights.push(lt);
      }
    }

    if (this.cooled) {
      this.buildBridgeCollision(x0, w, topY);
    }
  }

  private buildBridgeCollision(x0: number, w: number, topY: number): void {
    const colliderRect = this.scene.add.rectangle(x0 + w / 2, topY + 16, w, 32, 0x000000, 0);
    this.scene.physics.add.existing(colliderRect, true);
    this.bridgeColliders.add(colliderRect);
  }

  getActiveHazardRect(): Phaser.Geom.Rectangle | null {
    return this.cooled ? null : this.hazardRect;
  }

  getGlowSources(): { x: number; y: number }[] {
    if (this.cooled) return [];
    const { trenchStartCol, trenchEndCol, trenchRow } = WORLD_SLUICE;
    return [
      {
        x: ((trenchStartCol + trenchEndCol + 1) / 2) * WORLD_TILE_SIZE,
        y: trenchRow * WORLD_TILE_SIZE,
      },
    ];
  }

  solidify(): void {
    if (this.cooled) return;
    this.cooled = true;
    const { trenchStartCol, trenchEndCol, trenchRow } = WORLD_SLUICE;
    const x0 = trenchStartCol * WORLD_TILE_SIZE;
    const w = (trenchEndCol - trenchStartCol + 1) * WORLD_TILE_SIZE;
    const topY = trenchRow * WORLD_TILE_SIZE;

    for (const img of this.tiles) {
      img.setTexture('cooled_bridge_tile').setDisplaySize(32, 24);
    }
    for (const lt of this.glowLights) {
      lt.setVisible(false);
    }
    this.buildBridgeCollision(x0, w, topY);

    // Waterfall spray particles from upper sluice down to trench
    for (let i = 0; i < 34; i++) {
      const drop = this.scene.add
        .image(
          WORLD_SLUICE.x + Phaser.Math.Between(-14, 14),
          WORLD_SLUICE.groundY + Phaser.Math.Between(0, 24),
          'pixel_dot'
        )
        .setTint(i % 3 === 0 ? PALETTE.ivory : PALETTE.cyanGlow)
        .setDepth(15);
      this.scene.tweens.add({
        targets: drop,
        y: topY + Phaser.Math.Between(-4, 6),
        x: drop.x + Phaser.Math.Between(-36, 36),
        alpha: 0,
        duration: Phaser.Math.Between(360, 720),
        onComplete: () => drop.destroy(),
      });
    }
  }
}

/**
 * Destructible / interactable Coolant Sluice Valve perched above the molten trench.
 */
export class CoolantSluiceMachine implements CombatTarget {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private scene: Phaser.Scene;
  private trench: MoltenTrenchHazard;
  alive = true;

  constructor(scene: Phaser.Scene, trench: MoltenTrenchHazard) {
    this.scene = scene;
    this.trench = trench;
    const opened = gameState.coolantDrained;
    this.alive = !opened;

    this.sprite = scene.physics.add
      .sprite(
        WORLD_SLUICE.x,
        WORLD_SLUICE.groundY - 22,
        opened ? 'coolant_sluice_open' : 'coolant_sluice_locked'
      )
      .setDisplaySize(44, 44)
      .setDepth(5);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(44, 44);
  }

  isPlayerNear(px: number, py: number): boolean {
    return (
      this.alive &&
      Math.abs(px - WORLD_SLUICE.x) < 40 &&
      Math.abs(py - WORLD_SLUICE.groundY) < 34
    );
  }

  getHurtbox(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(
      WORLD_SLUICE.x - 22,
      WORLD_SLUICE.groundY - 44,
      44,
      44
    );
  }

  isStaggered(): boolean {
    return false;
  }

  onParried(): void {}

  takeDamage(_amount: number, _knockbackX: number, _heavy?: boolean): boolean {
    if (!this.alive) return false;
    this.triggerOpen();
    return true;
  }

  triggerOpen(): void {
    if (!this.alive) return;
    this.alive = false;
    this.sprite.setTexture('coolant_sluice_open').setDisplaySize(44, 44);
    gameState.drainCoolant();
    this.trench.solidify();
    proceduralAudio.playRelicPickup();
    this.scene.cameras.main.shake(200, 0.011);

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '冷却液闸门已开启 · 熔融焊料凝固',
      subtitle: 'COOLANT FLOODED · 下层熔融坑道已化作通行黑曜石桥',
      color: PALETTE_HEX.cyanGlow,
      durationMs: 2800,
    });
  }
}

export interface PlacedBeacon {
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.PointLight;
}

export function spawnBeaconVisual(
  scene: Phaser.Scene,
  x: number,
  y: number
): PlacedBeacon {
  const sprite = scene.add
    .image(x, y, 'wall_beacon_lit')
    .setDisplaySize(22, 34)
    .setDepth(5);
  const light = scene.add
    .pointlight(x, y - 8, PALETTE.goldBright, 95, 0.14, 0.24)
    .setDepth(3);
  return { x, y, sprite, light };
}
