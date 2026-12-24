import type { FreehandEditObject, RectEditObject } from '../types/layer';
import { computePointsBoundingBox } from './geometry';

type Point = { x: number; y: number };

/** A corner handle of a rectangle or of a freehand stroke's bounding box. */
export type CornerHandle = 'nw' | 'ne' | 'se' | 'sw';

/** Smallest side a rectangle can be resized to, in metres. */
export const MIN_RECT_SIDE = 0.05;
/** Smallest scale a freehand stroke can be resized to, relative to its size when the drag began. */
export const MIN_FREEHAND_SCALE = 0.1;

/**
 * Which way a corner lies from the centre, in the shape's own frame: `nw` is the corner drawn at
 * (-width/2, -height/2), matching the handles `MapEditLayer` draws.
 */
const CORNER_SIGNS: Record<CornerHandle, { sx: 1 | -1; sy: 1 | -1 }> = {
  nw: { sx: -1, sy: -1 },
  ne: { sx: 1, sy: -1 },
  se: { sx: 1, sy: 1 },
  sw: { sx: -1, sy: 1 },
};

export const isCornerHandle = (handle: string): handle is CornerHandle => handle in CORNER_SIGNS;

const rotate = (p: Point, angle: number): Point => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
};

/**
 * The rectangle with one corner dragged to `pointer` and the opposite corner left where it was.
 *
 * The rectangle keeps its angle. Dragging past the fixed corner does not flip it: the side stops at
 * {@link MIN_RECT_SIDE}.
 */
export function resizeRectFromCorner(
  rect: RectEditObject,
  handle: CornerHandle,
  pointer: Point,
): Pick<RectEditObject, 'cx' | 'cy' | 'width' | 'height'> {
  const { sx, sy } = CORNER_SIGNS[handle];
  const offset = rotate({ x: (-sx * rect.width) / 2, y: (-sy * rect.height) / 2 }, rect.angle);
  const anchor = { x: rect.cx + offset.x, y: rect.cy + offset.y };

  const local = rotate({ x: pointer.x - anchor.x, y: pointer.y - anchor.y }, -rect.angle);
  const width = Math.max(MIN_RECT_SIDE, sx * local.x);
  const height = Math.max(MIN_RECT_SIDE, sy * local.y);

  const half = rotate({ x: (sx * width) / 2, y: (sy * height) / 2 }, rect.angle);
  return { cx: anchor.x + half.x, cy: anchor.y + half.y, width, height };
}

/**
 * The stroke's points scaled so that one corner of its bounding box follows `pointer` while the
 * opposite corner stays put. The scale on each axis stops at {@link MIN_FREEHAND_SCALE}; the stroke
 * never flips over.
 */
export function resizeFreehandFromCorner(
  stroke: FreehandEditObject,
  handle: CornerHandle,
  pointer: Point,
): FreehandEditObject['points'] {
  const bbox = computePointsBoundingBox(stroke.points);
  const width = Math.max(0.01, bbox.width);
  const height = Math.max(0.01, bbox.height);
  const { sx, sy } = CORNER_SIGNS[handle];
  // The handles sit on the world-aligned box with the same signs as a rectangle's: `nw` is (minX, minY),
  // as MapEditLayer draws them. The fixed corner is the one opposite the handle.
  const anchor = { x: sx > 0 ? bbox.minX : bbox.maxX, y: sy > 0 ? bbox.minY : bbox.maxY };

  const scaleX = Math.max(MIN_FREEHAND_SCALE, (sx * (pointer.x - anchor.x)) / width);
  const scaleY = Math.max(MIN_FREEHAND_SCALE, (sy * (pointer.y - anchor.y)) / height);

  return stroke.points.map((p) => ({
    x: anchor.x + (p.x - anchor.x) * scaleX,
    y: anchor.y + (p.y - anchor.y) * scaleY,
  }));
}
