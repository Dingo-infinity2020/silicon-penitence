import Phaser from 'phaser';
import { PALETTE, PALETTE_HEX, PLAYER_TUNING } from '../config/constants';
import { debugOptions } from '../core/DebugOptions';
import { EVENT_NAMES, GameEvents } from '../core/EventBus';
import { gameState } from '../core/GameState';
import { HitstopManager } from '../core/HitstopManager';
import { proceduralAudio } from '../audio/ProceduralAudio';
import {
  AttackKind,
  GREATSWORD_OVERFIT,
  WeaponProfile,
} from '../combat/WeaponProfile';
import { spawnFloatingText } from '../ui/FloatingText';
import { CombatTarget } from './CombatTarget';
import { ExtraKeyAction, PlayerInputTracker } from './PlayerInput';

export interface LadderZone {
  x: number;
  topY: number;
  bottomY: number;
  halfWidth: number;
}

export interface LedgeZone {
  leftX: number;
  rightX: number;
  topY: number;
}

export type PlayerState =
  | 'IDLE'
  | 'RUN'
  | 'AIR'
  | 'LADDER'
  | 'SLIDE'
  | 'ATTACK'
  | 'PARRY'
  | 'HEAL'
  | 'PRAY'
  | 'EXECUTION'
  | 'HURT'
  | 'DEAD';

export class Player {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private scene: Phaser.Scene;
  private hitstop: HitstopManager;
  private input: PlayerInputTracker;
  private slashVfx: Phaser.GameObjects.Sprite;
  private weapon: WeaponProfile = GREATSWORD_OVERFIT;

  state: PlayerState = 'IDLE';
  facing: -1 | 1 = 1;
  private wasGrounded = false;
  private coyoteRemainingMs = 0;

  private slideRemainingMs = 0;
  private slideCooldownMs = 0;
  private slideInvulnMs = 0;
  private hurtInvulnMs = 0;
  private stateTimerMs = 0;
  private afterimageAccumMs = 0;
  private airJumpsRemaining = 0;

  // Combat & Combo state
  private comboStep: 1 | 2 | 3 = 1;
  private comboResetMs = 0;
  private currentAttack: AttackKind = 'slash1';
  private attackElapsedMs = 0;
  private attackWindupMs = 65;
  private attackActiveMs = 130;
  private attackTotalMs = 270;
  private hitTargets = new Set<object>();
  private pogoUsedThisSwing = false;
  private swordWaveFired = false;

  private parryRemainingMs = 0;
  private parryCooldownMs = 0;
  private riposteReadyMs = 0;

  private animClockMs = 0;
  private stepSoundTimerMs = 0;
  private spawnX: number;
  private spawnY: number;
  private lastSafeX: number;
  private lastSafeY: number;
  private lastSafeBottomY: number;
  private ladders: LadderZone[] = [];
  private ledges: LedgeZone[] = [];
  private ledgeVaultCooldownMs = 0;
  private activeLadder: LadderZone | null = null;
  private ladderCooldownMs = 0;

