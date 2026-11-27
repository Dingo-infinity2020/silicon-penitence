import { RoomId } from './GameState';

export interface DebugLaunchConfig {
  directRoom: RoomId | null;
  godMode: boolean;
  unlockAllRelics: boolean;
}

const VALID_ROOMS: Set<string> = new Set(['nave', 'crypt', 'belfry', 'boss']);

/**
 * URL query-param fast QA entrypoint (?room=belfry|boss|crypt|nave&god=1&relics=all)
 * and runtime invincibility toggle [F3]. Keeps normal localStorage saves untouched
 * when launched via debug query params.
 */
class DebugOptionsStore {
  godMode = false;
  launchedViaQuery = false;

  readLaunchConfig(): DebugLaunchConfig {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      const directRoom =
        roomParam && VALID_ROOMS.has(roomParam) ? (roomParam as RoomId) : null;
      const godMode = params.get('god') === '1' || params.get('god') === 'true';
      const relics = params.get('relics');
      const unlockAllRelics = relics === 'all' || relics === '1' || relics === 'true';

      if (godMode) this.godMode = true;
      if (directRoom || godMode || unlockAllRelics) {
        this.launchedViaQuery = true;
      }

      return { directRoom, godMode, unlockAllRelics };
    } catch {
      return { directRoom: null, godMode: false, unlockAllRelics: false };
    }
  }

  toggleGodMode(): boolean {
    this.godMode = !this.godMode;
    return this.godMode;
  }
}

export const debugOptions = new DebugOptionsStore();
