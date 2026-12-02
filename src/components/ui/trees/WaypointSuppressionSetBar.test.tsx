import { act, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { WaypointSuppressionSetBar } from './WaypointSuppressionSetBar';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makeWaypoint, waypointTree } from '../../../test/fixtures';

const tree = () => waypointTree([makeWaypoint('a'), makeWaypoint('b')]);
const picker = () => screen.getByRole('combobox', { name: /waypoint suppression set/i });

describe('WaypointSuppressionSetBar', () => {
  it('shows nothing while there are no waypoints and no sets', () => {
    renderWithStore(<WaypointSuppressionSetBar />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('saves the current suppression under a name and selects it', async () => {
    const { user } = renderWithStore(<WaypointSuppressionSetBar />, tree());
    act(() => getAppState().setNodesSuppressed(['b'], true));

    await user.click(screen.getByRole('button', { name: /save suppression as new set/i }));
    await user.keyboard('Short{Enter}');

    expect(picker()).toHaveDisplayValue('Short');
    expect(getAppState().waypointSuppressionSets[0].suppressed).toEqual({ a: false, b: true });
  });

  it('applies the set chosen in the list, and marks it modified after a change by hand', async () => {
    const { user } = renderWithStore(<WaypointSuppressionSetBar />, tree());
    act(() => {
      getAppState().setNodesSuppressed(['b'], true);
      getAppState().saveWaypointSuppressionSet('Short');
      getAppState().setNodesSuppressed(['b'], false);
      getAppState().saveWaypointSuppressionSet('Full');
    });

    await user.selectOptions(picker(), 'Short');
    expect(getAppState().nodes['b'].suppressed).toBe(true);

    act(() => getAppState().setNodesSuppressed(['a'], true));
    expect(picker()).toHaveDisplayValue('Short (modified)');
  });

  it('warns about waypoints added after the set was saved and updates the set from the warning', async () => {
    const { user } = renderWithStore(<WaypointSuppressionSetBar />, tree());
    act(() => {
      getAppState().saveWaypointSuppressionSet('Short');
      getAppState().addNodes([makeWaypoint('late')]);
    });

    expect(screen.getByText('1 item(s) not in this set')).toBeInTheDocument();
    expect(picker()).toHaveDisplayValue('Short (needs update)');

    await user.click(screen.getByRole('button', { name: 'Update' }));
    expect(getAppState().waypointSuppressionSets[0].suppressed).toHaveProperty('late', false);
    expect(screen.queryByText('1 item(s) not in this set')).not.toBeInTheDocument();
  });
});
