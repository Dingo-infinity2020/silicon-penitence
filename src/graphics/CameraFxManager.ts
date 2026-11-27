import Phaser from 'phaser';
import { EVENT_NAMES, FxPulseKind, GameEvents } from '../core/EventBus';

/**
 * Shared Phaser 4 WebGL Camera PostFX shockwave controller (Phase 3 polish).
 * Applies transient Barrel distortion, ColorMatrix flash, and subtle zoom kicks
 * cleanly on the active gameplay camera while leaving HUD layers crisp.
 */
export class CameraFxManager {
  private scene: Phaser.Scene;
  private barrel?: Phaser.Filters.Barrel;
  private colorFx?: Phaser.Filters.ColorMatrix;
  private resetTimer?: Phaser.Time.TimerEvent;
  private pulseTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const cam = scene.cameras.main;
    try {
      if (cam.filters?.internal) {
        this.barrel = cam.filters.internal.addBarrel(1.0);
        this.colorFx = cam.filters.internal.addColorMatrix();
      }
    } catch {
      // Fallback cleanly if renderer lacks WebGL filters
    }

    const onPulse = (payload?: { kind?: FxPulseKind }) => {
      if (!payload?.kind) return;
      this.trigger(payload.kind);
    };
    GameEvents.on(EVENT_NAMES.FX_PULSE, onPulse);
    scene.events.once('shutdown', () => {
      GameEvents.off(EVENT_NAMES.FX_PULSE, onPulse);
      this.resetTimer?.remove(false);
      this.pulseTween?.stop();
    });
  }

  trigger(kind: FxPulseKind): void {
    const cam = this.scene.cameras.main;
    this.pulseTween?.stop();
    this.resetTimer?.remove(false);

    let targetBarrel = 1.0;
    let targetZoom = 1.0;
    let duration = 160;

    if (kind === 'parry') {
      targetBarrel = 0.94;
      targetZoom = 1.032;
      duration = 165;
      this.applyColorFlash((cm) => cm.brightness(1.24).contrast(0.18, true), 95);
    } else if (kind === 'riposte' || kind === 'execution') {
      targetBarrel = 1.075;
      targetZoom = 1.052;
      duration = 230;
      this.applyColorFlash((cm) => cm.contrast(0.32, true).brightness(1.18, true).sepia(true), 130);
    } else if (kind === 'hurt') {
      targetBarrel = 0.95;
      targetZoom = 1.022;
      duration = 160;
      this.applyColorFlash((cm) => cm.saturate(-0.55).brightness(0.85, true), 160);
    } else if (kind === 'boss_phase') {
      targetBarrel = 1.09;
      targetZoom = 1.055;
      duration = 320;
      this.applyColorFlash((cm) => cm.contrast(0.38, true).saturate(0.35, true), 210);
    } else if (kind === 'reclaim') {
      targetBarrel = 1.045;
      targetZoom = 1.03;
      duration = 200;
      this.applyColorFlash((cm) => cm.brightness(1.22), 135);
    }

    if (this.barrel) {
      this.barrel.amount = targetBarrel;
    }
    cam.setZoom(targetZoom);

    this.pulseTween = this.scene.tweens.add({
      targets: { t: 0 },
      t: 1,
      duration,
      ease: 'Cubic.easeOut',
      onUpdate: (tw) => {
        const p = tw.getValue() ?? 1;
        if (this.barrel) {
          this.barrel.amount = Phaser.Math.Linear(targetBarrel, 1.0, p);
        }
        cam.setZoom(Phaser.Math.Linear(targetZoom, 1.0, p));
      },
      onComplete: () => {
        if (this.barrel) this.barrel.amount = 1.0;
        cam.setZoom(1.0);
      },
    });
  }

  private applyColorFlash(
    setup: (cm: Phaser.Display.ColorMatrix) => void,
    holdMs: number
  ): void {
    if (!this.colorFx) return;
    const cm = this.colorFx.colorMatrix;
    cm.reset();
    setup(cm);
    this.resetTimer = this.scene.time.delayedCall(holdMs, () => {
      this.colorFx?.colorMatrix.reset();
    });
  }
}
