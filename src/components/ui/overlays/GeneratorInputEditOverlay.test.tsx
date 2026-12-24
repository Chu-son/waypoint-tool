import { describe, it, expect } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { GeneratorInputEditOverlay } from './GeneratorInputEditOverlay';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makePlugin, makeTransform, makeWaypoint, waypointTree } from '../../../test/fixtures';

const plugin = makePlugin('test-gen', {
  name: 'Test Generator',
  inputs: [
    { id: 'goal', name: 'goal', label: 'Goal', type: 'point' },
    { id: 'area', name: 'area', label: 'Area', type: 'rectangle' },
  ],
});
const goal = { x: 1, y: 2, qx: 0, qy: 0, qz: 0, qw: 1 };
const area = { center: { x: 0, y: 0 }, width: 2, height: 2, yaw: 0 };

/** A generator run with `goal` and `area`, selected with those inputs loaded, as its inspector leaves them. */
function renderOverlay() {
  const generator = makeWaypoint('gen-1', {
    type: 'generator',
    plugin_id: 'test-gen',
    transform: undefined,
    children_ids: ['child-1'],
    generator_params: { properties: {}, interaction_data: { goal, area } },
  });
  const view = renderWithStore(<GeneratorInputEditOverlay />, {
    ...waypointTree([generator, makeWaypoint('child-1', { transform: makeTransform(1, 2, 0) })]),
    plugins: { [plugin.id]: plugin },
    pluginInteractionData: { goal, area },
  });
  act(() => getAppState().selectNodes(['gen-1']));
  return view;
}

const startEditing = (inputKey = 'goal') =>
  act(() => getAppState().transitionToMode({ mode: 'generator_input_edit', nodeId: 'gen-1', inputKey }));

describe('GeneratorInputEditOverlay', () => {
  it('shows only while the inputs of a generator are edited, naming the input a press places', () => {
    renderOverlay();
    expect(screen.queryByRole('button', { name: /Done/ })).not.toBeInTheDocument();

    startEditing();

    expect(screen.getByText('Edit Generator Inputs')).toBeInTheDocument();
    expect(screen.getByText('(Goal)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Done/ })).toBeInTheDocument();
  });

  it('shows Japanese text when the language is Japanese', () => {
    renderOverlay();
    act(() => getAppState().setLanguage('ja'));
    startEditing();

    expect(screen.getByText('ジェネレーターの入力を編集')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /完了/ })).toBeInTheDocument();
  });

  it('tells that moved inputs wait for a regeneration', () => {
    renderOverlay();
    startEditing();
    expect(screen.queryByText('Not applied (regenerate to apply)')).not.toBeInTheDocument();

    act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 5 }));

    expect(screen.getByText('Not applied (regenerate to apply)')).toBeInTheDocument();
  });

  it('ends editing with Done, keeping the moved inputs and the generator selected', () => {
    renderOverlay();
    startEditing();
    act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 5 }));

    fireEvent.click(screen.getByRole('button', { name: /Done/ }));

    expect(getAppState().appMode.mode).toBe('select');
    expect(getAppState().selectedNodeIds).toEqual(['gen-1']);
    expect(getAppState().pluginInteractionData.goal).toEqual({ ...goal, x: 5 });
    expect(screen.queryByRole('button', { name: /Done/ })).not.toBeInTheDocument();
  });

  it('ends editing with Cancel, putting every input back as it was when editing began', () => {
    renderOverlay();
    // Typed in the inspector before editing on the canvas: Cancel keeps it.
    act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 3 }));
    startEditing();
    act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 5 }));
    // Another input of the same generator, edited in the same session.
    startEditing('area');
    act(() => getAppState().updatePluginInteractionData('area', { ...area, width: 6 }));

    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }));

    expect(getAppState().appMode.mode).toBe('select');
    expect(getAppState().selectedNodeIds).toEqual(['gen-1']);
    expect(getAppState().pluginInteractionData).toMatchObject({ goal: { ...goal, x: 3 }, area });
  });
});
