import { act, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DialogAPI } from '../api';
import { ShortcutManager } from '../components/common/ShortcutManager';
import { WaypointTree } from '../components/ui/trees/WaypointTree';
import { PropertiesPanel } from '../components/ui/properties/PropertiesPanel';
import { PasteAttributesModal } from '../components/ui/modals/PasteAttributesModal';
import { renderWithStore } from '../test/render';
import { getAppState, PAST_WELCOME } from '../test/store';
import { makeGroup, makeLineAnnotation, makePointAnnotation, makeWaypoint, waypointTree } from '../test/fixtures';
import type { OptionsSchema, PipelineMetadata } from '../types/store';
import { pasteAttributes, pasteReport } from './attributeCommands';

const schema: OptionsSchema = {
  options: [
    { name: 'speed', label: 'Speed', type: 'float' },
    { name: 'mode', label: 'Mode', type: 'string' },
  ],
  globals: [],
};

const pipeline: PipelineMetadata = {
  pipeline_id: 'p',
  pipeline_execution_id: 'pe',
  step_id: 's',
  step_execution_id: 'se',
};

const waypoints = () => ({
  optionsSchema: schema,
  ...waypointTree([
    makeWaypoint('src', { name: 'Source', options: { speed: 3, mode: 'fast' } }),
    makeWaypoint('a', { options: { mode: 'keep' } }),
    makeWaypoint('b'),
  ]),
});

const optionsOf = (id: string) => getAppState().nodes[id].options;

