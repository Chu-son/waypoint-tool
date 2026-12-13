import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { GeneratorNodePanel } from './GeneratorNodePanel';
import { BackendAPI, DialogAPI } from '../../../api';
import { renderWithStore, typeInto } from '../../../test/render';
import { useAppStore } from '../../../stores/appStore';
import type { WaypointNode } from '../../../types/store';
import { getAppState } from '../../../test/store';
import { makePlugin, makeTransform, makeWaypoint, waypointTree } from '../../../test/fixtures';
import { quaternionToYaw } from '../../../utils/transformUtils';

const CONFLICT_TITLE = 'Manual Edits Found: Confirm Regeneration';
const plugin = makePlugin('test-gen', { name: 'Test Generator', category: 'waypoint_generator' });

/** A generator whose single generated waypoint (baseline 1, 2, yaw 0) now sits at `current`. */
function renderGenerator(current = makeTransform(1, 2, 0)) {
  const generator = makeWaypoint('gen-1', {
    type: 'generator',
    plugin_id: 'test-gen',
    transform: undefined,
    children_ids: ['child-1'],
    baseline_waypoints: [{ transform: makeTransform(1, 2, 0) }],
  });
  return renderWithStore(<GeneratorNodePanel node={generator} />, {
    ...waypointTree([generator, makeWaypoint('child-1', { transform: current })]),
    plugins: { [plugin.id]: plugin },
  });
}

const generatedChild = () => {
  const { nodes } = getAppState();
  const [id] = nodes['gen-1'].children_ids ?? [];
  return nodes[id];
};

