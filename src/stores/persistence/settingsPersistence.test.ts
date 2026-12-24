import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { AppAPI } from '../../api';
import { useAppStore } from '../appStore';
import { flushSettings } from './settingsStorage';
import { getAppState, resetAppStore } from '../../test/store';
import type { ExportTemplate } from '../../types/export';

const template = (id: string, scope: ExportTemplate['scope'], content: string): ExportTemplate => ({
  id,
  name: id,
  extension: 'yaml',
  suffix: '',
  content,
  engine: 'jinja',
  scope,
});

/** The settings the store wrote to the settings file, oldest first. */
let saved: Array<Record<string, any>>;
let save: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  resetAppStore();
  vi.spyOn(AppAPI, 'loadUserSettings').mockResolvedValue(null);
  saved = [];
  save = vi.spyOn(AppAPI, 'saveUserSettings').mockImplementation(async (contents: string) => {
    saved.push(JSON.parse(contents).state);
  });
  await useAppStore.persist.rehydrate();
  // Start from a file that holds the current settings.
  act(() => getAppState().setShowGrid(!getAppState().showGrid));
  act(() => getAppState().setShowGrid(!getAppState().showGrid));
  await flushSettings();
  saved = [];
  save.mockClear();
});

describe('saving the settings of the store', () => {
  it('writes a changed setting', async () => {
    const before = getAppState().showGrid;

    act(() => getAppState().setShowGrid(!before));
    await flushSettings();

    expect(saved.map((s) => s.showGrid)).toEqual([!before]);
  });

  it('does not write for changes outside the settings, such as the cursor position', async () => {
    act(() => getAppState().setCursorPosition({ x: 1, y: 2 }));
    act(() => getAppState().setCursorPosition({ x: 3, y: 4 }));
    act(() => getAppState().setCursorPosition(null));
    await flushSettings();

    expect(saved).toEqual([]);
  });

  it("writes the edits of this PC's global templates, but not those of the project's own templates", async () => {
    act(() => getAppState().addExportTemplate(template('local', 'local', 'a')));
    await flushSettings();
    expect(saved).toEqual([]);

    act(() => getAppState().addExportTemplate(template('global', 'global', 'a')));
    act(() => getAppState().updateExportTemplate('local', { content: 'b' }));
    await flushSettings();
    act(() => getAppState().updateExportTemplate('global', { content: 'b' }));
    await flushSettings();

    expect(saved.map((s) => s.exportTemplates.map((t: ExportTemplate) => t.content))).toEqual([['a'], ['b']]);
  });

  it('retries a failed write on the next update, even one that changes no setting', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    save.mockRejectedValueOnce(new Error('disk full'));
    const showGrid = !getAppState().showGrid;

    act(() => getAppState().setShowGrid(showGrid));
    await flushSettings();
    expect(saved).toEqual([]);

    act(() => getAppState().setCursorPosition({ x: 1, y: 2 }));
    await flushSettings();

    expect(saved.map((s) => s.showGrid)).toEqual([showGrid]);
    expect(error).toHaveBeenCalled();
  });
});
