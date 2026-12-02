import { describe, it, expect } from 'vitest';
import { makeGroup, makeWaypoint, waypointTree } from '../test/fixtures';
import { nodesWithSuppressionSet, suppressionSetTargetIds, undecidedWaypointIds } from './waypointSuppressionSets';

const tree = waypointTree([
  makeGroup('grp', ['in-1', 'gen']),
  makeWaypoint('in-1'),
  makeWaypoint('gen', { type: 'generator', children_ids: ['child'] }),
  makeWaypoint('child'),
  makeWaypoint('wp'),
]);

describe('waypoint suppression sets', () => {
  it('can decide on groups, generators and waypoints, but not on generator children', () => {
    expect(suppressionSetTargetIds(tree)).toEqual(['grp', 'in-1', 'gen', 'wp']);
  });

  it('does not count what sits under a group the set suppresses as undecided', () => {
    const set = { id: 's', name: 'S', suppressed: { grp: true } };
    expect(undecidedWaypointIds(set, tree)).toEqual(['wp']);
  });

  it('returns the same nodes when the set changes nothing, and ignores entries for nodes that are gone', () => {
    const set = { id: 's', name: 'S', suppressed: { wp: false, gone: true } };
    expect(nodesWithSuppressionSet(set, tree)).toBe(tree.nodes);

    const applied = nodesWithSuppressionSet({ ...set, suppressed: { wp: true } }, tree);
    expect(applied.wp.suppressed).toBe(true);
    expect(applied['in-1']).toBe(tree.nodes['in-1']);
    expect(applied.gone).toBeUndefined();
  });
});