describe('GeneratorNodePanel', () => {
  beforeEach(() => {
    vi.spyOn(BackendAPI, 'runPlugin').mockResolvedValue([{ x: 1, y: 2, yaw: 0 }]);
  });

  it('warns when the generator plugin is not loaded', () => {
    const orphan = makeWaypoint('gen-1', { type: 'generator', plugin_id: 'missing-plugin' });
    renderWithStore(<GeneratorNodePanel node={orphan} />, waypointTree([orphan]));
    expect(screen.getByText('Plugin Not Loaded')).toBeInTheDocument();
  });

  it('regenerates immediately when the generated waypoints were not edited', async () => {
    renderGenerator();

    fireEvent.click(screen.getByText('Re-Generate Path'));

    await waitFor(() => expect(getAppState().nodes['child-1']).toBeUndefined());
    expect(BackendAPI.runPlugin).toHaveBeenCalledTimes(1);
    expect(generatedChild().transform).toMatchObject({ x: 1, y: 2 });
    expect(screen.queryByText(CONFLICT_TITLE)).not.toBeInTheDocument();
  });

  describe('when generated waypoints were edited by hand', () => {
    it('asks before regenerating, and can re-apply the edits to the new result', async () => {
      renderGenerator(makeTransform(1.5, 2.2, 0.3));

      fireEvent.click(screen.getByText('Re-Generate Path'));
      expect(await screen.findByText(CONFLICT_TITLE)).toBeInTheDocument();
      expect(screen.getByText(/, 1 have manual changes/)).toBeInTheDocument();
      expect(BackendAPI.runPlugin).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText('Stash and Apply'));

      await waitFor(() => expect(getAppState().nodes['child-1']).toBeUndefined());
      const { transform } = generatedChild();
      expect(transform?.x).toBeCloseTo(1.5);
      expect(transform?.y).toBeCloseTo(2.2);
      expect(quaternionToYaw(transform)).toBeCloseTo(0.3);
    });

    it('can discard the edits and regenerate from scratch', async () => {
      renderGenerator(makeTransform(2, 2, 0));

      fireEvent.click(screen.getByText('Re-Generate Path'));
      fireEvent.click(await screen.findByText('Discard Edits and Regenerate'));

      await waitFor(() => expect(getAppState().nodes['child-1']).toBeUndefined());
      expect(generatedChild().transform).toMatchObject({ x: 1, y: 2 });
    });

    it('can cancel, keeping the edited waypoints', async () => {
      renderGenerator(makeTransform(2, 2, 0));

      fireEvent.click(screen.getByText('Re-Generate Path'));
      fireEvent.click(await screen.findByText('Cancel Regeneration'));

      await waitFor(() => expect(screen.queryByText(CONFLICT_TITLE)).not.toBeInTheDocument());
      expect(BackendAPI.runPlugin).not.toHaveBeenCalled();
      expect(getAppState().nodes['child-1'].transform).toMatchObject({ x: 2, y: 2 });
    });
  });

  describe('editing an input on the canvas', () => {
    const goalPlugin = makePlugin('test-gen', {
      name: 'Test Generator',
      inputs: [
        { id: 'goal', name: 'goal', label: 'Goal', type: 'point' },
        { id: 'via', name: 'via', label: 'Via', type: 'waypoint' },
      ],
    });
    const goal = { x: 1, y: 2, qx: 0, qy: 0, qz: 0, qw: 1 };

    /** The panel of the generator as the store holds it, as the inspector shows it. */
    function StoredGenerator() {
      const node = useAppStore((state) => state.nodes['gen-1']);
      return <GeneratorNodePanel node={node} />;
    }

    function renderEditable(overrides: Partial<WaypointNode> = {}) {
      const generator = makeWaypoint('gen-1', {
        type: 'generator',
        plugin_id: 'test-gen',
        transform: undefined,
        children_ids: ['child-1'],
        baseline_waypoints: [{ transform: makeTransform(1, 2, 0) }],
        generator_params: { properties: {}, interaction_data: { goal } },
        ...overrides,
      });
      const view = renderWithStore(<StoredGenerator />, {
        ...waypointTree([generator, makeWaypoint('child-1', { transform: makeTransform(1, 2, 0) })]),
        plugins: { [goalPlugin.id]: goalPlugin },
      });
      act(() => getAppState().selectNodes(['gen-1']));
      return view;
    }

    it('offers editing on the canvas for coordinate inputs only', () => {
      renderEditable();

      expect(screen.getAllByRole('button', { name: 'Edit on canvas' })).toHaveLength(1);
    });

    it('starts editing the input on the canvas, and ends it with Done, keeping the generator selected', () => {
      renderEditable();
      expect(screen.getByText('Base Pose')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Edit on canvas' }));
      expect(getAppState().appMode).toEqual({ mode: 'generator_input_edit', nodeId: 'gen-1', inputKey: 'goal' });
      // The base pose is not moved meanwhile.
      expect(screen.queryByText('Base Pose')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      expect(getAppState().appMode.mode).toBe('select');
      expect(getAppState().selectedNodeIds).toEqual(['gen-1']);
    });

    it('marks an input changed since the last run until it is regenerated', async () => {
      renderEditable();
      expect(screen.queryByText('Not applied (regenerate to apply)')).not.toBeInTheDocument();

      act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 5 }));
      expect(screen.getByText('Not applied (regenerate to apply)')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Re-Generate Path'));
      await waitFor(() => expect(screen.queryByText('Not applied (regenerate to apply)')).not.toBeInTheDocument());
      expect(getAppState().nodes['gen-1'].generator_params?.interaction_data.goal).toMatchObject({ x: 5 });
    });

    it('records values typed while editing as one undo step per input, apart from the drags around them', () => {
      renderEditable();
      fireEvent.click(screen.getByRole('button', { name: 'Edit on canvas' }));
      act(() => {
        // A drag on the canvas records the value before it.
        getAppState().recordGeneratorInputEdit({ goal: getAppState().pluginInteractionData.goal });
        getAppState().updatePluginInteractionData('goal', { ...goal, x: 2 });
      });

      typeInto(screen.getByLabelText('X (m)'), '3', '4');
      typeInto(screen.getByLabelText('Y (m)'), '6');
      expect(getAppState().pluginInteractionData.goal).toMatchObject({ x: 4, y: 6 });

      act(() => getAppState().undo());
      expect(getAppState().pluginInteractionData.goal).toMatchObject({ x: 2, y: 2 });
      act(() => getAppState().undo());
      expect(getAppState().pluginInteractionData.goal).toMatchObject({ x: 1, y: 2 });
      expect(getAppState().historyPast).toHaveLength(0);
    });

    describe('the reference pose after regenerating', () => {
      const basePose = { x: 9, y: 9, yaw: 0.5 };

      it('goes back to the centre of the new output when an input was placed anew', async () => {
        renderEditable({ base_pose: basePose });
        act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 5 }));

        fireEvent.click(screen.getByText('Re-Generate Path'));

        await waitFor(() => expect(getAppState().nodes['child-1']).toBeUndefined());
        expect(getAppState().nodes['gen-1'].base_pose).toBeUndefined();
      });

      it('stays when the inputs are the ones the output was made with', async () => {
        renderEditable({ base_pose: basePose });

        fireEvent.click(screen.getByText('Re-Generate Path'));

        await waitFor(() => expect(getAppState().nodes['child-1']).toBeUndefined());
        expect(getAppState().nodes['gen-1'].base_pose).toEqual(basePose);
      });
    });
  });

  describe('Restore Original', () => {
    const RESTORE = 'Restore Original';

    /** A generator that replaced one group holding one waypoint; its generated waypoint now sits at `current`. */
    function renderRestorable(current = makeTransform(1, 2, 0), withSnapshot = true) {
      const generator = makeWaypoint('gen-1', {
        type: 'generator',
        plugin_id: 'test-gen',
        transform: undefined,
        children_ids: ['child-1'],
        baseline_waypoints: [{ transform: makeTransform(1, 2, 0) }],
        source_snapshot: withSnapshot
          ? {
              topLevelIds: ['orig-group'],
              nodes: {
                'orig-group': makeWaypoint('orig-group', {
                  type: 'group',
                  name: 'Original Group',
                  transform: undefined,
                  children_ids: ['orig-wp'],
                }),
                'orig-wp': makeWaypoint('orig-wp', { name: 'Original Waypoint' }),
              },
            }
          : undefined,
      });
      return renderWithStore(<GeneratorNodePanel node={generator} />, {
        ...waypointTree([generator, makeWaypoint('child-1', { transform: current })]),
        plugins: { [plugin.id]: plugin },
      });
    }

    const rootNames = () => getAppState().rootNodeIds.map((id) => getAppState().nodes[id].name);

    it('is offered only for generators that kept their original range', () => {
      renderRestorable(makeTransform(1, 2, 0), false);
      expect(screen.queryByText(RESTORE)).not.toBeInTheDocument();
    });

    it('brings the original group back without asking when nothing was edited', async () => {
      const ask = vi.spyOn(DialogAPI, 'ask');
      renderRestorable();

      fireEvent.click(screen.getByText(RESTORE));

      await waitFor(() => expect(rootNames()).toEqual(['Original Group']));
      expect(ask).not.toHaveBeenCalled();
      const group = getAppState().nodes[getAppState().rootNodeIds[0]];
      expect(getAppState().nodes[group.children_ids![0]].name).toBe('Original Waypoint');
    });

    it('asks before throwing away hand edits, and keeps the generator if declined', async () => {
      const ask = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(false);
      renderRestorable(makeTransform(5, 5, 0));

      fireEvent.click(screen.getByText(RESTORE));

      await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      expect(getAppState().rootNodeIds).toEqual(['gen-1']);
    });

    it('restores after the user confirms discarding hand edits', async () => {
      vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);
      renderRestorable(makeTransform(5, 5, 0));

      fireEvent.click(screen.getByText(RESTORE));

      await waitFor(() => expect(rootNames()).toEqual(['Original Group']));
    });
  });
});
