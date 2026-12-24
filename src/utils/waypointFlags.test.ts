import { describe, it, expect } from 'vitest';
import type { WaypointNode } from '../types/waypoint';
import { effectiveWaypointFlags, flagsOf, isWaypointCanvasSelectable, isWaypointDrawn } from './waypointFlags';

const nodes: Record<string, WaypointNode> = {
  plain: { id: 'plain', type: 'manual' },
  grp: { id: 'grp', type: 'group', suppressed: true, children_ids: ['inner', 'gen'] },
  inner: { id: 'inner', type: 'manual', hidden: true },
  gen: { id: 'gen', type: 'generator', children_ids: ['child'] },
  child: { id: 'child', type: 'manual' },
};
const rootIds = ['plain', 'grp'];

describe('effectiveWaypointFlags', () => {
  const flags = effectiveWaypointFlags(rootIds, nodes);

  it('leaves a waypoint without flags, or above any flagged node, unflagged', () => {
    expect(flagsOf(flags, 'plain')).toMatchObject({ suppressed: false, hidden: false });
  });

  it('passes a group flag down to everything inside, nested generators included', () => {
    expect(flagsOf(flags, 'grp')).toMatchObject({ suppressed: true, suppressedByAncestor: false });
    expect(flagsOf(flags, 'child')).toMatchObject({ suppressed: true, suppressedByAncestor: true, hidden: false });
  });

  it('combines a node’s own flag with the ones it inherits', () => {
    expect(flagsOf(flags, 'inner')).toEqual({
      suppressed: true,
      hidden: true,
      suppressedByAncestor: true,
      hiddenByAncestor: false,
    });
  });

  it('treats a node outside the tree as unflagged', () => {
    expect(flagsOf(flags, 'missing')).toMatchObject({ suppressed: false, hidden: false });
  });
});

describe('canvas visibility and selectability', () => {
  const flags = effectiveWaypointFlags(rootIds, nodes);
  const view = { highlightExcluded: false, allowSelectingSuppressed: true };

  it('does not draw or pick a hidden waypoint unless the highlight view is on', () => {
    const hidden = effectiveWaypointFlags(['h'], { h: { id: 'h', type: 'manual', hidden: true } }).get('h')!;
    expect(isWaypointDrawn(hidden, view)).toBe(false);
    expect(isWaypointCanvasSelectable(hidden, view)).toBe(false);
    expect(isWaypointDrawn(hidden, { ...view, highlightExcluded: true })).toBe(true);
    expect(isWaypointCanvasSelectable(hidden, { ...view, highlightExcluded: true })).toBe(true);
  });

  it('lets suppressed waypoints be picked only while the View menu allows it', () => {
    const child = flagsOf(flags, 'child');
    expect(isWaypointCanvasSelectable(child, view)).toBe(true);
    expect(isWaypointCanvasSelectable(child, { ...view, allowSelectingSuppressed: false })).toBe(false);
    expect(isWaypointCanvasSelectable(flagsOf(flags, 'plain'), { ...view, allowSelectingSuppressed: false })).toBe(
      true,
    );
  });
});
