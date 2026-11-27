import Phaser from 'phaser';

export interface CombatTarget {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  alive: boolean;
  isStaggered(): boolean;
  getHurtbox(): Phaser.Geom.Rectangle;
  takeDamage(amount: number, knockbackX: number, heavy?: boolean): boolean;
  onParried(): void;
}
