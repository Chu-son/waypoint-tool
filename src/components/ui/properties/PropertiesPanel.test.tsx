import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PropertiesPanel } from './PropertiesPanel';
import { BackendAPI } from '../../../api';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makeGroup, makePlugin, makeTransform, makeWaypoint, waypointTree } from '../../../test/fixtures';

describe('PropertiesPanel', () => {
  it('shows an empty state when nothing is selected', () => {
    renderWithStore(<PropertiesPanel />);
    expect(screen.getByText(/no item selected/i)).toBeInTheDocument();
  });

  it('edits the X coordinate of the selected waypoint', async () => {
    const { user } = renderWithStore(<PropertiesPanel />, {
      ...waypointTree([makeWaypoint('node-1', { transform: makeTransform(1, 2) })]),
      selectedNodeIds: ['node-1'],
      visibleAttributes: ['index', 'transform'],
    });

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('node-1[0]');

    const xInput = screen.getByDisplayValue('1');
    await user.clear(xInput);
    await user.type(xInput, '15');
    await user.tab();

    expect(getAppState().nodes['node-1'].transform?.x).toBe(15);
    expect(getAppState().nodes['node-1'].transform?.y).toBe(2);
    expect(screen.getByDisplayValue('15')).toBeInTheDocument();
  });

  it('replaces the generated children when a generator is re-generated', async () => {
    const plugin = makePlugin('plugin-1', {
      name: 'Test Generator',
      properties: [{ name: 'count', type: 'float', label: 'Count' }],
    });
    const runPlugin = vi.spyOn(BackendAPI, 'runPlugin').mockResolvedValue([{ x: 10, y: 10, yaw: 0 }]);

    const { user } = renderWithStore(<PropertiesPanel />, {
      ...waypointTree([
        makeWaypoint('gen-1', {
          type: 'generator',
          plugin_id: 'plugin-1',
          transform: undefined,
          generator_params: { properties: { count: 5 } },
          children_ids: ['child-1'],
        }),
        makeWaypoint('child-1', { transform: makeTransform(0, 0) }),
      ]),
      plugins: { 'plugin-1': plugin },
      selectedNodeIds: ['gen-1'],
    });

    expect(screen.getByText('Generator Node')).toBeInTheDocument();
    expect(screen.getByText('Test Generator')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /re-generate path/i }));

    await waitFor(() => expect(getAppState().nodes['child-1']).toBeUndefined());
    expect(runPlugin).toHaveBeenCalledTimes(1);

    const { nodes } = getAppState();
    const newChildren = nodes['gen-1'].children_ids ?? [];
    expect(newChildren).toHaveLength(1);
    expect(nodes[newChildren[0]].transform).toMatchObject({ x: 10, y: 10 });
    expect(nodes['gen-1'].generator_params?.properties).toEqual({ count: 5 });
  });

  it('edits a custom option defined by the options schema', async () => {
    renderWithStore(<PropertiesPanel />, {
      ...waypointTree([makeWaypoint('node-1')]),
      selectedNodeIds: ['node-1'],
      optionsSchema: { options: [{ name: 'speed', label: 'Target Speed', type: 'float', default: 0.5 }], globals: [] },
      visibleAttributes: [],
    });

    expect(screen.getByText('Target Speed')).toBeInTheDocument();

    // 未入力のフィールドはスキーマの既定値と区別され、値としては空のまま
    // プレースホルダとして既定値を示す（実際の値として "0.5" が入っているわけではない）。
    const field = screen.getByLabelText('speed');
    expect(field).toHaveValue(null);
    expect(field).toHaveAttribute('placeholder', 'Default: 0.5');

    fireEvent.change(field, { target: { value: '1.2' } });

    expect(getAppState().nodes['node-1'].options?.speed).toBe(1.2);
  });

  it('shows a summary when several waypoints are selected', () => {
    renderWithStore(<PropertiesPanel />, {
      ...waypointTree([makeWaypoint('node-1'), makeWaypoint('node-2')]),
      selectedNodeIds: ['node-1', 'node-2'],
    });
    expect(screen.getByText(/multiple selected \(2\)/i)).toBeInTheDocument();
  });

  describe('several waypoints', () => {
    const schema = {
      options: [
        { name: 'speed', label: 'Speed', type: 'float' as const, default: 0.5 },
        { name: 'tags', label: 'Tags', type: 'list' as const, item: { type: 'string' as const } },
      ],
      globals: [],
    };
    const several = (a: object, b: object) => ({
      ...waypointTree([
        makeWaypoint('a', { transform: makeTransform(1, 2), ...a }),
        makeWaypoint('b', { transform: makeTransform(1, 5), ...b }),
      ]),
      selectedNodeIds: ['a', 'b'],
      optionsSchema: schema,
    });
    const optionsOf = (id: string) => getAppState().nodes[id].options;

    it('shows a value they share, and sets an edit on all of them in one undo step', async () => {
      const { user } = renderWithStore(
        <PropertiesPanel />,
        several({ options: { speed: 1 } }, { options: { speed: 1 } }),
      );
      const field = screen.getByLabelText('speed');
      expect(field).toHaveValue(1);

      await user.clear(field);
      await user.type(field, '2');
      await user.tab();

      expect([optionsOf('a'), optionsOf('b')]).toEqual([{ speed: 2 }, { speed: 2 }]);
      getAppState().undo();
      expect([optionsOf('a'), optionsOf('b')]).toEqual([{ speed: 1 }, { speed: 1 }]);
    });

    it('shows a value that differs as Mixed, and sets what is entered on all of them', () => {
      renderWithStore(<PropertiesPanel />, several({ options: { speed: 1 } }, { options: { speed: 3 } }));
      const field = screen.getByLabelText('speed');
      expect(field).toHaveValue(null);
      expect(field).toHaveAttribute('placeholder', 'Mixed');

      fireEvent.change(field, { target: { value: '4' } });

      expect([optionsOf('a'), optionsOf('b')]).toEqual([{ speed: 4 }, { speed: 4 }]);
    });

    it('unsets a value that differs on all of them at once', async () => {
      const { user } = renderWithStore(<PropertiesPanel />, several({ options: { speed: 1 } }, {}));

      const resets = screen.getAllByRole('button', { name: 'Reset all to default (unset)' });
      await user.click(resets[0]);

      expect([optionsOf('a'), optionsOf('b')]).toEqual([{}, {}]);
      expect(screen.getByLabelText('speed')).toHaveAttribute('placeholder', 'Default: 0.5');
    });

    it('overwrites a structured value that differs, starting from empty', async () => {
      const { user } = renderWithStore(
        <PropertiesPanel />,
        several({ options: { tags: ['x'] } }, { options: { tags: ['y', 'z'] } }),
      );
      expect(screen.getByText('The selected values differ')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Enter tags for all selected' }));
      await user.click(screen.getByRole('button', { name: /Add Item/ }));
      await user.type(screen.getByLabelText('tags[0]'), 'w');

      expect([optionsOf('a'), optionsOf('b')]).toEqual([{ tags: ['w'] }, { tags: ['w'] }]);
      expect(screen.queryByText('The selected values differ')).not.toBeInTheDocument();
    });

    it('edits the waypoints inside a selected group too, and says how many it sets', () => {
      renderWithStore(<PropertiesPanel />, {
        ...waypointTree([makeWaypoint('a'), makeGroup('g', ['b']), makeWaypoint('b')]),
        selectedNodeIds: ['a', 'g'],
        optionsSchema: schema,
      });
      expect(screen.getByText(/Sets 2 waypoints/)).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('speed'), { target: { value: '7' } });

      expect([optionsOf('a'), optionsOf('b')]).toEqual([{ speed: 7 }, { speed: 7 }]);
    });

    it('shows the coordinates they share and leaves the others empty', () => {
      renderWithStore(<PropertiesPanel />, several({}, {}));
      expect(screen.getByRole('textbox', { name: 'X (m)' })).toHaveValue('1');
      const y = screen.getByRole('textbox', { name: 'Y (m)' });
      expect(y).toHaveValue('');
      expect(y).toHaveAttribute('placeholder', 'Mixed');

      fireEvent.change(y, { target: { value: '3' } });

      expect(getAppState().nodes['a'].transform?.y).toBe(3);
      expect(getAppState().nodes['b'].transform?.y).toBe(3);
    });
  });

  describe('name', () => {
    it('renames the waypoint from the Name field in one undo step, and puts the draft back on Escape', async () => {
      const { user } = renderWithStore(<PropertiesPanel />, {
        ...waypointTree([makeWaypoint('wp-1')]),
        selectedNodeIds: ['wp-1'],
      });

      const field = screen.getByRole('textbox', { name: 'Name' });
      await user.clear(field);
      await user.type(field, 'Dock{Enter}');

      expect(getAppState().nodes['wp-1'].name).toBe('Dock');
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Dock[0]');

      await user.type(field, ' 2');
      fireEvent.keyDown(field, { key: 'Escape' });
      expect(field).toHaveValue('Dock');
      expect(getAppState().nodes['wp-1'].name).toBe('Dock');

      getAppState().undo();
      expect(getAppState().nodes['wp-1'].name).toBe('wp-1');
    });

    it('shows an unnamed waypoint as "Waypoint", also in Japanese, after its name is cleared', async () => {
      const { user } = renderWithStore(<PropertiesPanel />, {
        ...waypointTree([makeWaypoint('wp-1')]),
        selectedNodeIds: ['wp-1'],
        language: 'ja',
      });

      const field = screen.getByRole('textbox', { name: '名前' });
      await user.clear(field);
      await user.tab();

      expect(getAppState().nodes['wp-1'].name).toBeUndefined();
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Waypoint[0]');
      expect(field).toHaveAttribute('placeholder', 'Waypoint');
    });
  });

  it('shows the transform relative to the previous waypoint in traversal order, across groups', () => {
    renderWithStore(<PropertiesPanel />, {
      ...waypointTree([
        makeWaypoint('wp-1', { transform: makeTransform(0, 0) }),
        makeGroup('grp-1', ['wp-2']),
        makeWaypoint('wp-2', { transform: makeTransform(5, 0) }),
      ]),
      selectedNodeIds: ['wp-2'],
      visibleAttributes: ['transform'],
    });

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('wp-2[1]');
    expect(screen.getByText('Transform (Relative to Prev)')).toBeInTheDocument();
  });

  describe('collapsible groups', () => {
    const selectedWaypoint = () => ({
      ...waypointTree([makeWaypoint('node-1', { transform: makeTransform(1.25, 2) })]),
      selectedNodeIds: ['node-1'],
      isDirty: false,
    });

    it('collapses a group from its header and expands it again', async () => {
      const { user } = renderWithStore(<PropertiesPanel />, selectedWaypoint());
      const header = screen.getByRole('button', { name: 'Transform (World)' });
      expect(header).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByDisplayValue('1.25')).toBeInTheDocument();

      await user.click(header);

      expect(header).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByDisplayValue('1.25')).not.toBeInTheDocument();
      // The other groups stay as they were.
      expect(screen.getByRole('button', { name: 'Index' })).toHaveAttribute('aria-expanded', 'true');

      await user.click(header);
      expect(screen.getByDisplayValue('1.25')).toBeInTheDocument();
    });

    it('keeps a group collapsed when the Inspector is shown again, without touching the project', async () => {
      const { user, unmount } = renderWithStore(<PropertiesPanel />, selectedWaypoint());
      await user.click(screen.getByRole('button', { name: 'Transform (World)' }));
      unmount();

      renderWithStore(<PropertiesPanel />, {
        ...selectedWaypoint(),
        collapsedInspectorGroups: getAppState().collapsedInspectorGroups,
      });

      expect(screen.getByRole('button', { name: 'Transform (World)' })).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByDisplayValue('1.25')).not.toBeInTheDocument();
      expect(getAppState().isDirty).toBe(false);
    });

    it('still toggles canvas visibility from the header band of a group', async () => {
      const { user } = renderWithStore(<PropertiesPanel />, { ...selectedWaypoint(), visibleAttributes: [] });

      await user.click(screen.getByRole('button', { name: 'Toggle Transform on Canvas' }));

      expect(getAppState().visibleAttributes).toContain('transform');
      expect(screen.getByRole('button', { name: 'Transform (World)' })).toHaveAttribute('aria-expanded', 'true');
    });
  });
});
