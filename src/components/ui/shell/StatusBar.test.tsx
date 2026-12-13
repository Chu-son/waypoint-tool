import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { StatusBar } from './StatusBar';
import { BackendAPI, DialogAPI } from '../../../api';
import { renderWithStore } from '../../../test/render';
import { getAppState, PAST_WELCOME } from '../../../test/store';
import { layerStackState, makeMap, makeTransform, makeWaypoint, waypointTree } from '../../../test/fixtures';
import type { AppState } from '../../../stores/appStore';

const renderStatusBar = (state: Partial<AppState> = {}) =>
  renderWithStore(<StatusBar />, {
    ...PAST_WELCOME,
    ...waypointTree([
      makeWaypoint('wp-1', { name: 'wp_01', transform: makeTransform(0, 0) }),
      makeWaypoint('wp-2', { name: 'wp_02', transform: makeTransform(3, 4) }),
    ]),
    cursorPosition: { x: 1.234, y: 5.678 },
    // 30 px/m shows a 0.05 m/px map at 1.5 times its size.
    mapScale: 30,
    ...layerStackState(makeMap('map-1')),
    enableSnapping: true,
    ...state,
  });

describe('StatusBar', () => {
  it('shows the tool, cursor position, zoom, resolution and snapping state', () => {
    renderStatusBar();
    expect(screen.getByText('Select Tool')).toBeInTheDocument();
    expect(screen.getByText(/1.234m/)).toBeInTheDocument();
    expect(screen.getByText('150%')).toBeInTheDocument();
    expect(screen.getByText('0.050m/px')).toBeInTheDocument();
    expect(screen.getByText('Snap')).toBeInTheDocument();
  });

  it('counts the zoom from the reference resolution of the app settings, not from the active map', () => {
    renderStatusBar({ ...layerStackState(makeMap('map-1', { info: { resolution: 0.1, origin: [0, 0, 0] } })) });
    expect(screen.getByText('150%')).toBeInTheDocument();

    act(() => getAppState().setZoomReferenceResolution(0.1));
    expect(screen.getByText('300%')).toBeInTheDocument();
  });

  it('returns from waypoint-add mode to select mode via the Esc button', () => {
    renderStatusBar();
    act(() => getAppState().transitionToMode({ mode: 'waypoint_add' }));
    expect(screen.getByText('Add Waypoint')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Esc or click: Back to Select'));

    expect(getAppState().appMode.mode).toBe('select');
    expect(screen.getByText('Select Tool')).toBeInTheDocument();
  });

  it('shows the selected waypoint and clears the selection via the Esc button', () => {
    renderStatusBar();
    act(() => getAppState().selectNodes(['wp-1']));
    expect(screen.getByText('Node selected "wp_01"')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Esc or click: Deselect'));

    expect(getAppState().selectedNodeIds).toEqual([]);
  });

  it('shows the UI size apart from the map zoom, and switches it from its menu', async () => {
    const { user } = renderStatusBar({ uiScale: 1.125 });
    const button = screen.getByRole('button', { name: /UI 112\.5%/ });
    expect(screen.getByText('150%')).toHaveAttribute('title', expect.stringContaining('Map zoom'));

    await user.click(button);
    expect(screen.getByRole('menuitem', { name: /112\.5%/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitem', { name: /^100%/ })).toHaveTextContent('Ctrl+0');
    await user.click(screen.getByRole('menuitem', { name: /^150%/ }));

    expect(getAppState().uiScale).toBe(1.5);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /UI 150%/ })).toBeInTheDocument();

    // A second press on the button closes the open menu.
    await user.click(screen.getByRole('button', { name: /UI 150%/ }));
    await user.click(screen.getByRole('button', { name: /UI 150%/ }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('toggles snapping', () => {
    renderStatusBar();
    fireEvent.click(screen.getByRole('button', { name: /snap/i }));
    expect(getAppState().enableSnapping).toBe(false);
  });

  it('requests a fit-to-maps from the Fit button', () => {
    renderStatusBar({ shouldFitToMaps: 0 });
    fireEvent.click(screen.getByRole('button', { name: /fit/i }));
    expect(getAppState().shouldFitToMaps).toBeGreaterThan(0);
  });

  it('saves the project from the unsaved-changes badge', async () => {
    vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);
    const save = vi.spyOn(BackendAPI, 'saveProject').mockResolvedValue();
    renderStatusBar({ isDirty: true, currentProjectPath: '/work/site.wptroj' });

    fireEvent.click(screen.getByRole('button', { name: /Unsaved/ }));

    await waitFor(() => expect(save).toHaveBeenCalledWith('/work/site.wptroj', expect.anything()));
  });

  it('follows the language: the mode, the Esc action and the counters switch together', () => {
    renderStatusBar({ language: 'ja' });
    expect(screen.getByText('選択ツール')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /スナップ/ })).toBeInTheDocument();

    act(() => getAppState().selectNodes(['wp-1']));
    expect(screen.getByText('ノード選択中 "wp_01"')).toBeInTheDocument();
    expect(screen.getByTitle('Esc キーまたはクリックで「選択を解除」')).toBeInTheDocument();

    act(() => getAppState().setLanguage('en'));
    expect(screen.getByText('Node selected "wp_01"')).toBeInTheDocument();
    expect(screen.getByText('2 WP')).toBeInTheDocument();
  });
});
