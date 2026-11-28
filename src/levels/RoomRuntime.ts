import Phaser from 'phaser';
import { proceduralAudio } from '../audio/ProceduralAudio';
import { gameState } from '../core/GameState';
import { HitstopManager } from '../core/HitstopManager';
import { BreakableProp } from '../entities/BreakableProp';
import { CableMartyr } from '../entities/CableMartyr';
import { CombatTarget } from '../entities/CombatTarget';
import { EnemyBase } from '../entities/EnemyBase';
import { HeatsinkFlagellant } from '../entities/HeatsinkFlagellant';
import { LadderZone, LedgeZone, Player } from '../entities/Player';
import { PromptCantor } from '../entities/PromptCantor';
import { WardSentinel } from '../entities/WardSentinel';
import { RoomLayoutSpec } from './RoomDefinitions';

export interface PrayerBolt {
  sprite: Phaser.GameObjects.Sprite;
  reflection?: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.PointLight;
  ttlMs: number;
  hitSet: Set<object>;
}

export interface BuiltGeometry {
  platforms: Phaser.Physics.Arcade.StaticGroup;
  oneWayPlatforms: Phaser.Physics.Arcade.StaticGroup;
  ladders: LadderZone[];
  ledgeZones: LedgeZone[];
  spikeRects: Phaser.Geom.Rectangle[];
  breakables: BreakableProp[];
}

export function buildRoomGeometry(
  scene: Phaser.Scene,
  spec: RoomLayoutSpec,
  tint?: number
): BuiltGeometry {
  const platforms = scene.physics.add.staticGroup();
  const oneWayPlatforms = scene.physics.add.staticGroup();
  const ladders: LadderZone[] = [];
  const ledgeZones: LedgeZone[] = [];
  const spikeRects: Phaser.Geom.Rectangle[] = [];
  const breakables: BreakableProp[] = [];

  for (let x = 16; x < spec.width; x += 32) {
    const tile = platforms.create(
      x,
      spec.groundY + 12,
      'stone_floor'
    ) as Phaser.Physics.Arcade.Sprite;
    if (tint) tile.setTint(tint);
    tile.setDisplaySize(32, 24).setDepth(5).refreshBody();
  }

  for (const sx of spec.spikes) {
    scene.add.image(sx, spec.groundY - 7, 'spike_cables').setDisplaySize(32, 14).setDepth(6);
    spikeRects.push(new Phaser.Geom.Rectangle(sx - 14, spec.groundY - 12, 28, 12));
  }

  for (const ledge of spec.platforms) {
    ledgeZones.push({
      leftX: ledge.startX - 16,
      rightX: ledge.startX + (ledge.count - 1) * 32 + 16,
      topY: ledge.y - 7,
    });
    for (let i = 0; i < ledge.count; i++) {
      const p = oneWayPlatforms.create(
        ledge.startX + i * 32,
        ledge.y,
        'stone_platform'
      ) as Phaser.Physics.Arcade.Sprite;
      if (tint) p.setTint(tint);
      p.setDisplaySize(32, 14).setDepth(5).refreshBody();
      const b = p.body as Phaser.Physics.Arcade.StaticBody;
      b.checkCollision.down = false;
      b.checkCollision.left = false;
      b.checkCollision.right = false;
    }
  }

  for (const ls of spec.ladders) {
    for (let ly = ls.topY + 8; ly < ls.bottomY; ly += 16) {
      const img = scene.add.image(ls.x, ly, 'ladder_tile').setDepth(4);
      if (tint) img.setTint(tint);
    }
    ladders.push({ ...ls });
  }

  for (const bp of spec.breakables) {
    breakables.push(new BreakableProp(scene, bp.x, bp.groundY));
  }

  return { platforms, oneWayPlatforms, ladders, ledgeZones, spikeRects, breakables };
}

