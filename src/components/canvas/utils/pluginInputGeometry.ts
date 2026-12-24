/**
 * Shapes of the coordinate inputs a user gives a plugin on the canvas (a point with a heading, a list of
 * points, a rotated rectangle), and how a drag changes them. Pure: the canvas hook applies the results.
 */
import { quaternionToYaw } from '../../../utils/transformUtils';

export type Point = { x: number; y: number };
export type PointInput = Point & { qx?: number; qy?: number; qz?: number; qw?: number; id?: string };
export type RectInput = { center: Point; width: number; height: number; yaw?: number; origin?: Point };
export type RectCorner = 'min' | 'max' | 'topRight' | 'bottomLeft';

/** Below this distance (world units) from the point, a drag gives no direction to turn to. */
const MIN_TURN_DISTANCE = 0.1;
/** Below this distance from the centre, a drag of the rotation handle gives no direction. */
const MIN_ROTATE_DISTANCE = 0.05;

export const isPointInput = (value: unknown): value is PointInput =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as Point).x === 'number' &&
  typeof (value as Point).y === 'number' &&
  Number.isFinite((value as Point).x) &&
  Number.isFinite((value as Point).y);

export const isRectInput = (value: unknown): value is RectInput =>
  !!value &&
  typeof value === 'object' &&
  isPointInput((value as RectInput).center) &&
  typeof (value as RectInput).width === 'number' &&
  typeof (value as RectInput).height === 'number';

/** The quaternion of a heading about +Z. */
export const headingQuaternion = (yaw: number) => ({ qx: 0, qy: 0, qz: Math.sin(yaw / 2), qw: Math.cos(yaw / 2) });

/** A new point at `world`, heading along +X. */
export const newPointInput = (world: Point): PointInput => ({ x: world.x, y: world.y, ...headingQuaternion(0) });

/** The heading of a point input (0 when it has none). */
export const pointYaw = (point: PointInput): number => quaternionToYaw(point);

/** `point` turned to face `world`; the same object when `world` is too close to give a direction. */
export function turnPointToward<T extends PointInput>(point: T, world: Point): T {
  const dx = world.x - point.x;
  const dy = world.y - point.y;
  if (Math.abs(dx) <= MIN_TURN_DISTANCE && Math.abs(dy) <= MIN_TURN_DISTANCE) return point;
  return { ...point, ...headingQuaternion(Math.atan2(dy, dx)) };
}

/** The rectangle spanned by a drag from `origin` to `world`, upright. `origin` is kept for the next move. */
export const rectFromDrag = (origin: Point, world: Point): RectInput & { yaw: number } => ({
  origin,
  center: { x: (origin.x + world.x) / 2, y: (origin.y + world.y) / 2 },
  width: Math.abs(world.x - origin.x),
  height: Math.abs(world.y - origin.y),
  yaw: 0,
});

/**
 * Local position of a corner (+Y = screen top), named by where it shows on screen:
 * `min` = top-left, `max` = bottom-right.
 */
export function rectCornerLocal(rect: RectInput, corner: RectCorner): Point {
  const halfW = rect.width / 2;
  const halfH = rect.height / 2;
  switch (corner) {
    case 'min':
      return { x: -halfW, y: halfH };
    case 'max':
      return { x: halfW, y: -halfH };
    case 'topRight':
      return { x: halfW, y: halfH };
    case 'bottomLeft':
      return { x: -halfW, y: -halfH };
  }
}

const rotate = (p: Point, yaw: number): Point => ({
  x: p.x * Math.cos(yaw) - p.y * Math.sin(yaw),
  y: p.x * Math.sin(yaw) + p.y * Math.cos(yaw),
});

/** `world` in the rectangle's own frame (origin at its centre, +Y = screen top). */
export function toRectLocal(rect: RectInput, world: Point): Point {
  return rotate({ x: world.x - rect.center.x, y: world.y - rect.center.y }, -(rect.yaw ?? 0));
}

/** The rectangle with `corner` dragged to `world`; the opposite corner stays where it is. */
export function resizeRectByCorner<T extends RectInput>(rect: T, corner: RectCorner, world: Point): T {
  const yaw = rect.yaw ?? 0;
  const local = rectCornerLocal(rect, corner);
  const opposite = rotate({ x: -local.x, y: -local.y }, yaw);
  const oppositeWorld = { x: rect.center.x + opposite.x, y: rect.center.y + opposite.y };
  const fromOpposite = rotate({ x: world.x - oppositeWorld.x, y: world.y - oppositeWorld.y }, -yaw);
  const halfway = rotate({ x: fromOpposite.x / 2, y: fromOpposite.y / 2 }, yaw);
  return {
    ...rect,
    center: { x: oppositeWorld.x + halfway.x, y: oppositeWorld.y + halfway.y },
    width: Math.abs(fromOpposite.x),
    height: Math.abs(fromOpposite.y),
  };
}

/**
 * The rectangle turned so that its rotation handle (above the top edge) points at `world`; the same object
 * when `world` is too close to the centre to give a direction.
 */
export function rotateRectToward<T extends RectInput>(rect: T, world: Point): T {
  const dx = world.x - rect.center.x;
  const dy = world.y - rect.center.y;
  if (Math.abs(dx) <= MIN_ROTATE_DISTANCE && Math.abs(dy) <= MIN_ROTATE_DISTANCE) return rect;
  // The handle points up (+Y) at yaw 0.
  return { ...rect, yaw: Math.atan2(dy, dx) - Math.PI / 2 };
}

/** Whether `world` lies inside the rectangle. */
export function isInsideRect(rect: RectInput, world: Point): boolean {
  const local = toRectLocal(rect, world);
  return Math.abs(local.x) <= rect.width / 2 && Math.abs(local.y) <= rect.height / 2;
}

/** CSS resize cursors, by the direction of the drag on screen. */
export type ResizeCursor = 'ew-resize' | 'nesw-resize' | 'ns-resize' | 'nwse-resize';

/**
 * The resize cursor of a corner handle: along the diagonal it moves on screen, with the rectangle turned
 * by its yaw (world +Y is screen up).
 */
export function rectCornerCursor(rect: Pick<RectInput, 'yaw'>, corner: RectCorner): ResizeCursor {
  const unit = rectCornerLocal({ center: { x: 0, y: 0 }, width: 2, height: 2 }, corner);
  const dir = rotate(unit, rect.yaw ?? 0);
  // The angle of the diagonal, folded to [0°, 180°): a handle and the one opposite it share a cursor.
  const degrees = ((((Math.atan2(dir.y, dir.x) * 180) / Math.PI) % 180) + 180) % 180;
  if (degrees < 22.5 || degrees >= 157.5) return 'ew-resize';
  if (degrees < 67.5) return 'nesw-resize';
  if (degrees < 112.5) return 'ns-resize';
  return 'nwse-resize';
}
