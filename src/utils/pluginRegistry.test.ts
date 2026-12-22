import { describe, it, expect } from 'vitest';
import {
  addSettingsForScannedPlugins,
  dedupePluginsById,
  mergeCustomPlugins,
  movePluginSetting,
  resetPreinstalledEnabled,
  setPluginsEnabled,
  toPathList,
} from './pluginRegistry';
import { makePlugin } from '../test/fixtures';
import type { PluginSetting } from '../types/store';

const setting = (id: string, order: number, path?: string): PluginSetting => ({
  id,
  enabled: true,
  order,
  isBuiltin: false,
  path,
});

describe('mergeCustomPlugins', () => {
  it('appends new plugins as enabled settings after the existing ones', () => {
    const existing = makePlugin('a');
    const added = { ...makePlugin('b'), folder_path: '/plugins/b' };

    const result = mergeCustomPlugins({ a: existing }, [setting('a', 0)], [added]);

    expect(result.plugins).toEqual({ a: existing, b: added });
    expect(result.settings).toEqual([
      setting('a', 0),
      { id: 'b', path: '/plugins/b', enabled: true, order: 1, isBuiltin: false },
    ]);
  });

  it('re-points an already registered plugin to its new folder, keeping its other settings', () => {
    const moved = { ...makePlugin('a'), folder_path: '/new/a' };
    const result = mergeCustomPlugins({}, [{ ...setting('a', 3, '/old/a'), enabled: false }], [moved]);

    expect(result.settings).toEqual([{ id: 'a', path: '/new/a', enabled: false, order: 3, isBuiltin: false }]);
  });
});

describe('addSettingsForScannedPlugins', () => {
  it('adds newly found preinstalled plugins disabled and user plugins enabled', () => {
    const bundled = { ...makePlugin('bundled'), is_builtin: true };
    const user = { ...makePlugin('user'), is_builtin: false, folder_path: '/plugins/user' };

    const result = addSettingsForScannedPlugins([setting('a', 0)], [bundled, user]);

    expect(result).toEqual([
      setting('a', 0),
      { id: 'bundled', enabled: false, order: 1, isBuiltin: true, path: undefined },
      { id: 'user', enabled: true, order: 2, isBuiltin: false, path: '/plugins/user' },
    ]);
  });

  it('starts a preinstalled plugin enabled when its manifest says so, and ignores that for user plugins', () => {
    const on = { ...makePlugin('on', { default_enabled: true }), is_builtin: true };
    const off = { ...makePlugin('off', { default_enabled: false }), is_builtin: true };
    const user = { ...makePlugin('user', { default_enabled: false }), is_builtin: false };

    const result = addSettingsForScannedPlugins([], [on, off, user]);

    expect(result.map((s) => [s.id, s.enabled])).toEqual([
      ['on', true],
      ['off', false],
      ['user', true],
    ]);
  });

  it('keeps the choice already saved for a preinstalled plugin', () => {
    const bundled = { ...makePlugin('bundled'), is_builtin: true };
    const saved = [{ id: 'bundled', enabled: true, order: 0, isBuiltin: true }];

    expect(addSettingsForScannedPlugins(saved, [bundled])).toBe(saved);
  });
});

const builtin = (id: string, order: number, enabled: boolean): PluginSetting => ({
  id,
  enabled,
  order,
  isBuiltin: true,
});

describe('setPluginsEnabled', () => {
  it('switches only the given plugins', () => {
    const settings = [setting('a', 0), { ...setting('b', 1), enabled: false }, setting('c', 2)];

    const result = setPluginsEnabled(settings, ['a', 'b'], false);

    expect(result.map((s) => s.enabled)).toEqual([false, false, true]);
  });

  it('returns the same settings when nothing changes', () => {
    const settings = [setting('a', 0)];
    expect(setPluginsEnabled(settings, ['a'], true)).toBe(settings);
  });
});

describe('resetPreinstalledEnabled', () => {
  it("puts preinstalled plugins back to their manifest's default and leaves user plugins alone", () => {
    const plugins = {
      on: { ...makePlugin('on', { default_enabled: true }), is_builtin: true },
      unset: { ...makePlugin('unset'), is_builtin: true },
      user: makePlugin('user'),
    };
    const settings = [builtin('on', 0, false), builtin('unset', 1, true), { ...setting('user', 2), enabled: false }];

    const result = resetPreinstalledEnabled(settings, plugins);

    expect(result.map((s) => [s.id, s.enabled])).toEqual([
      ['on', true],
      ['unset', false],
      ['user', false],
    ]);
  });

  it('leaves the setting of a preinstalled plugin that is not found', () => {
    const settings = [builtin('gone', 0, true)];
    expect(resetPreinstalledEnabled(settings, {})).toBe(settings);
  });
});

describe('movePluginSetting', () => {
  // Preinstalled and user plugins interleaved in the stored order.
  const settings = [builtin('p1', 0, true), setting('u1', 1), builtin('p2', 2, true), setting('u2', 3)];
  const ids = (list: PluginSetting[], isBuiltin: boolean) =>
    list.filter((s) => s.isBuiltin === isBuiltin).map((s) => s.id);

  it('swaps with the next plugin of the same kind, skipping the other kind', () => {
    const result = movePluginSetting(settings, 'p1', 1);

    expect(ids(result, true)).toEqual(['p2', 'p1']);
    expect(ids(result, false)).toEqual(['u1', 'u2']);
  });

  it('moves up among plugins of the same kind', () => {
    expect(ids(movePluginSetting(settings, 'u2', -1), false)).toEqual(['u2', 'u1']);
  });

  it('stays put at either end of its kind', () => {
    expect(movePluginSetting(settings, 'p1', -1)).toBe(settings);
    expect(movePluginSetting(settings, 'u2', 1)).toBe(settings);
  });

  it('does not change the stored settings', () => {
    const before = structuredClone(settings);
    movePluginSetting(settings, 'p1', 1);
    expect(settings).toEqual(before);
  });
});

describe('dedupePluginsById', () => {
  it('keeps the first occurrence of each id', () => {
    const first = { ...makePlugin('a'), folder_path: '/1' };
    const second = { ...makePlugin('a'), folder_path: '/2' };
    expect(dedupePluginsById([first, makePlugin('b'), second]).map((p) => p.folder_path)).toEqual(['/1', '/plugins/b']);
  });
});

describe('toPathList', () => {
  it.each([
    ['/a', ['/a']],
    [
      ['/a', { path: '/b' }, null],
      ['/a', '/b'],
    ],
    [null, []],
    [{ path: '/c' }, ['/c']],
  ])('%j → %j', (input, expected) => {
    expect(toPathList(input)).toEqual(expected);
  });
});