describe('copy and paste attributes', () => {
  it('copies with Ctrl+Alt+C and pastes onto the selection with Ctrl+Alt+V, in one undo step', () => {
    renderWithStore(<ShortcutManager />, { ...PAST_WELCOME, ...waypoints() });
    act(() => getAppState().selectNodes(['src']));
    fireEvent.keyDown(window, { key: 'c', code: 'KeyC', ctrlKey: true, altKey: true });
    // The element clipboard (Ctrl+C) is left alone.
    expect(getAppState().attributeClipboard?.source.id).toBe('src');

    act(() => getAppState().selectNodes(['a', 'b']));
    fireEvent.keyDown(window, { key: 'v', code: 'KeyV', ctrlKey: true, altKey: true });

    expect([optionsOf('a'), optionsOf('b')]).toEqual([
      { speed: 3, mode: 'fast' },
      { speed: 3, mode: 'fast' },
    ]);
    expect(Object.keys(getAppState().nodes)).toHaveLength(3);
    act(() => getAppState().undo());
    expect([optionsOf('a'), optionsOf('b')]).toEqual([{ mode: 'keep' }, {}]);
  });

  it('copies from the tree menu and pastes onto the rows it was opened on', async () => {
    const { user } = renderWithStore(<WaypointTree />, {
      ...waypoints(),
      ...waypointTree([
        makeWaypoint('src', { name: 'Source', options: { speed: 3 } }),
        makeGroup('g', ['a', 'b'], { name: 'Group' }),
        makeWaypoint('a'),
        makeWaypoint('b'),
      ]),
    });

    fireEvent.contextMenu(screen.getByText('Source'));
    await user.click(screen.getByRole('menuitem', { name: /Copy Attributes/ }));

    fireEvent.contextMenu(screen.getByText('Group'));
    await user.click(screen.getByRole('menuitem', { name: /^Paste Attributes/ }));

    expect([optionsOf('a'), optionsOf('b')]).toEqual([{ speed: 3 }, { speed: 3 }]);
  });

  it('offers copy only for one waypoint, and paste only once something is copied', () => {
    renderWithStore(<WaypointTree />, { ...waypoints(), ...waypointTree([makeGroup('g', ['a']), makeWaypoint('a')]) });

    fireEvent.contextMenu(screen.getByText('g'));

    expect(screen.getByRole('menuitem', { name: /Copy Attributes/ })).toBeDisabled();
    expect(screen.getByRole('menuitem', { name: /^Paste Attributes/ })).toBeDisabled();
  });

  it('pastes only the attributes left checked in the dialog opened from the Inspector', async () => {
    const { user } = renderWithStore(
      <>
        <PropertiesPanel />
        <PasteAttributesModal />
      </>,
      waypoints(),
    );
    act(() => getAppState().selectNodes(['src']));
    await user.click(screen.getByRole('button', { name: 'Copy Attributes' }));
    expect(screen.getByText('Copied attributes: Source')).toBeInTheDocument();

    act(() => getAppState().selectNodes(['a', 'b']));
    await user.click(screen.getByRole('button', { name: 'Paste Selected Attributes…' }));
    expect(screen.getByText('Choose Attributes to Paste')).toBeInTheDocument();
    expect(screen.getByText('Pastes onto 2 waypoints', { exact: false })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Mode' }));
    await user.click(screen.getByRole('button', { name: 'Paste' }));

    expect([optionsOf('a'), optionsOf('b')]).toEqual([{ speed: 3, mode: 'keep' }, { speed: 3 }]);
    expect(screen.queryByText('Choose Attributes to Paste')).not.toBeInTheDocument();
    expect(getAppState().attributePasteDialog).toBeNull();
  });

  it('pastes how an annotation looks onto annotations, but only its options onto waypoints', async () => {
    renderWithStore(<PasteAttributesModal />, {
      optionsSchema: schema,
      ...waypointTree([makeWaypoint('w')]),
      annotationObjects: {
        l: makeLineAnnotation('l', { color: '#ff0000', options: { mode: 'm' } }),
        p: makePointAnnotation('p'),
      },
      rootAnnotationIds: ['l', 'p'],
      annotationOrder: ['l', 'p'],
    });
    act(() => {
      getAppState().copyAttributes({ kind: 'annotations', ids: ['l'] });
      getAppState().openAttributePasteDialog({ kind: 'nodes', ids: ['w'] });
    });

    expect(screen.getByText('Waypoints take the custom options only')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Color' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));

    expect(getAppState().nodes['w'].options).toEqual({ mode: 'm' });
  });

  it('says what it left out', async () => {
    const message = vi.spyOn(DialogAPI, 'message').mockResolvedValue();
    renderWithStore(<></>, {
      ...waypoints(),
      ...waypointTree([
        makeWaypoint('src', { options: { speed: 3, gone: 1 } }),
        makeWaypoint('a'),
        makeWaypoint('made', { pipeline_metadata: pipeline }),
      ]),
    });
    getAppState().copyAttributes({ kind: 'nodes', ids: ['src'] });

    await pasteAttributes({ onto: { kind: 'nodes', ids: ['a', 'made'] } });

    expect(optionsOf('a')).toEqual({ speed: 3 });
    expect(message).toHaveBeenCalledTimes(1);
    const [text] = message.mock.calls[0];
    expect(text).toContain('1 made by a pipeline were left out');
    expect(text).toContain('Not in the option schema, so not pasted: gone');
  });

  it('pastes in silence when nothing was left out', async () => {
    const message = vi.spyOn(DialogAPI, 'message').mockResolvedValue();
    renderWithStore(<></>, waypoints());
    getAppState().copyAttributes({ kind: 'nodes', ids: ['src'] });

    await pasteAttributes({ onto: { kind: 'nodes', ids: ['a'] } });

    expect(message).not.toHaveBeenCalled();
  });

  it.each([
    {
      result: { changedCount: 0, targetCount: 0, skippedCount: 0, unknownOptions: [] },
      text: 'There is nothing to paste onto.',
    },
    { result: { changedCount: 2, targetCount: 2, skippedCount: 0, unknownOptions: [] }, text: null },
  ])('reports $text', ({ result, text }) => {
    expect(pasteReport(result)).toBe(text);
  });
});
