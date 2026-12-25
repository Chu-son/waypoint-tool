import { act, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ShortcutManager } from './ShortcutManager';
import { BackendAPI, DialogAPI } from '../../api';
import { renderWithStore } from '../../test/render';
import { getAppState, getEditObjects, PAST_WELCOME } from '../../test/store';
import {
  layerStackState,
  makeManualCustomLayer,
  makePointAnnotation,
  makeWaypoint,
  waypointTree,
} from '../../test/fixtures';
import type { AppState } from '../../stores/appStore';

const press = (key: string, modifiers: Partial<KeyboardEventInit> = {}) =>
  fireEvent.keyDown(window, { key, ...modifiers });

const twoWaypoints = () => waypointTree([makeWaypoint('node-1'), makeWaypoint('node-2')]);

const renderShortcuts = (state: Partial<AppState> = {}) =>
  renderWithStore(<ShortcutManager />, { ...PAST_WELCOME, ...state });

describe('ShortcutManager', () => {
  it('keeps the WebView from reloading, printing or finding, even while typing', () => {
    renderShortcuts();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    // fireEvent returns false when the event's default action was prevented.
    expect(fireEvent.keyDown(window, { key: 'F5' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: 'r', ctrlKey: true })).toBe(false);
    expect(fireEvent.keyDown(input, { key: 'p', ctrlKey: true })).toBe(false);
    // Typing and the clipboard keys are left to the field.
    expect(fireEvent.keyDown(input, { key: 'r' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'c', ctrlKey: true })).toBe(true);
    input.remove();
  });

  it('keeps a lone Alt release from opening the window menu', () => {
    renderShortcuts();

    expect(fireEvent.keyUp(window, { key: 'Alt' })).toBe(false);
    expect(fireEvent.keyUp(window, { key: 'a' })).toBe(true);
  });

  it('keeps Ctrl + wheel from zooming the WebView', () => {
    renderShortcuts();

    expect(fireEvent.wheel(window, { deltaY: -100, ctrlKey: true })).toBe(false);
    expect(fireEvent.wheel(window, { deltaY: -100 })).toBe(true);
  });

  it('Delete removes the selected waypoints', () => {
    renderShortcuts({ ...twoWaypoints(), selectedNodeIds: ['node-1'] });

    press('Delete');

    expect(getAppState().rootNodeIds).toEqual(['node-2']);
    expect(getAppState().nodes['node-1']).toBeUndefined();
  });

  it('Delete removes the selected shape in one undo step', () => {
    const shape = { id: 's', type: 'rect', cx: 0, cy: 0, width: 1, height: 1, angle: 0, fillValue: 0 } as const;
    renderShortcuts({
      ...layerStackState(makeManualCustomLayer('wall', { editObjects: [shape] })),
      activeCustomLayerId: 'wall',
      selection: { type: 'layers', ids: ['wall'], selectedObjectId: 's' },
      selectedEditObjectId: 's',
    });
    const shapes = () => getEditObjects('wall');

    press('Delete');
    expect(shapes()).toEqual([]);
    expect(getAppState().historyPast).toHaveLength(1);
    act(() => getAppState().undo());

    expect(shapes()).toEqual([shape]);
  });

  describe('Ctrl+G on annotations', () => {
    const twoAnnotations = (): Partial<AppState> => ({
      annotationObjects: { a: makePointAnnotation('a'), b: makePointAnnotation('b') },
      annotationGroups: {},
      rootAnnotationIds: ['a', 'b'],
    });

    it('groups the selected annotations, and Ctrl+Shift+G dissolves the group', () => {
      renderShortcuts(twoAnnotations());
      act(() => getAppState().selectAnnotationObjects(['a', 'b']));

      press('g', { ctrlKey: true });

      const [groupId] = getAppState().rootAnnotationIds;
      expect(getAppState().annotationGroups[groupId].children_ids).toEqual(['a', 'b']);
      expect(getAppState().selectedAnnotationIds).toEqual([groupId]);

      press('G', { ctrlKey: true, shiftKey: true });

      expect(getAppState().rootAnnotationIds).toEqual(['a', 'b']);
      expect(getAppState().annotationGroups).toEqual({});
      expect(getAppState().selectedAnnotationIds).toEqual(['a', 'b']);
    });

    it('does nothing when nothing is selected', () => {
      renderShortcuts(twoAnnotations());

      press('g', { ctrlKey: true });

      expect(getAppState().rootAnnotationIds).toEqual(['a', 'b']);
    });
  });

  it('acts on the selection made after it started listening', () => {
    renderShortcuts(twoWaypoints());
    act(() => getAppState().selectNodes(['node-2']));

    press('Delete');

    expect(getAppState().rootNodeIds).toEqual(['node-1']);
  });

  it('M toggles the measure tool on and off', () => {
    renderShortcuts();

    press('m');
    expect(getAppState().activeTool).toBe('measure');
    press('m');
    expect(getAppState().activeTool).toBe('select');
  });

  it('Ctrl+A selects every waypoint', () => {
    renderShortcuts(twoWaypoints());

    press('a', { ctrlKey: true });

    expect(getAppState().selectedNodeIds).toEqual(['node-1', 'node-2']);
  });

  it('Ctrl+S overwrites the current project file after confirmation', async () => {
    vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);
    const save = vi.spyOn(BackendAPI, 'saveProject').mockResolvedValue();
    renderShortcuts({ currentProjectPath: '/work/site.wptroj' });

    press('s', { ctrlKey: true });

    await waitFor(() => expect(save).toHaveBeenCalledWith('/work/site.wptroj', expect.anything()));
  });

  it('Ctrl+Shift+S asks for a new location even when the project has a path', async () => {
    const saveDialog = vi.spyOn(DialogAPI, 'save').mockResolvedValue('/work/copy');
    const save = vi.spyOn(BackendAPI, 'saveProject').mockResolvedValue();
    renderShortcuts({ currentProjectPath: '/work/site.wptroj' });

    press('s', { ctrlKey: true, shiftKey: true });

    await waitFor(() => expect(save).toHaveBeenCalledWith('/work/copy.wptroj', expect.anything()));
    expect(saveDialog).toHaveBeenCalledTimes(1);
  });

  it('Ctrl+O opens the project file picker', async () => {
    const open = vi.spyOn(DialogAPI, 'open').mockResolvedValue(null);
    renderShortcuts();

    press('o', { ctrlKey: true });

    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  });

  it('Ctrl+N starts a new project', async () => {
    renderShortcuts(twoWaypoints());

    press('n', { ctrlKey: true });

    await waitFor(() => expect(getAppState().rootNodeIds).toEqual([]));
  });

  describe('with unsaved changes', () => {
    it('Ctrl+N keeps the project when the user declines to discard changes', async () => {
      const ask = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(false);
      renderShortcuts({ ...twoWaypoints(), isDirty: true });

      press('n', { ctrlKey: true });

      await waitFor(() => expect(ask).toHaveBeenCalled());
      expect(getAppState().rootNodeIds).toEqual(['node-1', 'node-2']);
    });

    it('Ctrl+O does not open a project when the user declines to discard changes', async () => {
      const ask = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(false);
      const open = vi.spyOn(DialogAPI, 'open');
      renderShortcuts({ isDirty: true });

      press('o', { ctrlKey: true });

      await waitFor(() => expect(ask).toHaveBeenCalled());
      expect(open).not.toHaveBeenCalled();
    });
  });

  it('V and P switch between the select and add-waypoint tools', () => {
    renderShortcuts();

    press('p');
    expect(getAppState().activeTool).toBe('add_point');
    expect(getAppState().appMode.mode).toBe('waypoint_add');

    press('v');
    expect(getAppState().activeTool).toBe('select');
    expect(getAppState().appMode.mode).toBe('select');
  });

  it('Ctrl+E opens the export dialog', () => {
    renderShortcuts();

    press('e', { ctrlKey: true });

    expect(getAppState().isExportModalOpen).toBe(true);
  });

  it('Escape clears the current selection', () => {
    renderShortcuts(twoWaypoints());
    act(() => getAppState().selectNodes(['node-1']));

    press('Escape');

    expect(getAppState().selectedNodeIds).toEqual([]);
  });

  it('ignores shortcuts while typing in a text field', () => {
    renderShortcuts({ ...twoWaypoints(), selectedNodeIds: ['node-1'] });
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    press('Delete');

    expect(getAppState().rootNodeIds).toEqual(['node-1', 'node-2']);
    input.remove();
  });

  it('keeps the dialog that started a blocking task open when Escape is pressed during it', () => {
    renderShortcuts({ modalStack: ['export'], isExportModalOpen: true });
    let taskId = '';
    act(() => {
      taskId = getAppState().startLoading({ message: 'エクスポートを実行中...', blocking: true });
    });

    press('Escape');
    expect(getAppState().isExportModalOpen).toBe(true);

    act(() => getAppState().stopLoading(taskId));
    press('Escape');
    expect(getAppState().isExportModalOpen).toBe(false);
  });

  it('ignores shortcuts while a blocking task is running, and acts again once it ends', () => {
    renderShortcuts({ ...twoWaypoints(), selectedNodeIds: ['node-1'] });
    let taskId = '';
    act(() => {
      taskId = getAppState().startLoading({ message: 'エクスポートを実行中...', blocking: true });
    });

    press('Delete');
    expect(getAppState().rootNodeIds).toEqual(['node-1', 'node-2']);

    act(() => getAppState().stopLoading(taskId));
    press('Delete');
    expect(getAppState().rootNodeIds).toEqual(['node-2']);
  });

  it('keeps shortcuts working while a non-blocking task runs in the background', () => {
    renderShortcuts({ ...twoWaypoints(), selectedNodeIds: ['node-1'] });
    act(() => {
      getAppState().startLoading({ message: '経路を計算中...', blocking: false });
    });

    press('Delete');

    expect(getAppState().rootNodeIds).toEqual(['node-2']);
  });

  it('ignores shortcuts other than Escape while a modal is open', () => {
    renderShortcuts({
      ...twoWaypoints(),
      selectedNodeIds: ['node-1'],
      modalStack: ['settings'],
      isSettingsModalOpen: true,
    });

    press('Delete');
    press('a', { ctrlKey: true });

    expect(getAppState().rootNodeIds).toEqual(['node-1', 'node-2']);
    expect(getAppState().selectedNodeIds).toEqual(['node-1']);
  });

  describe('UI size', () => {
    it('Ctrl + = / Ctrl + - step the UI size, stopping at the ends, and Ctrl + 0 resets it', () => {
      renderShortcuts();

      press('=', { ctrlKey: true });
      expect(getAppState().uiScale).toBe(1.125);
      press('+', { ctrlKey: true });
      press('+', { ctrlKey: true });
      press('+', { ctrlKey: true });
      expect(getAppState().uiScale).toBe(1.5);

      press('0', { ctrlKey: true });
      expect(getAppState().uiScale).toBe(1);

      press('-', { ctrlKey: true });
      press('-', { ctrlKey: true });
      expect(getAppState().uiScale).toBe(0.9);
    });

    it('works while a modal is open, and keeps the WebView from zooming itself', () => {
      renderShortcuts({ modalStack: ['settings'], isSettingsModalOpen: true });

      const event = new KeyboardEvent('keydown', { key: '=', ctrlKey: true, cancelable: true });
      window.dispatchEvent(event);

      expect(getAppState().uiScale).toBe(1.125);
      expect(event.defaultPrevented).toBe(true);
    });

    it('leaves plain number and minus keys to the canvas tools', () => {
      renderShortcuts();

      press('0');
      press('-');

      expect(getAppState().uiScale).toBe(1);
    });
  });
});
