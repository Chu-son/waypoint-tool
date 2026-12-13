import { describe, it, expect } from 'vitest';
import { findNearestObjectCenter, hitTestPluginInputs, hitTestRectHandles, pluginInputCursor } from './hitTest';
import type { PluginInputDef } from '../../../types/plugin';
import { makeAnnotationGroup, makePointAnnotation, makeTransform, makeWaypoint } from '../../../test/fixtures';

describe('hitTestRectHandles', () => {
  const data = {
    area: { center: { x: 0, y: 0 }, width: 10, height: 4, yaw: 0 },
    start: { x: 1, y: 1 }, // not a rectangle
  };

  // At zoom 100 px/m the 14 px grab radius is 0.14 m and the rotation handle sits 0.2 m above the top edge.
  const zoom = 100;

  it('finds the rotation handle above the top edge', () => {
    expect(hitTestRectHandles(data, { x: 0, y: 2.2 }, zoom)).toEqual({ key: 'area', handle: 'rotation' });
  });

  it.each([
    [{ x: -5, y: 2 }, 'min'],
    [{ x: 5, y: -2 }, 'max'],
    [{ x: 5, y: 2 }, 'topRight'],
    [{ x: -5, y: -2 }, 'bottomLeft'],
  ])('finds the corner at %j', (world, corner) => {
    expect(hitTestRectHandles(data, world, zoom)).toEqual({ key: 'area', handle: 'corner', corner });
  });

  it('follows the rectangle rotation', () => {
    const rotated = { area: { center: { x: 0, y: 0 }, width: 10, height: 4, yaw: Math.PI / 2 } };
    // With +90°, the local top-right corner (5, 2) sits at world (-2, 5).
    expect(hitTestRectHandles(rotated, { x: -2, y: 5 }, zoom)).toMatchObject({ corner: 'topRight' });
  });

  it('uses a grab radius that is constant on screen', () => {
    expect(hitTestRectHandles(data, { x: -5 + 0.1, y: 2 }, 100)).toMatchObject({ corner: 'min' });
    expect(hitTestRectHandles(data, { x: -5 + 0.2, y: 2 }, 100)).toBeNull();
  });

  it('returns null away from any handle', () => {
    expect(hitTestRectHandles(data, { x: 0, y: 0 }, zoom)).toBeNull();
  });
});

describe('hitTestPluginInputs', () => {
  const inputs: PluginInputDef[] = [
    { id: 'area', name: 'area', label: 'Area', type: 'rectangle' },
    { id: 'goal', name: 'goal', label: 'Goal', type: 'point' },
    { id: 'stops', name: 'stops', label: 'Stops', type: 'points' },
    { id: 'turns', name: 'turns', label: 'Turns', type: 'points', allow_yaw: true },
  ];
  const data = {
    area: { center: { x: 0, y: 0 }, width: 10, height: 4, yaw: 0 },
    goal: { x: 1, y: 1, qx: 0, qy: 0, qz: 0, qw: 1 }, // inside the rectangle, heading +X
    stops: [
      { x: 20, y: 0 },
      { x: 30, y: 0 },
    ],
    turns: [{ x: 40, y: 0 }],
    other: { x: 1, y: 1 }, // not an input of these: never hit
  };
  // At zoom 100 px/m: points are grabbed within 0.12 m and the heading handle sits 0.32 m ahead.
  const zoom = 100;
  const hit = (x: number, y: number) => hitTestPluginInputs(inputs, data, { x, y }, zoom);

  it.each([
    ['a point over the inside of a rectangle', 1.05, 1, { key: 'goal', kind: 'point' }],
    ['the heading handle of a point', 1.32, 1, { key: 'goal', kind: 'heading' }],
    ['a point of a list, with its index', 30, 0.05, { key: 'stops', kind: 'point', index: 1 }],
    ['the heading handle of a list point that has headings', 40.32, 0, { key: 'turns', kind: 'heading', index: 0 }],
    ['a corner of the rectangle', 5, -2, { key: 'area', kind: 'rect_corner', corner: 'max' }],
    ['the rotation handle of the rectangle', 0, 2.2, { key: 'area', kind: 'rect_rotation' }],
    ['the inside of the rectangle', -3, 0, { key: 'area', kind: 'rect_body' }],
  ])('finds %s', (_, x, y, expected) => {
    expect(hit(x, y)).toEqual(expected);
  });

  it('gives no heading handle to a list without headings', () => {
    expect(hit(20.32, 0)).toBeNull();
  });

  it('returns null away from every input', () => {
    expect(hit(100, 100)).toBeNull();
  });
});

describe('pluginInputCursor', () => {
  const rect = { center: { x: 0, y: 0 }, width: 4, height: 2, yaw: 0 };

  it('places anew over empty canvas, moves a point or a rectangle, and turns with a handle', () => {
    expect(pluginInputCursor(null, {})).toBe('crosshair');
    expect(pluginInputCursor({ key: 'goal', kind: 'point' }, {})).toBe('move');
    expect(pluginInputCursor({ key: 'area', kind: 'rect_body' }, {})).toBe('move');
    expect(pluginInputCursor({ key: 'goal', kind: 'heading' }, {})).toBe('grab');
    expect(pluginInputCursor({ key: 'area', kind: 'rect_rotation' }, {})).toBe('grab');
    expect(pluginInputCursor({ key: 'goal', kind: 'point' }, {}, true)).toBe('grabbing');
  });

  it('resizes a corner along the diagonal it moves on screen, turned with the rectangle', () => {
    const corner = (yaw: number, c: 'min' | 'max' | 'topRight' | 'bottomLeft') =>
      pluginInputCursor({ key: 'area', kind: 'rect_corner', corner: c }, { area: { ...rect, yaw } });

    expect(corner(0, 'topRight')).toBe('nesw-resize');
    expect(corner(0, 'bottomLeft')).toBe('nesw-resize');
    expect(corner(0, 'min')).toBe('nwse-resize');
    expect(corner(Math.PI / 2, 'topRight')).toBe('nwse-resize');
    expect(corner(Math.PI / 4, 'topRight')).toBe('ns-resize');
    expect(corner(-Math.PI / 4, 'topRight')).toBe('ew-resize');
  });
});

describe('findNearestObjectCenter', () => {
  const nodes = { a: makeWaypoint('a', { name: 'A', transform: makeTransform(0, 0) }) };
  const annotations = { p: makePointAnnotation('p', { name: 'P', x: 10, y: 0 }) };

  it('snaps to the closest waypoint or annotation within the screen radius', () => {
    expect(findNearestObjectCenter(9, 0, nodes, annotations, 10)).toMatchObject({ objectId: 'p', x: 10 });
    expect(findNearestObjectCenter(1, 0, nodes, annotations, 10)).toMatchObject({ objectId: 'a', objectType: 'node' });
  });

  it('does not snap to an annotation whose group is hidden', () => {
    const grouped = { p: makePointAnnotation('p', { x: 10, y: 0, group_id: 'g' }) };
    const groups = { g: makeAnnotationGroup('g', ['p'], { visible: false }) };

    expect(findNearestObjectCenter(9, 0, {}, grouped, 10, groups)).toBeNull();
    expect(findNearestObjectCenter(9, 0, {}, grouped, 10, { g: { ...groups.g, visible: true } })).toMatchObject({
      objectId: 'p',
    });
  });

  it('returns null when nothing is close enough on screen', () => {
    expect(findNearestObjectCenter(5, 0, nodes, annotations, 10)).toBeNull();
  });
});
