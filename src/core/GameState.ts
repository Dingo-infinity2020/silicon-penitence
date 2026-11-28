import { EVENT_NAMES, GameEvents } from './EventBus';
import { debugOptions } from './DebugOptions';
import { PLAYER_TUNING } from '../config/constants';

export type RoomId = 'crypt' | 'nave' | 'belfry' | 'boss';

export interface GuiltLocation {
  room: 'crypt' | 'nave' | 'belfry';
  x: number;
  y: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  fervour: number;
  maxFervour: number;
  flasks: number;
  maxFlasks: number;
  guilt: number;
  guiltFragment: GuiltLocation | null;
  deathCount: number;
  elapsedRunMs: number;
  parryCount: number;
  killCount: number;
  executionCount: number;
  playerState: string;
  muted: boolean;
  debugVisible: boolean;
  promptHint: string;
  hasRelic: boolean;
  hasDoubleJump: boolean;
  hasChalice: boolean;
  hasRosary: boolean;
  hasBellSeal: boolean;
  belfryLeverPulled: boolean;
  bossDefeated: boolean;
  currentRoom: RoomId;
  discoveredRooms: RoomId[];
  beacons: number;
  coolantDrained: boolean;
}

interface PersistedSave {
  hasRelic: boolean;
  hasDoubleJump: boolean;
  hasChalice: boolean;
  hasRosary: boolean;
  hasBellSeal: boolean;
  belfryLeverPulled: boolean;
  bossDefeated: boolean;
  cryptLoreRead: boolean;
  guilt: number;
  guiltFragment: GuiltLocation | null;
  deathCount: number;
  elapsedRunMs: number;
  parryCount: number;
  killCount: number;
  executionCount: number;
  discoveredRooms: RoomId[];
  exploredCells?: string[];
  checkpointWorldPos?: { x: number; y: number };
  brokenWalls?: string[];
  coolantDrained?: boolean;
  beacons?: number;
  placedBeacons?: { x: number; y: number }[];
}

const SAVE_KEY = 'silicon_penitence_save_v1';

class GameStateStore {
  hp = 100;
  maxHp = 100;
  fervour = 40;
  maxFervour = 100;
  flasks = 3;
  maxFlasks = 3;
  guilt = 0;
  guiltFragment: GuiltLocation | null = null;
  deathCount = 0;
  elapsedRunMs = 0;
  parryCount = 0;
  killCount = 0;
  executionCount = 0;
  playerState = 'IDLE';
  muted = false;
  debugVisible = false;
  promptHint = '';
  hasRelic = false;
  hasDoubleJump = false;
  hasChalice = false;
  hasRosary = false;
  hasBellSeal = false;
  belfryLeverPulled = false;
  bossDefeated = false;
  cryptLoreRead = false;
  currentRoom: RoomId = 'nave';
  discoveredRooms: RoomId[] = ['nave'];
  worldX = 520;
  worldY = 672;
  checkpointWorldPos = { x: 520, y: 672 };
  private exploredSet = new Set<string>();
  brokenWalls: string[] = [];
  coolantDrained = false;
  beacons = 3;
  placedBeacons: { x: number; y: number }[] = [];

  getDamageMultiplier(): number {
    let mul = 1.0;
    if (this.hasRelic) mul += 0.25;
    if (this.hasChalice) mul += 0.2;
    return mul;
  }

  getPrayerMultiplier(): number {
    return this.hasBellSeal ? 1.35 : 1.0;
  }

  getParryDurationMs(): number {
    return PLAYER_TUNING.parryDurationMs + (this.hasRosary ? 75 : 0);
  }

  private emit(): void {
    GameEvents.emit(EVENT_NAMES.HUD_SYNC, this.snapshot());
  }

