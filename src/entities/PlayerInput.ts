import Phaser from 'phaser';
import { PLAYER_TUNING } from '../config/constants';

export type ExtraKeyAction = 'interact' | 'debug' | 'mute' | 'beacon';

interface KeyMap {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  a: Phaser.Input.Keyboard.Key;
  d: Phaser.Input.Keyboard.Key;
  w: Phaser.Input.Keyboard.Key;
  s: Phaser.Input.Keyboard.Key;
  jumpSpace: Phaser.Input.Keyboard.Key;
  jumpK: Phaser.Input.Keyboard.Key;
  jumpZ: Phaser.Input.Keyboard.Key;
  atkJ: Phaser.Input.Keyboard.Key;
  atkX: Phaser.Input.Keyboard.Key;
  parryL: Phaser.Input.Keyboard.Key;
  parryC: Phaser.Input.Keyboard.Key;
  slideShift: Phaser.Input.Keyboard.Key;
  slideU: Phaser.Input.Keyboard.Key;
  slideV: Phaser.Input.Keyboard.Key;
  healQ: Phaser.Input.Keyboard.Key;
  healH: Phaser.Input.Keyboard.Key;
  prayI: Phaser.Input.Keyboard.Key;
  prayR: Phaser.Input.Keyboard.Key;
}

/**
 * Unified keyboard, macOS IME-safe event.code, and standard Gamepad input buffer.
 * Automatically ignores events & clears stuck keys while the scene is paused.
 */
export class PlayerInputTracker {
  private keys: KeyMap;
  private physicalKeysDown = new Set<string>();
  private extraKeyQueue: Record<ExtraKeyAction, boolean> = {
    interact: false,
    debug: false,
    mute: false,
    beacon: false,
  };
  private prevPadButtons: boolean[] = [];
  private cleanupListeners: () => void;

  jumpBufferMs = 0;
  attackBufferMs = 0;
  slideBufferMs = 0;
  parryBufferMs = 0;
  healBufferMs = 0;
  prayBufferMs = 0;
  jumpJustReleased = false;
  padMoveDir = 0;
  padVerticalDir = 0;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    this.keys = {
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      jumpSpace: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      jumpK: kb.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      jumpZ: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
      atkJ: kb.addKey(Phaser.Input.Keyboard.KeyCodes.J),
      atkX: kb.addKey(Phaser.Input.Keyboard.KeyCodes.X),
      parryL: kb.addKey(Phaser.Input.Keyboard.KeyCodes.L),
      parryC: kb.addKey(Phaser.Input.Keyboard.KeyCodes.C),
      slideShift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      slideU: kb.addKey(Phaser.Input.Keyboard.KeyCodes.U),
      slideV: kb.addKey(Phaser.Input.Keyboard.KeyCodes.V),
      healQ: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      healH: kb.addKey(Phaser.Input.Keyboard.KeyCodes.H),
      prayI: kb.addKey(Phaser.Input.Keyboard.KeyCodes.I),
      prayR: kb.addKey(Phaser.Input.Keyboard.KeyCodes.R),
    };