export function resolveEnemyCombatStep(
  scene: Phaser.Scene,
  dtMs: number,
  player: Player,
  hitstop: HitstopManager,
  enemies: EnemyBase[],
  cantors: PromptCantor[],
  martyrs: CableMartyr[],
  prayerBolts: PrayerBolt[],
  spikeRects: Phaser.Geom.Rectangle[],
  breakables: BreakableProp[],
  onReclaimGuilt?: () => void,
  guiltRect?: Phaser.Geom.Rectangle | null,
  extraTargets: CombatTarget[] = []
): void {
  const playerHurtbox = player.getHurtbox();
  const playerSlash = player.getActiveSlashBox();

  for (const sr of spikeRects) {
    if (Phaser.Geom.Intersects.RectangleToRectangle(sr, playerHurtbox)) {
      player.hitHazard(16);
      break;
    }
  }

  if (playerSlash) {
    if (guiltRect && Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, guiltRect)) {
      onReclaimGuilt?.();
    }
    for (const bp of breakables) {
      if (bp.intact && Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, bp.getHitbox())) {
        bp.smash(scene);
      }
    }
    for (const enemy of enemies) {
      if (!enemy.alive || player.hasAlreadyHit(enemy)) continue;
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, enemy.getHurtbox())) {
        const hit = player.registerHit(enemy, true);
        enemy.takeDamage(hit.damage, hit.knockbackX, hit.heavy);
      }
    }
    for (const target of extraTargets) {
      if (!target.alive || player.hasAlreadyHit(target)) continue;
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, target.getHurtbox())) {
        const hit = player.registerHit(target, true);
        target.takeDamage(hit.damage, hit.knockbackX, hit.heavy);
      }
    }
    for (const cantor of cantors) {
      for (let i = cantor.projectiles.length - 1; i >= 0; i--) {
        const orb = cantor.projectiles[i];
        const orbRect = new Phaser.Geom.Rectangle(orb.sprite.x - 6, orb.sprite.y - 6, 12, 12);
        if (Phaser.Geom.Intersects.RectangleToRectangle(playerSlash, orbRect)) {
          player.registerHit(orb, false);
          cantor.destroyProjectile(i, true);
          gameState.addFervour(6);
          proceduralAudio.playHit(false);
        }
      }
    }
  }

  const prayerDamage = Math.round(
    34 * gameState.getDamageMultiplier() * gameState.getPrayerMultiplier()
  );

  for (let i = prayerBolts.length - 1; i >= 0; i--) {
    const bolt = prayerBolts[i];
    bolt.ttlMs -= dtMs;
    const alpha = Math.max(0.15, bolt.ttlMs / 240);
    bolt.sprite.setAlpha(alpha);
    bolt.reflection?.setAlpha(alpha * 0.38);
    bolt.light.intensity = alpha * 0.14;
    const boltRect = new Phaser.Geom.Rectangle(bolt.sprite.x - 11, bolt.sprite.y - 115, 22, 230);

    for (const bp of breakables) {
      if (bp.intact && Phaser.Geom.Intersects.RectangleToRectangle(boltRect, bp.getHitbox())) {
        bp.smash(scene);
      }
    }

    for (const enemy of enemies) {
      if (!enemy.alive || bolt.hitSet.has(enemy)) continue;
      if (Phaser.Geom.Intersects.RectangleToRectangle(boltRect, enemy.getHurtbox())) {
        bolt.hitSet.add(enemy);
        enemy.takeDamage(
          prayerDamage,
          Math.sign(enemy.sprite.x - player.sprite.x) * 110,
          true
        );
      }
    }
    for (const target of extraTargets) {
      if (!target.alive || bolt.hitSet.has(target)) continue;
      if (Phaser.Geom.Intersects.RectangleToRectangle(boltRect, target.getHurtbox())) {
        bolt.hitSet.add(target);
        target.takeDamage(prayerDamage, 0, true);
      }
    }

    if (bolt.ttlMs <= 0) {
      bolt.sprite.destroy();
      bolt.reflection?.destroy();
      bolt.light.destroy();
      prayerBolts.splice(i, 1);
    }
  }

  for (const enemy of enemies) {
    const atk = enemy.getActiveAttack();
    if (!atk) continue;
    if (Phaser.Geom.Intersects.RectangleToRectangle(atk.rect, playerHurtbox)) {
      if (atk.parryable && player.canParryFrom(enemy.sprite.x)) {
        player.onParrySuccess(enemy);
        if (enemy instanceof HeatsinkFlagellant || enemy instanceof WardSentinel) {
          enemy.markAttackResolved();
        }
        if (enemy instanceof CableMartyr) enemy.markWhipResolved();
      } else if (!player.isInvulnerable()) {
        player.takeDamage(atk.damage, atk.knockbackX);
        if (enemy instanceof HeatsinkFlagellant || enemy instanceof WardSentinel) {
          enemy.markAttackResolved();
        }
        if (enemy instanceof CableMartyr) enemy.markWhipResolved();
      }
    }
  }

  for (const martyr of martyrs) {
    for (const spike of martyr.rootSpikes) {
      if (spike.hitDone) continue;
      const sRect = new Phaser.Geom.Rectangle(spike.sprite.x - 6, spike.sprite.y - 34, 12, 34);
      if (Phaser.Geom.Intersects.RectangleToRectangle(sRect, playerHurtbox) && !player.isInvulnerable()) {
        spike.hitDone = true;
        player.takeDamage(spike.damage, -player.facing * 95);
      }
    }
  }

  for (const cantor of cantors) {
    for (let i = cantor.projectiles.length - 1; i >= 0; i--) {
      const orb = cantor.projectiles[i];
      const orbRect = new Phaser.Geom.Rectangle(orb.sprite.x - 4, orb.sprite.y - 4, 8, 8);
      if (Phaser.Geom.Intersects.RectangleToRectangle(orbRect, playerHurtbox)) {
        if (player.canParryFrom(orb.sprite.x)) {
          cantor.destroyProjectile(i, true);
          proceduralAudio.playParry();
          gameState.recordParry();
          hitstop.trigger(80);
        } else if (!player.isInvulnerable()) {
          const kb = Math.sign(player.sprite.x - orb.sprite.x) * 90;
          player.takeDamage(orb.damage, kb);
          cantor.destroyProjectile(i, false);
        }
      }
    }
  }
}
