import { describe, it, expect } from 'vitest';
import type { FreehandEditObject, RectEditObject } from '../types/layer';
import {
  MIN_FREEHAND_SCALE,
  MIN_RECT_SIDE,
  resizeFreehandFromCorner,
  resizeRectFromCorner,
  type CornerHandle,
} from './editObjectResize';

const rect = (overrides: Partial<RectEditObject> = {}): RectEditObject => ({
  id: 'r',
  type: 'rect',
  fillValue: 0,
  cx: 0,
  cy: 0,
  width: 4,
  height: 2,
  angle: 0,
  ...overrides,
});

/** World position of a rectangle's corner, with the same signs as the handles MapEditLayer draws. */
const cornerOf = (r: Pick<RectEditObject, 'cx' | 'cy' | 'width' | 'height' | 'angle'>, handle: CornerHandle) => {
  const sx = handle === 'ne' || handle === 'se' ? 1 : -1;
  const sy = handle === 'se' || handle === 'sw' ? 1 : -1;
  const lx = (sx * r.width) / 2;
  const ly = (sy * r.height) / 2;
  const cos = Math.cos(r.angle);
  const sin = Math.sin(r.angle);
  return { x: r.cx + lx * cos - ly * sin, y: r.cy + lx * sin + ly * cos };
};

const OPPOSITE: Record<CornerHandle, CornerHandle> = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };

describe('resizeRectFromCorner', () => {
  it.each(['nw', 'ne', 'se', 'sw'] as const)(
    'keeps the corner opposite %s where it was and puts the dragged corner under the pointer',
    (handle) => {
      const before = rect({ cx: 10, cy: -5, angle: Math.PI / 6 });
      const fixed = cornerOf(before, OPPOSITE[handle]);
      const dragged = cornerOf(before, handle);
      const pointer = { x: dragged.x + (fixed.x < dragged.x ? 1 : -1), y: dragged.y + (fixed.y < dragged.y ? 1 : -1) };

      const after = { ...before, ...resizeRectFromCorner(before, handle, pointer) };

      expect(cornerOf(after, OPPOSITE[handle]).x).toBeCloseTo(fixed.x, 9);
      expect(cornerOf(after, OPPOSITE[handle]).y).toBeCloseTo(fixed.y, 9);
      expect(cornerOf(after, handle).x).toBeCloseTo(pointer.x, 9);
      expect(cornerOf(after, handle).y).toBeCloseTo(pointer.y, 9);
    },
  );

  it('grows only the dragged side of an unrotated rectangle', () => {
    // se corner of a 4 x 2 rectangle centred at the origin is (2, 1); the nw corner (-2, -1) stays.
    expect(resizeRectFromCorner(rect(), 'se', { x: 4, y: 1 })).toEqual({ cx: 1, cy: 0, width: 6, height: 2 });
  });

  it('stops at the minimum size instead of flipping when dragged past the fixed corner', () => {
    const after = resizeRectFromCorner(rect(), 'se', { x: -10, y: -10 });

    expect(after.width).toBe(MIN_RECT_SIDE);
    expect(after.height).toBe(MIN_RECT_SIDE);
    expect(cornerOf({ ...after, angle: 0 }, 'nw')).toEqual({ x: -2, y: -1 });
  });
});

describe('resizeFreehandFromCorner', () => {
  // Bounding box x 0..4, y 0..2.
  const stroke: FreehandEditObject = {
    id: 'f',
    type: 'freehand',
    fillValue: 0,
    brushRadius: 0.1,
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 4, y: 2 },
    ],
  };

  it.each([
    // handle, pointer, the stroke after the drag
    [
      'se',
      { x: 8, y: 4 },
      [
        { x: 0, y: 0 },
        { x: 4, y: 2 },
        { x: 8, y: 4 },
      ],
    ],
    [
      'nw',
      { x: -4, y: -2 },
      [
        { x: -4, y: -2 },
        { x: 0, y: 0 },
        { x: 4, y: 2 },
      ],
    ],
    [
      'ne',
      { x: 8, y: 0 },
      [
        { x: 0, y: 0 },
        { x: 4, y: 1 },
        { x: 8, y: 2 },
      ],
    ],
    [
      'sw',
      { x: 2, y: 4 },
      [
        { x: 2, y: 0 },
        { x: 3, y: 2 },
        { x: 4, y: 4 },
      ],
    ],
  ] as const)('dragging %s to %o keeps the opposite corner of the box in place', (handle, pointer, expected) => {
    const after = resizeFreehandFromCorner(stroke, handle, pointer);

    after.forEach((p, i) => {
      expect(p.x).toBeCloseTo(expected[i].x, 9);
      expect(p.y).toBeCloseTo(expected[i].y, 9);
    });
  });

  it('stops at the minimum scale instead of flipping the stroke', () => {
    const after = resizeFreehandFromCorner(stroke, 'se', { x: -10, y: -10 });

    expect(after[0]).toEqual({ x: 0, y: 0 });
    expect(after[2].x).toBeCloseTo(4 * MIN_FREEHAND_SCALE, 9);
    expect(after[2].y).toBeCloseTo(2 * MIN_FREEHAND_SCALE, 9);
  });
});