    const isSceneSuspended = () =>
      !scene.scene.isActive(scene.scene.key) || scene.scene.isPaused(scene.scene.key);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isSceneSuspended()) return;
      if (!e.metaKey && !e.ctrlKey) {
        if (
          e.code === 'Space' ||
          e.code === 'F1' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight'
        ) {
          e.preventDefault();
        }
      }
      this.physicalKeysDown.add(e.code);
      if (e.repeat) return;
      switch (e.code) {
        case 'Space':
        case 'KeyK':
        case 'KeyZ':
          this.jumpBufferMs = PLAYER_TUNING.jumpBufferMs;
          break;
        case 'KeyJ':
        case 'KeyX':
          this.attackBufferMs = PLAYER_TUNING.attackBufferMs;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyU':
        case 'KeyV':
          this.slideBufferMs = 155;
          break;
        case 'KeyL':
        case 'KeyC':
          this.parryBufferMs = 120;
          break;
        case 'KeyQ':
        case 'KeyH':
          this.healBufferMs = 120;
          break;
        case 'KeyI':
        case 'KeyR':
          this.prayBufferMs = 120;
          break;
        case 'KeyE':
          this.extraKeyQueue.interact = true;
          break;
        case 'F1':
          this.extraKeyQueue.debug = true;
          break;
        case 'KeyM':
          this.extraKeyQueue.mute = true;
          break;
        case 'KeyF':
          this.extraKeyQueue.beacon = true;
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.physicalKeysDown.delete(e.code);
      if (isSceneSuspended()) return;
      if (e.code === 'Space' || e.code === 'KeyK' || e.code === 'KeyZ') {
        this.jumpJustReleased = true;
      }
    };
    const clearAll = () => {
      this.physicalKeysDown.clear();
      this.jumpBufferMs = 0;
      this.attackBufferMs = 0;
      this.slideBufferMs = 0;
      this.parryBufferMs = 0;
      this.healBufferMs = 0;
      this.prayBufferMs = 0;
      this.extraKeyQueue.interact = false;
      this.extraKeyQueue.debug = false;
      this.extraKeyQueue.mute = false;
      this.extraKeyQueue.beacon = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAll);
    scene.events.on('pause', clearAll);
    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAll);
      scene.events.off('pause', clearAll);
    };
    scene.events.once('shutdown', this.cleanupListeners);
  }

  capture(): void {
    if (this.justPressed(this.keys.jumpSpace, this.keys.jumpK, this.keys.jumpZ)) {
      this.jumpBufferMs = PLAYER_TUNING.jumpBufferMs;
    }
    if (this.justReleased(this.keys.jumpSpace, this.keys.jumpK, this.keys.jumpZ)) {
      this.jumpJustReleased = true;
    }
    if (this.justPressed(this.keys.atkJ, this.keys.atkX)) {
      this.attackBufferMs = PLAYER_TUNING.attackBufferMs;
    }
    if (this.justPressed(this.keys.slideShift, this.keys.slideU, this.keys.slideV)) {
      this.slideBufferMs = 155;
    }
    if (this.justPressed(this.keys.parryL, this.keys.parryC)) {
      this.parryBufferMs = 120;
    }
    if (this.justPressed(this.keys.healQ, this.keys.healH)) {
      this.healBufferMs = 120;
    }
    if (this.justPressed(this.keys.prayI, this.keys.prayR)) {
      this.prayBufferMs = 120;
    }
    this.pollGamepad();
  }

  tickBuffers(dtMs: number): void {
    this.jumpBufferMs = Math.max(0, this.jumpBufferMs - dtMs);
    this.attackBufferMs = Math.max(0, this.attackBufferMs - dtMs);
    this.slideBufferMs = Math.max(0, this.slideBufferMs - dtMs);
    this.parryBufferMs = Math.max(0, this.parryBufferMs - dtMs);
    this.healBufferMs = Math.max(0, this.healBufferMs - dtMs);
    this.prayBufferMs = Math.max(0, this.prayBufferMs - dtMs);
  }

  getDirections(): { dirInput: number; holdUp: boolean; holdDown: boolean } {
    const moveLeft =
      this.isDown(this.keys.left, this.keys.a) ||
      this.isCodeDown('ArrowLeft', 'KeyA') ||
      this.padMoveDir === -1;
    const moveRight =
      this.isDown(this.keys.right, this.keys.d) ||
      this.isCodeDown('ArrowRight', 'KeyD') ||
      this.padMoveDir === 1;
    const holdUp =
      this.isDown(this.keys.up, this.keys.w) ||
      this.isCodeDown('ArrowUp', 'KeyW') ||
      this.padVerticalDir === -1;
    const holdDown =
      this.isDown(this.keys.down, this.keys.s) ||
      this.isCodeDown('ArrowDown', 'KeyS') ||
      this.padVerticalDir === 1;
    return {
      dirInput: (moveRight ? 1 : 0) - (moveLeft ? 1 : 0),
      holdUp,
      holdDown,
    };
  }

  consumeExtraKey(action: ExtraKeyAction): boolean {
    const val = this.extraKeyQueue[action];
    this.extraKeyQueue[action] = false;
    return val;
  }

  destroy(): void {
    this.cleanupListeners();
  }

  private pollGamepad(): void {
    this.padMoveDir = 0;
    this.padVerticalDir = 0;
    const pads = navigator.getGamepads?.();
    const pad = pads?.[0];
    if (!pad) {
      this.prevPadButtons = [];
      return;
    }

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    if (ax < -0.35 || pad.buttons[14]?.pressed) this.padMoveDir = -1;
    else if (ax > 0.35 || pad.buttons[15]?.pressed) this.padMoveDir = 1;

    if (ay < -0.45 || pad.buttons[12]?.pressed) this.padVerticalDir = -1;
    else if (ay > 0.45 || pad.buttons[13]?.pressed) this.padVerticalDir = 1;

    const justPad = (idx: number) =>
      Boolean(pad.buttons[idx]?.pressed && !this.prevPadButtons[idx]);
    const justRelPad = (idx: number) =>
      Boolean(!pad.buttons[idx]?.pressed && this.prevPadButtons[idx]);

    if (justPad(0)) this.jumpBufferMs = PLAYER_TUNING.jumpBufferMs;
    if (justRelPad(0)) this.jumpJustReleased = true;
    if (justPad(2)) this.attackBufferMs = PLAYER_TUNING.attackBufferMs;
    if (justPad(1)) this.slideBufferMs = 155;
    if (justPad(3) || justPad(4)) this.parryBufferMs = 120;
    if (justPad(5)) this.healBufferMs = 120;
    if (justPad(6) || justPad(7)) this.prayBufferMs = 120;
    if (justPad(9) || justPad(12)) this.extraKeyQueue.interact = true;

    this.prevPadButtons = pad.buttons.map((b) => b.pressed);
  }

  private isDown(a: Phaser.Input.Keyboard.Key, b?: Phaser.Input.Keyboard.Key, c?: Phaser.Input.Keyboard.Key): boolean {
    return a.isDown || Boolean(b?.isDown) || Boolean(c?.isDown);
  }

  private justPressed(a: Phaser.Input.Keyboard.Key, b?: Phaser.Input.Keyboard.Key, c?: Phaser.Input.Keyboard.Key): boolean {
    return (
      Phaser.Input.Keyboard.JustDown(a) ||
      (b ? Phaser.Input.Keyboard.JustDown(b) : false) ||
      (c ? Phaser.Input.Keyboard.JustDown(c) : false)
    );
  }

  private justReleased(a: Phaser.Input.Keyboard.Key, b?: Phaser.Input.Keyboard.Key, c?: Phaser.Input.Keyboard.Key): boolean {
    return (
      Phaser.Input.Keyboard.JustUp(a) ||
      (b ? Phaser.Input.Keyboard.JustUp(b) : false) ||
      (c ? Phaser.Input.Keyboard.JustUp(c) : false)
    );
  }

  private isCodeDown(...codes: string[]): boolean {
    return codes.some((c) => this.physicalKeysDown.has(c));
  }
}
