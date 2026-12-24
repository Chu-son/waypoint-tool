import type { PersistStorage, StateStorage, StorageValue } from 'zustand/middleware';
import { AppAPI } from '../../api';
import type { IAppAPI } from '../../api/types';

type SettingsBackend = Pick<IAppAPI, 'loadUserSettings' | 'saveUserSettings'>;

export interface SettingsStorage extends StateStorage {
  /** Resolves once every write queued so far has reached the settings file. */
  flush(): Promise<void>;
  /**
   * Whether a payload identical to the last one given would be skipped: the file has been read, and the last
   * payload is neither lost to a failed write nor followed by one (a failed write is retried by the next one).
   */
  skipsRepeatedPayload(): boolean;
}

/**
 * zustand `persist` storage backed by the settings file in the app config directory (shared by every
 * way of launching the app), instead of the WebView's per-origin localStorage.
 *
 * - Writes are ignored until the first read finishes, so the initial defaults never overwrite the file.
 * - An identical payload is not written twice, and writes never overlap: while one is running only the
 *   newest payload is kept for the next one (no timer, so nothing is lost if the app quits right after).
 * - Keys the file has but this build does not persist are written back unchanged, so a build that knows
 *   fewer settings does not erase the settings of a newer one that shares the file.
 */
export function createSettingsStorage(backend: SettingsBackend): SettingsStorage {
  let hydrated = false;
  let foreignState: Record<string, unknown> = {};
  let fileVersion = 0;
  let latest: string | null = null;
  let pending: string | null = null;
  let draining: Promise<void> | null = null;

  const merge = (value: string): string => {
    let parsed: { state?: Record<string, unknown>; version?: number };
    try {
      parsed = JSON.parse(value);
    } catch {
      return value;
    }
    const state = parsed.state ?? {};
    const mergedState = { ...foreignState, ...state };
    const version = Math.max(parsed.version ?? 0, fileVersion);
    return JSON.stringify({ ...parsed, state: mergedState, version });
  };

  const drain = async () => {
    while (pending !== null) {
      const next = pending;
      pending = null;
      try {
        await backend.saveUserSettings(next);
      } catch (err) {
        console.error('[settings] Failed to save settings:', err);
        // Let the next change retry instead of being skipped as "already written".
        latest = null;
      }
    }
    draining = null;
  };

  return {
    async getItem() {
      const raw = await backend.loadUserSettings();
      if (raw !== null) {
        try {
          const parsed = JSON.parse(raw);
          foreignState = parsed?.state && typeof parsed.state === 'object' ? parsed.state : {};
          fileVersion = typeof parsed?.version === 'number' ? parsed.version : 0;
        } catch {
          // The backend sets aside a broken file, so this is not expected; treat it as empty.
        }
      }
      hydrated = true;
      return raw;
    },

    setItem(_name, value) {
      if (!hydrated) return;
      const merged = merge(value);
      if (merged === latest) return;
      latest = merged;
      pending = merged;
      if (!draining) draining = drain();
    },

    removeItem() {},

    async flush() {
      while (draining) await draining;
    },

    skipsRepeatedPayload() {
      return hydrated && latest !== null;
    },
  };
}

type PersistedValue = Record<string, unknown>;

/** Same reference, or arrays with the same elements (`partialize` builds new arrays, e.g. by `filter`). */
const sameValue = (a: unknown, b: unknown): boolean =>
  a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => value === b[i]));

const sameState = (a: PersistedValue, b: PersistedValue): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && sameValue(a[key], b[key]));
};

/**
 * Wraps the `persist` storage so that an update which leaves every persisted value as it was is not turned
 * into JSON at all. `persist` saves on every `set` of the store, including the cursor position on each
 * pointer move, and `inner` serializes before {@link SettingsStorage} can find the payload unchanged.
 *
 * What is written, and when, stays exactly as without it: an update is skipped only when the payload it would
 * produce is the one `settings` skips as already written. Store values are never mutated in place (see
 * docs/PERFORMANCE.md), so values with the same references serialize the same.
 */
export function skipUnchangedSettings<S extends PersistedValue>(
  inner: PersistStorage<S>,
  settings: Pick<SettingsStorage, 'skipsRepeatedPayload'>,
): PersistStorage<S> {
  let last: StorageValue<S> | null = null;
  return {
    getItem(name) {
      // Reading the file changes how a payload is merged with it, so nothing given before counts.
      last = null;
      return inner.getItem(name);
    },
    setItem(name, value) {
      if (
        last !== null &&
        last.version === value.version &&
        settings.skipsRepeatedPayload() &&
        sameState(last.state, value.state)
      ) {
        return;
      }
      last = value;
      return inner.setItem(name, value);
    },
    removeItem(name) {
      last = null;
      return inner.removeItem(name);
    },
  };
}

export const settingsStorage = createSettingsStorage(AppAPI);

export const flushSettings = () => settingsStorage.flush();
