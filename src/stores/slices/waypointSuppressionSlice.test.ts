import { describe, it, expect, beforeEach } from 'vitest';
import { getAppState, resetAppStore } from '../../test/store';
import { makeGroup, makeWaypoint, waypointTree } from '../../test/fixtures';
import { getActiveWaypointIds } from '../../utils/treeUtils';
import { differsFromWaypointSet, undecidedWaypointIds } from '../../utils/waypointSuppressionSets';

const route = () => getActiveWaypointIds(getAppState().rootNodeIds, getAppState().nodes);
const setNamed = (name: string) => getAppState().waypointSuppressionSets.find((s) => s.name === name)!;
const suppress = (...ids: string[]) => getAppState().setNodesSuppressed(ids, true);
const release = (...ids: string[]) => getAppState().setNodesSuppressed(ids, false);

describe('waypoint suppression sets', () => {
  beforeEach(() => {
    resetAppStore(
      waypointTree([
        makeWaypoint('a'),
        makeGroup('detour', ['d1', 'd2']),
        makeWaypoint('d1'),
        makeWaypoint('d2'),
        makeWaypoint('b'),
        makeWaypoint('gen', { type: 'generator', children_ids: ['g1'] }),
        makeWaypoint('g1'),
      ]),
    );
  });

  it('switches the route between two saved variants', () => {
    suppress('detour');
    getAppState().saveWaypointSuppressionSet('Direct');
    release('detour');
    suppress('b');
    getAppState().saveWaypointSuppressionSet('Via detour');

    getAppState().applyWaypointSuppressionSet(setNamed('Direct').id);
    expect(route()).toEqual(['a', 'b', 'g1']);

    getAppState().applyWaypointSuppressionSet(setNamed('Via detour').id);
    expect(route()).toEqual(['a', 'd1', 'd2', 'g1']);
    expect(getAppState().activeWaypointSuppressionSetId).toBe(setNamed('Via detour').id);
  });

  it('leaves generator children out of a set, so their own flag stays as it is when a set is applied', () => {
    getAppState().saveWaypointSuppressionSet('Everything');
    expect(Object.keys(setNamed('Everything').suppressed)).not.toContain('g1');

    suppress('g1');
    getAppState().applyWaypointSuppressionSet(setNamed('Everything').id);
    expect(getAppState().nodes['g1'].suppressed).toBe(true);
  });

  it('keeps the flag of a waypoint added after the set was saved, and reports it as not in the set', () => {
    getAppState().saveWaypointSuppressionSet('Saved');
    getAppState().addNodes([makeWaypoint('late', { suppressed: true })]);

    getAppState().applyWaypointSuppressionSet(setNamed('Saved').id);

    expect(getAppState().nodes['late'].suppressed).toBe(true);
    expect(undecidedWaypointIds(setNamed('Saved'), getAppState())).toEqual(['late']);
  });

  it('tells when the tree has been changed by hand since the set was applied', () => {
    getAppState().saveWaypointSuppressionSet('Saved');
    expect(differsFromWaypointSet(setNamed('Saved'), getAppState())).toBe(false);

    suppress('a');
    expect(differsFromWaypointSet(setNamed('Saved'), getAppState())).toBe(true);

    getAppState().overwriteWaypointSuppressionSet(setNamed('Saved').id);
    expect(differsFromWaypointSet(setNamed('Saved'), getAppState())).toBe(false);
  });

  it('undoes applying a set in one step, and re-applying the set in effect records nothing', () => {
    getAppState().saveWaypointSuppressionSet('All on');
    suppress('a', 'b');

    getAppState().applyWaypointSuppressionSet(setNamed('All on').id);
    expect(route()).toEqual(['a', 'd1', 'd2', 'b', 'g1']);
    const undoDepth = getAppState().historyPast.length;
    getAppState().applyWaypointSuppressionSet(setNamed('All on').id);
    expect(getAppState().historyPast.length).toBe(undoDepth);

    getAppState().undo();
    expect(route()).toEqual(['d1', 'd2', 'g1']);
  });

  it('gives a new set a unique name, and clears the active set when it is deleted', () => {
    getAppState().saveWaypointSuppressionSet('Variant');
    const second = getAppState().saveWaypointSuppressionSet('Variant');
    expect(getAppState().waypointSuppressionSets.map((s) => s.name)).toEqual(['Variant', 'Variant (2)']);

    getAppState().renameWaypointSuppressionSet(second, 'Night');
    expect(getAppState().waypointSuppressionSets.map((s) => s.name)).toEqual(['Variant', 'Night']);

    getAppState().deleteWaypointSuppressionSet(second);
    expect(getAppState().waypointSuppressionSets.map((s) => s.name)).toEqual(['Variant']);
    expect(getAppState().activeWaypointSuppressionSetId).toBeNull();
  });
});
