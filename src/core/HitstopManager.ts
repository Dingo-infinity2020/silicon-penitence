/**
 * Controls freeze-frames (Hitstop) without blocking camera shake or UI overlays.
 */
export class HitstopManager {
  private remainingMs = 0;

  trigger(durationMs: number): void {
    this.remainingMs = Math.max(this.remainingMs, durationMs);
  }

  update(rawDeltaMs: number): boolean {
    if (this.remainingMs <= 0) return false;
    this.remainingMs = Math.max(0, this.remainingMs - rawDeltaMs);
    return true;
  }

  isFrozen(): boolean {
    return this.remainingMs > 0;
  }

  reset(): void {
    this.remainingMs = 0;
  }
}