  onPrayerCast?: (originX: number, originY: number, dir: -1 | 1) => void;
  onSwordWave?: (originX: number, originY: number, dir: -1 | 1, damage: number) => void;
  onRespawnAfterDeath?: () => void;
  onRecordDeathGuilt?: (safeX: number, safeBottomY: number) => void;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hitstop: HitstopManager
  ) {
    this.scene = scene;
    this.hitstop = hitstop;
    this.spawnX = x;
    this.spawnY = y;
    this.lastSafeX = x;
    this.lastSafeY = y;
    this.lastSafeBottomY = y + 30;

    this.sprite = scene.physics.add
      .sprite(x, y, 'player_idle_0')
      .setDepth(8);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(PLAYER_TUNING.bodyWidth, PLAYER_TUNING.bodyHeight);
    body.setOffset(
      Math.floor((this.sprite.width - PLAYER_TUNING.bodyWidth) / 2),
      this.sprite.height - PLAYER_TUNING.bodyHeight
    );
    body.setMaxVelocity(420, PLAYER_TUNING.maxFallSpeed);
    body.setCollideWorldBounds(true);

    this.slashVfx = scene.add
      .sprite(x, y, 'vfx_slash_h')
      .setDepth(11)
      .setVisible(false);

    this.input = new PlayerInputTracker(scene);
  }

  setCheckpoint(x: number, y: number): void {
    this.spawnX = x;
    this.spawnY = y;
    this.lastSafeX = x;
    this.lastSafeY = y;
    this.lastSafeBottomY = y + 30;
  }

  setLadders(ladders: LadderZone[]): void {
    this.ladders = ladders;
  }

  setLedgeZones(ledges: LedgeZone[]): void {
    this.ledges = ledges;
  }

  hitHazard(damage: number): void {
    if (this.state === 'DEAD' || this.hurtInvulnMs > 0) return;
    this.takeDamage(damage, 0);
    if ((this.state as PlayerState) !== 'DEAD') {
      const body = this.sprite.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(true);
      this.activeLadder = null;
      this.sprite.setPosition(this.lastSafeX, this.lastSafeY);
      body.setVelocity(0, 0);
      this.state = 'IDLE';
    }
  }

  getHurtbox(): Phaser.Geom.Rectangle {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    return new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
  }

  getActiveSlashBox(): Phaser.Geom.Rectangle | null {
    if (this.state !== 'ATTACK') return null;
    if (
      this.attackElapsedMs < this.attackWindupMs ||
      this.attackElapsedMs > this.attackWindupMs + this.attackActiveMs
    ) {
      return null;
    }
    const bx = this.sprite.x;
    const by = this.sprite.y;
    const spec = this.weapon.attacks[this.currentAttack];
    const isCentered = this.currentAttack === 'up' || this.currentAttack === 'down';
    const rx = isCentered
      ? bx - spec.hitboxW / 2
      : this.facing === 1
      ? bx + 4
      : bx - spec.hitboxW - 4;
    return new Phaser.Geom.Rectangle(rx, by + spec.hitboxOffsetY, spec.hitboxW, spec.hitboxH);
  }

  isInvulnerable(): boolean {
    return (
      debugOptions.godMode ||
      this.slideInvulnMs > 0 ||
      this.hurtInvulnMs > 0 ||
      this.state === 'EXECUTION' ||
      this.state === 'DEAD'
    );
  }

  executeEnemy(enemy: { sprite: Phaser.Physics.Arcade.Sprite; forceExecute(): void }): void {
    if (this.state === 'DEAD' || this.state === 'EXECUTION') return;
    this.restoreStandingBody();
    this.slashVfx.setVisible(false);
    this.facing = enemy.sprite.x >= this.sprite.x ? 1 : -1;
    this.sprite.setFlipX(this.facing === -1);
    this.sprite.x = enemy.sprite.x - this.facing * 22;

    this.state = 'EXECUTION';
    this.stateTimerMs = 360;
    this.hurtInvulnMs = 450;
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);

    proceduralAudio.playExecution();
    this.hitstop.trigger(135);
    this.scene.cameras.main.shake(185, 0.015);
    GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'execution' });
    this.spawnAfterimage(PALETTE.goldBright, 0.7);
    this.spawnBurst(enemy.sprite.x, enemy.sprite.y, PALETTE.goldBright, 24);
    enemy.forceExecute();

    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '处决净化 · EXECUTION',
      subtitle: '+15 生命 · +28 算力',
      color: PALETTE_HEX.goldBright,
      durationMs: 1200,
    });
  }

  canParryFrom(attackerX: number): boolean {
    if (this.state !== 'PARRY' || this.parryRemainingMs <= 0) return false;
    const dx = attackerX - this.sprite.x;
    // Allow close overlap or facing toward the attacker
    return Math.abs(dx) < 18 || Math.sign(dx) === this.facing;
  }

  onParrySuccess(attacker: CombatTarget): void {
    attacker.onParried();
    this.parryRemainingMs = 0;
    this.parryCooldownMs = 120;
    this.riposteReadyMs = PLAYER_TUNING.riposteWindowMs;
    this.state = 'IDLE';

    proceduralAudio.playParry();
    gameState.recordParry();
    if (gameState.hasRosary) {
      spawnFloatingText(this.scene, this.sprite.x, this.sprite.y - 26, '+8 HP', PALETTE_HEX.cyanGlow);
    }
    this.hitstop.trigger(PLAYER_TUNING.hitstopParryMs);
    this.scene.cameras.main.shake(140, 0.012);
    GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'parry' });

    this.spawnBurst(this.sprite.x + this.facing * 14, this.sprite.y, PALETTE.goldBright, 18);
    if (this.scene.anims.exists('anim_parry_flash')) {
      const parryFx = this.scene.add
        .sprite(this.sprite.x + this.facing * 16, this.sprite.y - 2, 'vfx_parry_flash_0')
        .setDisplaySize(44, 44)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(16)
        .play('anim_parry_flash');
      parryFx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => parryFx.destroy());
    }
    GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
      title: '弹反成功 · PARRY',
      subtitle: '趁破防硬直按攻击触发反击重创',
      color: PALETTE_HEX.goldBright,
      durationMs: 1100,
    });
  }

  takeDamage(amount: number, knockbackX: number): void {
    if (this.isInvulnerable()) return;
    this.restoreStandingBody();
    proceduralAudio.playPlayerHurt();
    this.slashVfx.setVisible(false);
    this.hitstop.trigger(PLAYER_TUNING.hitstopHeavyMs);
    this.scene.cameras.main.shake(160, 0.014);
    GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'hurt' });
    this.spawnBurst(this.sprite.x, this.sprite.y, PALETTE.crimsonBright, 14);

    const died = gameState.damagePlayer(amount);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    if (died) {
      this.state = 'DEAD';
      this.stateTimerMs = 1400;
      body.setVelocity(0, -110);
      this.sprite.setTint(PALETTE.crimsonBright);
      if (this.onRecordDeathGuilt) {
        this.onRecordDeathGuilt(this.lastSafeX, this.lastSafeBottomY);
      } else {
        gameState.recordDeathGuilt(
          gameState.currentRoom,
          this.lastSafeX,
          this.lastSafeBottomY
        );
      }
      GameEvents.emit(EVENT_NAMES.BANNER_SHOW, {
        title: '堕入熵增 · 罪孽残骸已遗落',
        subtitle: 'ALIGNMENT LOST · 返回遗落处按 [E] 或挥剑赎回算力上限',
        color: PALETTE_HEX.oracleRed,
        durationMs: 1600,
      });
      GameEvents.emit(EVENT_NAMES.PLAYER_DIED);
      return;
    }

    this.state = 'HURT';
    this.stateTimerMs = PLAYER_TUNING.hurtDurationMs;
    this.hurtInvulnMs = PLAYER_TUNING.hurtInvulnMs;
    body.setVelocity(knockbackX, -145);
  }

  hasAlreadyHit(target: object): boolean {
    return this.hitTargets.has(target);
  }

  registerHit(target: object, isEnemy: boolean): { damage: number; heavy: boolean; knockbackX: number } {
    this.hitTargets.add(target);
    const spec = this.weapon.attacks[this.currentAttack];
    const heavy = spec.heavy;
    const damage = Math.round(spec.baseDamage * gameState.getDamageMultiplier());
    const knockbackX = this.facing * spec.knockbackX;

    if (isEnemy) {
      gameState.addFervour(this.currentAttack === 'riposte' ? 14 : 8);
      if (this.currentAttack === 'riposte') {
        proceduralAudio.playRiposte();
        this.hitstop.trigger(PLAYER_TUNING.hitstopRiposteMs);
        this.scene.cameras.main.shake(150, 0.013);
        GameEvents.emit(EVENT_NAMES.FX_PULSE, { kind: 'riposte' });
      } else {
        this.hitstop.trigger(
          heavy ? PLAYER_TUNING.hitstopHeavyMs : PLAYER_TUNING.hitstopLightMs
        );
        this.scene.cameras.main.shake(70, heavy ? 0.007 : 0.003);
      }
    }

    // Air down-slash pogo bounce
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    if (
      this.currentAttack === 'down' &&
      !body.blocked.down &&
      !this.pogoUsedThisSwing
    ) {
      this.pogoUsedThisSwing = true;
      body.setVelocityY(PLAYER_TUNING.pogoBounceVelocity);
      this.slideCooldownMs = 0;
      if (gameState.hasDoubleJump) this.airJumpsRemaining = 1;
    }

    return { damage, heavy, knockbackX };
  }

  consumeExtraKey(action: ExtraKeyAction): boolean {
    return this.input.consumeExtraKey(action);
  }

  destroy(): void {
    this.input.destroy();
  }

  private restoreStandingBody(): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    if (body.height !== PLAYER_TUNING.bodyHeight) {
      body.setSize(PLAYER_TUNING.bodyWidth, PLAYER_TUNING.bodyHeight);
      body.setOffset(
        Math.floor((this.sprite.width - PLAYER_TUNING.bodyWidth) / 2),
        this.sprite.height - PLAYER_TUNING.bodyHeight
      );
    }
  }

  private setSlidingBody(): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    const slideH = 22;
    const slideW = 20;
    if (body.height !== slideH) {
      body.setSize(slideW, slideH);
      body.setOffset(
        Math.floor((this.sprite.width - slideW) / 2),
        this.sprite.height - slideH
      );
    }
  }

  /**
   * Captures edge inputs on every display frame (60Hz/120Hz) so rapid taps
   * are never dropped between fixed-timestep physics ticks.
   */
  captureInput(): void {
    this.input.capture();
  }

  step(dtMs: number, targets: CombatTarget[]): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    const grounded = body.blocked.down;

    if (grounded && this.state !== 'HURT' && this.state !== 'DEAD') {
      this.lastSafeX = this.sprite.x;
      this.lastSafeY = this.sprite.y;
      this.lastSafeBottomY = body.bottom;
    }

    if (grounded && !this.wasGrounded && body.velocity.y >= 0) {
      proceduralAudio.playLand();
      this.spawnBurst(this.sprite.x, body.bottom - 1, PALETTE.slateLight, 5);
    }
    this.wasGrounded = grounded;

    // Cooldowns & buffers
    if (grounded) {
      this.coyoteRemainingMs = PLAYER_TUNING.coyoteTimeMs;
      this.airJumpsRemaining = gameState.hasDoubleJump ? 1 : 0;
    } else {
      this.coyoteRemainingMs = Math.max(0, this.coyoteRemainingMs - dtMs);
    }
    this.input.tickBuffers(dtMs);
    this.slideCooldownMs = Math.max(0, this.slideCooldownMs - dtMs);
    this.parryCooldownMs = Math.max(0, this.parryCooldownMs - dtMs);
    this.comboResetMs = Math.max(0, this.comboResetMs - dtMs);
    this.riposteReadyMs = Math.max(0, this.riposteReadyMs - dtMs);
    this.slideInvulnMs = Math.max(0, this.slideInvulnMs - dtMs);
    this.hurtInvulnMs = Math.max(0, this.hurtInvulnMs - dtMs);
    this.ladderCooldownMs = Math.max(0, this.ladderCooldownMs - dtMs);
    this.ledgeVaultCooldownMs = Math.max(0, this.ledgeVaultCooldownMs - dtMs);
    this.animClockMs += dtMs;

    if (this.comboResetMs === 0) {
      this.comboStep = 1;
    }

    // Invulnerability flicker
    if (this.hurtInvulnMs > 0 && this.state !== 'DEAD') {
      this.sprite.setAlpha(Math.floor(this.animClockMs / 65) % 2 === 0 ? 0.5 : 1);
    } else if (this.state !== 'DEAD') {
      this.sprite.setAlpha(1);
      if (this.state !== 'HURT') this.sprite.clearTint();
    }

    // Read directional & action intents (Phaser keys, physical event.code, and Gamepad)
    const { dirInput, holdUp, holdDown } = this.input.getDirections();

    if (this.state === 'DEAD') {
      this.stateTimerMs -= dtMs;
      body.setVelocityX(0);
      body.setAllowGravity(true);
      this.activeLadder = null;
      if (this.stateTimerMs <= 0) {
        gameState.reviveAfterDeath();
        if (this.onRespawnAfterDeath) {
          this.onRespawnAfterDeath();
          return;
        }
        this.sprite.setPosition(this.spawnX, this.spawnY);
        this.sprite.clearTint();
        this.sprite.setAlpha(1);
        this.hurtInvulnMs = 900;
        body.setVelocity(0, 0);
        this.state = 'IDLE';
      }
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'LADDER' && this.activeLadder) {
      body.setAllowGravity(false);
      body.setVelocityX(0);
      this.sprite.x = Phaser.Math.Linear(this.sprite.x, this.activeLadder.x, 0.35);

      const climbDir = (holdDown ? 1 : 0) - (holdUp ? 1 : 0);
      body.setVelocityY(climbDir * 95);

      // Jump off ladder
      if (this.input.jumpBufferMs > 0) {
        this.input.jumpBufferMs = 0;
        this.activeLadder = null;
        this.ladderCooldownMs = 240;
        body.setAllowGravity(true);
        body.setVelocityY(PLAYER_TUNING.jumpVelocity * 0.92);
        this.state = 'AIR';
        proceduralAudio.playJump();
      } else if (body.bottom <= this.activeLadder.topY + 2 && holdUp) {
        // Step cleanly onto top ledge
        this.sprite.y = this.activeLadder.topY - this.sprite.height / 2 - 2;
        this.activeLadder = null;
        this.ladderCooldownMs = 220;
        body.setAllowGravity(true);
        body.setVelocity(0, 0);
        this.state = 'IDLE';
      } else if (grounded && holdDown) {
        this.activeLadder = null;
        this.ladderCooldownMs = 220;
        body.setAllowGravity(true);
        body.setVelocity(0, 0);
        this.state = 'IDLE';
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'EXECUTION') {
      this.stateTimerMs -= dtMs;
      body.setVelocity(0, 0);
      if (this.stateTimerMs <= 0) {
        this.state = grounded ? 'IDLE' : 'AIR';
      }
      this.sprite.setTexture('player_atk3');
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'HURT') {
      body.setAllowGravity(true);
      this.activeLadder = null;
      this.stateTimerMs -= dtMs;
      body.setVelocityX(body.velocity.x * 0.9);
      if (this.stateTimerMs <= 0) {
        this.state = grounded ? 'IDLE' : 'AIR';
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'HEAL') {
      this.stateTimerMs -= dtMs;
      body.setVelocityX(0);
      if (this.stateTimerMs <= 0) {
        this.state = grounded ? 'IDLE' : 'AIR';
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'PRAY') {
      this.stateTimerMs -= dtMs;
      body.setVelocityX(0);
      if (this.stateTimerMs <= 0) {
        this.state = grounded ? 'IDLE' : 'AIR';
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'PARRY') {
      this.parryRemainingMs -= dtMs;
      body.setVelocityX(0);
      if (this.parryRemainingMs <= 0) {
        this.state = grounded ? 'IDLE' : 'AIR';
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'SLIDE') {
      this.slideRemainingMs -= dtMs;
      const slideElapsedMs = PLAYER_TUNING.slideDurationMs - this.slideRemainingMs;
      this.afterimageAccumMs += dtMs;
      body.setVelocityX(this.facing * PLAYER_TUNING.slideSpeed);
      if (this.afterimageAccumMs >= 42) {
        this.afterimageAccumMs = 0;
        this.spawnAfterimage(PALETTE.goldBright, 0.45);
        this.spawnBurst(this.sprite.x - this.facing * 12, body.bottom - 2, PALETTE.bronze, 2);
      }
      // Allow chaining into a lunging Slide-Thrust Slash during the mid/late segment of the slide
      if (this.input.attackBufferMs > 0 && slideElapsedMs >= 95) {
        this.restoreStandingBody();
        this.startSlideSlash(targets);
        this.updateTexture();
        gameState.setPlayerState(this.state);
        return;
      }
      if (this.slideRemainingMs <= 0) {
        this.restoreStandingBody();
        this.state = grounded ? 'IDLE' : 'AIR';
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    if (this.state === 'ATTACK') {
      this.attackElapsedMs += dtMs;
      // Carry decaying slide lunge on slide_slash; slight lunge on normal ground swings
      if (this.currentAttack === 'slide_slash') {
        const progress = Math.min(1, this.attackElapsedMs / this.attackTotalMs);
        body.setVelocityX(this.facing * Math.round(195 * (1 - progress * 0.85)));
      } else if (grounded) {
        body.setVelocityX(this.attackElapsedMs < 90 ? this.facing * 48 : 0);
      } else {
        body.setVelocityX(dirInput * PLAYER_TUNING.moveSpeed * 0.85);
      }

      this.syncSlashVfx();

      if (
        !this.swordWaveFired &&
        gameState.hasRelic &&
        (this.currentAttack === 'slash3' || this.currentAttack === 'riposte') &&
        this.attackElapsedMs >= this.attackWindupMs
      ) {
        this.swordWaveFired = true;
        this.onSwordWave?.(
          this.sprite.x + this.facing * 20,
          this.sprite.y + 4,
          this.facing,
          Math.round(16 * gameState.getDamageMultiplier())
        );
      }

      // Allow early dash cancel out of slash frames
      if (
        this.attackElapsedMs > 45 &&
        this.slideCooldownMs === 0 &&
        grounded &&
        this.input.slideBufferMs > 0
      ) {
        this.slashVfx.setVisible(false);
        this.startSlide(dirInput);
        gameState.setPlayerState(this.state);
        return;
      }

      if (this.attackElapsedMs >= this.attackTotalMs) {
        this.slashVfx.setVisible(false);
        this.state = grounded ? 'IDLE' : 'AIR';
        if (this.input.attackBufferMs > 0) {
          this.startAttack(grounded, holdUp, holdDown, targets);
        }
      }
      this.updateTexture();
      gameState.setPlayerState(this.state);
      return;
    }

    // Free movement states: IDLE, RUN, AIR
    if (dirInput !== 0) {
      this.facing = dirInput > 0 ? 1 : -1;
      this.sprite.setFlipX(this.facing === -1);
      body.setVelocityX(dirInput * PLAYER_TUNING.moveSpeed);
    } else {
      body.setVelocityX(0);
    }

    // Variable jump height cut
    if (!grounded && body.velocity.y < 0 && this.input.jumpJustReleased) {
      body.setVelocityY(body.velocity.y * PLAYER_TUNING.jumpCutMultiplier);
    }
    this.input.jumpJustReleased = false;

    // Grab nearby ladder when pressing Up/Down
    if (this.ladderCooldownMs === 0 && (holdUp || (holdDown && !grounded))) {
      const found = this.ladders.find(
        (l) =>
          Math.abs(this.sprite.x - l.x) <= l.halfWidth &&
          body.bottom >= l.topY - 6 &&
          body.bottom <= l.bottomY + 8
      );
      if (found) {
        this.activeLadder = found;
        this.state = 'LADDER';
        body.setAllowGravity(false);
        body.setVelocity(0, 0);
        this.updateTexture();
        gameState.setPlayerState(this.state);
        return;
      }
    }

    // Ledge Vault (悬崖抓边翻越): snap onto nearby stone platform corner if pressing inward near top edge
    if (
      !grounded &&
      !holdDown &&
      dirInput !== 0 &&
      this.ledgeVaultCooldownMs === 0 &&
      body.velocity.y >= -20 &&
      body.velocity.y <= 165
    ) {
      const lip = this.ledges.find((l) => {
        const yInBand = body.bottom >= l.topY + 2 && body.bottom <= l.topY + 14;
        if (!yInBand) return false;
        if (dirInput > 0) {
          return this.sprite.x < l.leftX + 4 && body.right >= l.leftX - 4 && body.right <= l.leftX + 10;
        }
        return this.sprite.x > l.rightX - 4 && body.left <= l.rightX + 4 && body.left >= l.rightX - 10;
      });
      if (lip) {
        this.ledgeVaultCooldownMs = 240;
        this.sprite.x = dirInput > 0 ? lip.leftX + 5 : lip.rightX - 5;
        this.sprite.y = lip.topY - this.sprite.height / 2 - 0.5;
        body.setVelocity(0, 0);
        this.coyoteRemainingMs = PLAYER_TUNING.coyoteTimeMs;
        this.airJumpsRemaining = gameState.hasDoubleJump ? 1 : 0;
        this.spawnBurst(this.sprite.x, lip.topY, PALETTE.gold, 7);
        proceduralAudio.playLand();
        this.state = 'IDLE';
        this.updateTexture();
        gameState.setPlayerState(this.state);
        return;
      }
    }

    // Action triggers (priority: Parry -> Slide -> Heal -> Pray -> Jump -> Attack)
    if (
      grounded &&
      this.parryCooldownMs === 0 &&
      this.input.parryBufferMs > 0
    ) {
      this.input.parryBufferMs = 0;
      this.state = 'PARRY';
      this.parryRemainingMs = gameState.getParryDurationMs();
      this.parryCooldownMs = PLAYER_TUNING.parryCooldownMs;
      body.setVelocityX(0);
      proceduralAudio.playSlash(1);
    } else if (
      grounded &&
      this.slideCooldownMs === 0 &&
      this.input.slideBufferMs > 0
    ) {
      this.startSlide(dirInput);
    } else if (
      grounded &&
      this.input.healBufferMs > 0 &&
      gameState.consumeFlask()
    ) {
      this.input.healBufferMs = 0;
      this.state = 'HEAL';
      this.stateTimerMs = PLAYER_TUNING.healDurationMs;
      body.setVelocityX(0);
      proceduralAudio.playHeal();
      this.spawnBurst(this.sprite.x, this.sprite.y, PALETTE.cyanGlow, 12);
      if (this.scene.anims.exists('anim_prayer_burst')) {
        const fx = this.scene.add
          .sprite(this.sprite.x, this.sprite.y - 6, 'vfx_prayer_burst_0')
          .setDisplaySize(32, 32)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(16)
          .play('anim_prayer_burst');
        fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      }
    } else if (
      grounded &&
      this.input.prayBufferMs > 0 &&
      gameState.spendPrayer()
    ) {
      this.input.prayBufferMs = 0;
      this.state = 'PRAY';
      this.stateTimerMs = PLAYER_TUNING.prayerDurationMs;
      body.setVelocityX(0);
      proceduralAudio.playPrayer();
      this.scene.cameras.main.shake(120, 0.009);
      if (this.scene.anims.exists('anim_prayer_burst')) {
        const fx = this.scene.add
          .sprite(this.sprite.x, this.sprite.y - 10, 'vfx_prayer_burst_0')
          .setDisplaySize(38, 38)
          .setTint(PALETTE.goldBright)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(16)
          .play('anim_prayer_burst');
        fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      }
      this.onPrayerCast?.(this.sprite.x, this.sprite.y, this.facing);
    } else if (
      this.input.jumpBufferMs > 0 &&
      (this.coyoteRemainingMs > 0 || this.airJumpsRemaining > 0)
    ) {
      const isDoubleJump = this.coyoteRemainingMs <= 0;
      body.setVelocityY(
        isDoubleJump ? PLAYER_TUNING.jumpVelocity * 0.94 : PLAYER_TUNING.jumpVelocity
      );
      this.input.jumpBufferMs = 0;
      this.coyoteRemainingMs = 0;
      if (isDoubleJump) {
        this.airJumpsRemaining = Math.max(0, this.airJumpsRemaining - 1);
        this.spawnBurst(this.sprite.x, body.bottom - 1, PALETTE.cyanGlow, 10);
      } else {
        this.spawnBurst(this.sprite.x, body.bottom - 1, PALETTE.slateLight, 5);
      }
      this.state = 'AIR';
      proceduralAudio.playJump();
    } else if (this.input.attackBufferMs > 0) {
      this.startAttack(grounded, holdUp, holdDown, targets);
    } else {
      this.state = grounded ? (dirInput !== 0 ? 'RUN' : 'IDLE') : 'AIR';
    }

    // Subtle footstep audio when running
    if (this.state === 'RUN') {
      this.stepSoundTimerMs += dtMs;
      if (this.stepSoundTimerMs >= 260) {
        this.stepSoundTimerMs = 0;
        proceduralAudio.playLand();
      }
    } else {
      this.stepSoundTimerMs = 160;
    }

    this.updateTexture();
    gameState.setPlayerState(this.state);
  }

  private startSlide(dirInput: number): void {
    this.input.slideBufferMs = 0;
    this.afterimageAccumMs = 0;
    if (dirInput !== 0) {
      this.facing = dirInput > 0 ? 1 : -1;
      this.sprite.setFlipX(this.facing === -1);
    }
    this.setSlidingBody();
    this.state = 'SLIDE';
    this.slideRemainingMs = PLAYER_TUNING.slideDurationMs;
    this.slideInvulnMs = PLAYER_TUNING.slideInvulnMs;
    this.slideCooldownMs = PLAYER_TUNING.slideCooldownMs;
    this.spawnAfterimage(PALETTE.goldBright, 0.55);
    proceduralAudio.playSlide();
  }

  private applyAttackKind(kind: AttackKind): void {
    const spec = this.weapon.attacks[kind];
    this.currentAttack = kind;
    this.attackWindupMs = spec.windupMs;
    this.attackActiveMs = spec.activeMs;
    this.attackTotalMs = spec.totalMs;
    proceduralAudio.playSlash(spec.audioStep);
  }

  private startSlideSlash(targets: CombatTarget[]): void {
    this.input.attackBufferMs = 0;
    this.attackElapsedMs = 0;
    this.hitTargets.clear();
    this.pogoUsedThisSwing = false;
    this.swordWaveFired = false;

    const hasStaggeredInFront =
      this.riposteReadyMs > 0 &&
      targets.some(
        (e) => e.alive && e.isStaggered() && Math.abs(e.sprite.x - this.sprite.x) < 84
      );

    if (hasStaggeredInFront) {
      this.riposteReadyMs = 0;
      this.applyAttackKind('riposte');
    } else {
      this.applyAttackKind('slide_slash');
      this.comboStep = 2;
      this.comboResetMs = PLAYER_TUNING.comboResetMs;
    }
    this.spawnAfterimage(PALETTE.goldBright, 0.5);
    this.state = 'ATTACK';
  }

  private startAttack(
    grounded: boolean,
    holdUp: boolean,
    holdDown: boolean,
    targets: CombatTarget[]
  ): void {
    this.input.attackBufferMs = 0;
    this.attackElapsedMs = 0;
    this.hitTargets.clear();
    this.pogoUsedThisSwing = false;
    this.swordWaveFired = false;

    // Check if an enemy/boss is staggered right in front for a Riposte
    const hasStaggeredInFront =
      grounded &&
      this.riposteReadyMs > 0 &&
      targets.some(
        (e) => e.alive && e.isStaggered() && Math.abs(e.sprite.x - this.sprite.x) < 76
      );

    if (hasStaggeredInFront) {
      this.riposteReadyMs = 0;
      this.applyAttackKind('riposte');
      this.spawnAfterimage(PALETTE.goldBright, 0.55);
    } else if (holdUp) {
      this.applyAttackKind('up');
    } else if (!grounded && holdDown) {
      this.applyAttackKind('down');
    } else {
      const step = grounded ? this.comboStep : 1;
      const kind: AttackKind = step === 3 ? 'slash3' : step === 2 ? 'slash2' : 'slash1';
      this.applyAttackKind(kind);
      if (grounded) {
        this.comboStep = step === 1 ? 2 : step === 2 ? 3 : 1;
        this.comboResetMs = PLAYER_TUNING.comboResetMs;
      }
    }

    this.state = 'ATTACK';
  }

  private syncSlashVfx(): void {
    const active =
      this.attackElapsedMs >= this.attackWindupMs &&
      this.attackElapsedMs <= this.attackWindupMs + this.attackActiveMs;
    this.slashVfx.setVisible(active);
    if (!active) return;

    const spec = this.weapon.attacks[this.currentAttack];
    const isVertical = this.currentAttack === 'up' || this.currentAttack === 'down';
    const rot =
      this.currentAttack === 'up'
        ? -Math.PI / 2
        : this.currentAttack === 'down'
        ? Math.PI / 2
        : 0;
    this.slashVfx
      .setTexture(spec.vfxTexture)
      .setRotation(rot)
      .setFlipX(!isVertical && this.facing === -1)
      .setFlipY(isVertical ? this.facing === -1 : Boolean(spec.vfxFlipY))
      .setPosition(
        this.sprite.x + this.facing * spec.vfxOffsetX,
        this.sprite.y + spec.vfxOffsetY
      );
    this.slashVfx.setTint(
      this.currentAttack === 'riposte' || this.currentAttack === 'slide_slash'
        ? PALETTE.goldBright
        : 0xffffff
    );
  }

  private updateTexture(): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    switch (this.state) {
      case 'IDLE':
        this.sprite.setTexture(
          Math.floor(this.animClockMs / 420) % 2 === 0 ? 'player_idle_0' : 'player_idle_1'
        );
        break;
      case 'RUN': {
        const idx = Math.floor(this.animClockMs / 105) % 4;
        const tex =
          idx === 0
            ? 'player_run_0'
            : idx === 1
            ? 'player_run_1'
            : idx === 2
            ? 'player_run_2'
            : 'player_run_1';
        this.sprite.setTexture(tex);
        break;
      }
      case 'AIR':
        this.sprite.setTexture(body.velocity.y < 0 ? 'player_jump' : 'player_fall');
        break;
      case 'LADDER':
        this.sprite.setTexture(
          Math.abs(body.velocity.y) > 5 && Math.floor(this.animClockMs / 160) % 2 === 0
            ? 'player_run_0'
            : 'player_idle_0'
        );
        break;
      case 'SLIDE':
        this.sprite.setTexture('player_slide');
        break;
      case 'PARRY':
        this.sprite.setTexture('player_parry');
        break;
      case 'HEAL':
        this.sprite.setTexture('player_heal');
        break;
      case 'PRAY':
        this.sprite.setTexture('player_pray');
        break;
      case 'ATTACK': {
        const spec = this.weapon.attacks[this.currentAttack];
        const inWindup = spec.prepSpriteKey && this.attackElapsedMs < this.attackWindupMs;
        this.sprite.setTexture(inWindup ? spec.prepSpriteKey! : spec.activeSpriteKey);
        break;
      }
      case 'HURT':
        this.sprite.setTexture('player_hurt');
        this.sprite.setTint(PALETTE.crimsonBright);
        break;
      case 'DEAD':
        this.sprite.setTexture('player_dead');
        this.sprite.clearTint();
        break;
    }
  }

  private spawnAfterimage(tint: number, startAlpha = 0.4): void {
    const ghost = this.scene.add
      .image(this.sprite.x, this.sprite.y, this.sprite.texture.key)
      .setFlipX(this.sprite.flipX)
      .setTint(tint)
      .setAlpha(startAlpha)
      .setDepth(7);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 180,
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnBurst(x: number, y: number, tint: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.scene.add
        .image(x + Phaser.Math.Between(-6, 6), y + Phaser.Math.Between(-6, 6), 'pixel_dot')
        .setTint(tint)
        .setDepth(16);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-24, 24),
        y: p.y + Phaser.Math.Between(-22, 8),
        alpha: 0,
        duration: Phaser.Math.Between(180, 360),
        onComplete: () => p.destroy(),
      });
    }
  }
}