  private save(): void {
    if (debugOptions.launchedViaQuery) return;
    try {
      const payload: PersistedSave = {
        hasRelic: this.hasRelic,
        hasDoubleJump: this.hasDoubleJump,
        hasChalice: this.hasChalice,
        hasRosary: this.hasRosary,
        hasBellSeal: this.hasBellSeal,
        belfryLeverPulled: this.belfryLeverPulled,
        bossDefeated: this.bossDefeated,
        cryptLoreRead: this.cryptLoreRead,
        guilt: this.guilt,
        guiltFragment: this.guiltFragment,
        deathCount: this.deathCount,
        elapsedRunMs: Math.round(this.elapsedRunMs),
        parryCount: this.parryCount,
        killCount: this.killCount,
        executionCount: this.executionCount,
        discoveredRooms: this.discoveredRooms,
        exploredCells: Array.from(this.exploredSet),
        checkpointWorldPos: this.checkpointWorldPos,
        brokenWalls: this.brokenWalls,
        coolantDrained: this.coolantDrained,
        beacons: this.beacons,
        placedBeacons: this.placedBeacons,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }

  hasSavedRun(): boolean {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  }

  loadFromStorage(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as Partial<PersistedSave>;
      this.hasRelic = Boolean(data.hasRelic);
      this.hasDoubleJump = Boolean(data.hasDoubleJump);
      this.hasChalice = Boolean(data.hasChalice);
      this.hasRosary = Boolean(data.hasRosary);
      this.hasBellSeal = Boolean(data.hasBellSeal);
      this.belfryLeverPulled = Boolean(data.belfryLeverPulled);
      this.bossDefeated = Boolean(data.bossDefeated);
      this.cryptLoreRead = Boolean(data.cryptLoreRead);
      this.guilt = Math.max(0, Math.min(50, Number(data.guilt ?? 0)));
      this.guiltFragment = data.guiltFragment ?? null;
      this.deathCount = Number(data.deathCount ?? 0);
      this.elapsedRunMs = Number(data.elapsedRunMs ?? 0);
      this.parryCount = Number(data.parryCount ?? 0);
      this.killCount = Number(data.killCount ?? 0);
      this.executionCount = Number(data.executionCount ?? 0);
      this.discoveredRooms = Array.isArray(data.discoveredRooms) && data.discoveredRooms.length > 0
        ? data.discoveredRooms
        : ['nave'];
      this.exploredSet = new Set(
        Array.isArray(data.exploredCells) ? data.exploredCells : []
      );
      this.brokenWalls = Array.isArray(data.brokenWalls) ? data.brokenWalls : [];
      this.coolantDrained = Boolean(data.coolantDrained);
      this.beacons = typeof data.beacons === 'number' ? data.beacons : 3;
      this.placedBeacons = Array.isArray(data.placedBeacons) ? data.placedBeacons : [];
      if (
        data.checkpointWorldPos &&
        typeof data.checkpointWorldPos.x === 'number' &&
        typeof data.checkpointWorldPos.y === 'number'
      ) {
        this.checkpointWorldPos = { ...data.checkpointWorldPos };
        this.worldX = data.checkpointWorldPos.x;
        this.worldY = data.checkpointWorldPos.y;
      }
      this.recalculateCaps();
      this.hp = this.maxHp;
      this.flasks = this.maxFlasks;
      this.fervour = Math.min(this.maxFervour - this.guilt, 60);
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  private recalculateCaps(): void {
    this.maxHp = this.hasChalice ? 120 : 100;
    this.maxFlasks = this.hasChalice ? 4 : 3;
    this.maxFervour = this.hasRelic ? 120 : 100;
  }

  snapshot(): HudSnapshot {
    return {
      hp: this.hp,
      maxHp: this.maxHp,
      fervour: this.fervour,
      maxFervour: this.maxFervour,
      flasks: this.flasks,
      maxFlasks: this.maxFlasks,
      guilt: this.guilt,
      guiltFragment: this.guiltFragment ? { ...this.guiltFragment } : null,
      deathCount: this.deathCount,
      elapsedRunMs: this.elapsedRunMs,
      parryCount: this.parryCount,
      killCount: this.killCount,
      executionCount: this.executionCount,
      playerState: this.playerState,
      muted: this.muted,
      debugVisible: this.debugVisible,
      promptHint: this.promptHint,
      hasRelic: this.hasRelic,
      hasDoubleJump: this.hasDoubleJump,
      hasChalice: this.hasChalice,
      hasRosary: this.hasRosary,
      hasBellSeal: this.hasBellSeal,
      belfryLeverPulled: this.belfryLeverPulled,
      bossDefeated: this.bossDefeated,
      currentRoom: this.currentRoom,
      discoveredRooms: [...this.discoveredRooms],
      beacons: this.beacons,
      coolantDrained: this.coolantDrained,
    };
  }

  advanceRunTime(dtMs: number): void {
    if (!this.bossDefeated) {
      this.elapsedRunMs += dtMs;
    }
  }

  setCurrentRoom(room: RoomId): void {
    this.currentRoom = room;
    if (!this.discoveredRooms.includes(room)) {
      this.discoveredRooms.push(room);
    }
    this.save();
    this.emit();
  }

  setPlayerState(state: string): void {
    if (this.playerState !== state) {
      this.playerState = state;
      this.emit();
    }
  }

  setPromptHint(hint: string): void {
    if (this.promptHint !== hint) {
      this.promptHint = hint;
      this.emit();
    }
  }

  collectRelic(): void {
    if (this.hasRelic) return;
    this.hasRelic = true;
    this.recalculateCaps();
    this.fervour = Math.min(this.maxFervour, this.fervour + 40);
    this.save();
    this.emit();
  }

  unlockDoubleJump(): void {
    if (this.hasDoubleJump) return;
    this.hasDoubleJump = true;
    this.save();
    this.emit();
  }

  collectChalice(): void {
    if (this.hasChalice) return;
    this.hasChalice = true;
    this.recalculateCaps();
    this.flasks = this.maxFlasks;
    this.hp = this.maxHp;
    this.save();
    this.emit();
  }

  collectRosary(): void {
    if (this.hasRosary) return;
    this.hasRosary = true;
    this.save();
    this.emit();
  }

  collectBellSeal(): void {
    if (this.hasBellSeal) return;
    this.hasBellSeal = true;
    this.save();
    this.emit();
  }

  pullBelfryLever(): void {
    if (this.belfryLeverPulled) return;
    this.belfryLeverPulled = true;
    this.save();
    this.emit();
  }

  markLoreRead(): void {
    this.cryptLoreRead = true;
    this.save();
  }

  markBossDefeated(): void {
    this.bossDefeated = true;
    this.killCount += 1;
    this.save();
    this.emit();
  }

  unlockDebugAllRelics(): void {
    this.hasRelic = true;
    this.hasDoubleJump = true;
    this.hasChalice = true;
    this.hasRosary = true;
    this.hasBellSeal = true;
    this.beacons = 6;
    this.recalculateCaps();
    this.hp = this.maxHp;
    this.flasks = this.maxFlasks;
    this.fervour = this.maxFervour;
    this.emit();
  }

  refillDebugVitals(): void {
    this.hp = this.maxHp;
    this.flasks = this.maxFlasks;
    this.fervour = this.maxFervour;
    this.beacons = 6;
    this.guilt = 0;
    this.emit();
  }

  isWallBroken(id: string): boolean {
    return this.brokenWalls.includes(id);
  }

  breakWall(id: string): void {
    if (!this.brokenWalls.includes(id)) {
      this.brokenWalls.push(id);
      this.save();
      this.emit();
    }
  }

  drainCoolant(): void {
    if (this.coolantDrained) return;
    this.coolantDrained = true;
    this.save();
    this.emit();
  }

  addBeacons(amount: number): void {
    const next = Math.min(6, this.beacons + amount);
    if (next !== this.beacons) {
      this.beacons = next;
      this.save();
      this.emit();
    }
  }

  spendBeaconAt(x: number, y: number): boolean {
    if (this.beacons <= 0) return false;
    const tooClose = this.placedBeacons.some(
      (b) => Math.hypot(b.x - x, b.y - y) < 52
    );
    if (tooClose) return false;
    this.beacons -= 1;
    this.placedBeacons.push({ x: Math.round(x), y: Math.round(y) });
    this.save();
    this.emit();
    return true;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.emit();
    return this.muted;
  }

  toggleDebug(): boolean {
    this.debugVisible = !this.debugVisible;
    this.emit();
    GameEvents.emit(EVENT_NAMES.DEBUG_TOGGLE, this.debugVisible);
    return this.debugVisible;
  }

  damagePlayer(amount: number): boolean {
    this.hp = Math.max(0, this.hp - amount);
    this.emit();
    return this.hp <= 0;
  }

  healDirect(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.emit();
  }

  consumeFlask(): boolean {
    if (this.flasks <= 0 || this.hp >= this.maxHp) return false;
    this.flasks -= 1;
    this.hp = Math.min(this.maxHp, this.hp + PLAYER_TUNING.healAmount);
    this.emit();
    return true;
  }

  addFervour(amount: number): void {
    const cap = Math.max(20, this.maxFervour - this.guilt);
    this.fervour = Math.min(cap, this.fervour + amount);
    this.emit();
  }

  canCastPrayer(): boolean {
    return this.fervour >= PLAYER_TUNING.prayerCost;
  }

  spendPrayer(): boolean {
    if (!this.canCastPrayer()) return false;
    this.fervour -= PLAYER_TUNING.prayerCost;
    this.emit();
    return true;
  }

  recordParry(): void {
    this.parryCount += 1;
    this.addFervour(18);
    if (this.hasRosary) {
      this.healDirect(8);
    }
    this.save();
    this.emit();
  }

  recordKill(): void {
    this.killCount += 1;
    this.addFervour(12);
    this.save();
    this.emit();
  }

  recordExecution(): void {
    this.executionCount += 1;
    this.killCount += 1;
    this.healDirect(15);
    this.addFervour(28);
    this.save();
    this.emit();
  }

  restAtShrine(): void {
    this.hp = this.maxHp;
    this.flasks = this.maxFlasks;
    this.guilt = 0;
    this.guiltFragment = null;
    this.fervour = Math.max(this.fervour, 40);
    this.save();
    this.emit();
  }

  recordDeathGuilt(room: RoomId, safeX: number, safeY: number): void {
    this.deathCount += 1;
    this.guilt = Math.min(50, this.guilt + 20);
    if (room === 'boss') {
      // Drop guilt fragment outside the Boss seal gate so the player can reclaim before retrying
      this.guiltFragment = { room: 'nave', x: 1600, y: 286 };
    } else {
      const maxX = room === 'crypt' ? 1080 : room === 'belfry' ? 780 : 1680;
      const clampedX = Math.max(64, Math.min(maxX, Math.round(safeX)));
      this.guiltFragment = { room, x: clampedX, y: Math.round(safeY) };
    }
    this.fervour = Math.min(this.fervour, Math.max(20, this.maxFervour - this.guilt));
    this.save();
    this.emit();
  }

  recordWorldDeathGuilt(biome: RoomId, safeX: number, safeY: number): void {
    this.deathCount += 1;
    this.guilt = Math.min(50, this.guilt + 20);
    if (biome === 'boss') {
      // Drop guilt fragment just outside the Sanctum gate at Nave floor (2240, 704)
      this.guiltFragment = { room: 'nave', x: 2240, y: 704 };
    } else {
      const clampedX = Math.max(80, Math.min(2280, Math.round(safeX)));
      this.guiltFragment = {
        room: biome === 'crypt' ? 'crypt' : biome === 'belfry' ? 'belfry' : 'nave',
        x: clampedX,
        y: Math.round(safeY),
      };
    }
    this.fervour = Math.min(this.fervour, Math.max(20, this.maxFervour - this.guilt));
    this.save();
    this.emit();
  }

  setWorldPos(x: number, y: number): void {
    this.worldX = Math.round(x);
    this.worldY = Math.round(y);
  }

  setCheckpointWorldPos(x: number, y: number): void {
    this.checkpointWorldPos = { x: Math.round(x), y: Math.round(y) };
    this.save();
  }

  revealAroundWorldPos(wx: number, wy: number, tileSize = 32): boolean {
    const col = Math.floor(wx / tileSize);
    const row = Math.floor(wy / tileSize);
    let added = false;
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const c = col + dc;
        const r = row + dr;
        if (c >= 0 && c < 100 && r >= 0 && r < 34) {
          const key = `${c},${r}`;
          if (!this.exploredSet.has(key)) {
            this.exploredSet.add(key);
            added = true;
          }
        }
      }
    }
    if (added) this.save();
    return added;
  }

  getExploredSet(): ReadonlySet<string> {
    return this.exploredSet;
  }

  reclaimGuilt(): void {
    this.guilt = 0;
    this.guiltFragment = null;
    this.hp = Math.min(this.maxHp, this.hp + 25);
    this.fervour = Math.min(this.maxFervour, this.fervour + 30);
    this.save();
    this.emit();
  }

  reviveAfterDeath(): void {
    this.hp = this.maxHp;
    this.flasks = this.maxFlasks;
    this.fervour = Math.min(this.fervour, Math.max(20, this.maxFervour - this.guilt));
    this.emit();
  }

  resetAll(): void {
    this.maxHp = 100;
    this.hp = 100;
    this.maxFervour = 100;
    this.fervour = 40;
    this.maxFlasks = 3;
    this.flasks = 3;
    this.guilt = 0;
    this.guiltFragment = null;
    this.deathCount = 0;
    this.elapsedRunMs = 0;
    this.parryCount = 0;
    this.killCount = 0;
    this.executionCount = 0;
    this.hasRelic = false;
    this.hasDoubleJump = false;
    this.hasChalice = false;
    this.hasRosary = false;
    this.hasBellSeal = false;
    this.belfryLeverPulled = false;
    this.bossDefeated = false;
    this.cryptLoreRead = false;
    this.currentRoom = 'nave';
    this.discoveredRooms = ['nave'];
    this.worldX = 520;
    this.worldY = 672;
    this.checkpointWorldPos = { x: 520, y: 672 };
    this.exploredSet.clear();
    this.brokenWalls = [];
    this.coolantDrained = false;
    this.beacons = 3;
    this.placedBeacons = [];
    this.promptHint = '';
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
    this.emit();
  }
}

export const gameState = new GameStateStore();
