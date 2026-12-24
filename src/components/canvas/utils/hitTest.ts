import type { AnnotationGroup, AnnotationObject, WaypointNode } from '../../../types/store';
import { isAnnotationShown } from '../../../utils/annotationVisibility';
import { getAnnotationCenter } from '../../../stores/slices/measureSlice';
import type { PluginInputDef } from '../../../types/plugin';
import { interactionKeyOf } from '../../../utils/pluginInputTransform';
import {
  isInsideRect,
  isPointInput,
  isRectInput,
  pointYaw,
  rectCornerCursor,
  rectCornerLocal,
  toRectLocal,
  type Point,
  type PointInput,
  type RectCorner,
  type RectInput,
} from './pluginInputGeometry';

export type { RectCorner } from './pluginInputGeometry';

export type SnapTarget = {
  x: number;
  y: number;
  objectId: string;
  objectName: string;
  objectType: 'node' | 'annotation';
};

export type RectHandleHit = { key: string; handle: 'rotation' } | { key: string; handle: 'corner'; corner: RectCorner };

/** Screen-space grab radius (px) for rectangle-input handles. */
const RECT_HANDLE_RADIUS_PX = 14;
/** Screen-space distance (px) of the rotation handle above the rectangle's top edge. */
export const RECT_ROTATION_HANDLE_OFFSET_PX = 20;
/** Screen-space grab radius (px) of a point input. */
const POINT_RADIUS_PX = 12;
/** Screen-space distance (px) from a point input to its heading handle, along the heading. */
export const POINT_HEADING_HANDLE_OFFSET_PX = 32;
/** Screen-space grab radius (px) of a heading handle. */
const POINT_HEADING_HANDLE_RADIUS_PX = 10;

const RECT_CORNERS: RectCorner[] = ['min', 'max', 'topRight', 'bottomLeft'];

/** The rotation or corner handle of one rectangle under the pointer. */
function hitRectHandle(key: string, rect: RectInput, world: Point, scale: number): RectHandleHit | null {
  const hitRadius = RECT_HANDLE_RADIUS_PX / scale;
  const local = toRectLocal(rect, world);
  if (Math.hypot(local.x, local.y - (rect.height / 2 + RECT_ROTATION_HANDLE_OFFSET_PX / scale)) < hitRadius) {
    return { key, handle: 'rotation' };
  }
  for (const corner of RECT_CORNERS) {
    const c = rectCornerLocal(rect, corner);
    if (Math.hypot(local.x - c.x, local.y - c.y) < hitRadius) return { key, handle: 'corner', corner };
  }
  return null;
}

/**
 * Finds the rotation handle or corner handle of a rectangle plugin input under the pointer.
 * Rectangles are the entries of `interactionData` shaped like `{ center, width, height, yaw }`.
 * Corners are named by their on-screen position: `min` = top-left, `max` = bottom-right.
 */
export function hitTestRectHandles(
  interactionData: Record<string, unknown>,
  world: Point,
  scale: number,
): RectHandleHit | null {
  for (const [key, rect] of Object.entries(interactionData)) {
    if (!isRectInput(rect)) continue;
    const hit = hitRectHandle(key, rect, world, scale);
    if (hit) return hit;
  }
  return null;
}

/**
 * The part of a plugin input under the pointer: a rectangle's rotation handle, a corner or its inside, a
 * point (`index` set for an item of a list of points) or the handle of its heading.
 */
export type PluginInputHit =
  | { key: string; kind: 'rect_rotation' }
  | { key: string; kind: 'rect_corner'; corner: RectCorner }
  | { key: string; kind: 'rect_body' }
  | { key: string; kind: 'point'; index?: number }
  | { key: string; kind: 'heading'; index?: number };

type HitInput = Pick<PluginInputDef, 'id' | 'name' | 'type' | 'allow_yaw'>;

/** Whether the points of an input have a heading to turn: a single point unless it opts out, a list if it opts in. */
export const inputHasHeading = (input: Pick<PluginInputDef, 'type' | 'allow_yaw'>): boolean =>
  input.type === 'point' ? input.allow_yaw !== false : input.allow_yaw === true;

/** Where the heading handle of a point input sits. */
export function headingHandlePosition(point: PointInput, scale: number): Point {
  const yaw = pointYaw(point);
  const offset = POINT_HEADING_HANDLE_OFFSET_PX / scale;
  return { x: point.x + Math.cos(yaw) * offset, y: point.y + Math.sin(yaw) * offset };
}

/** The points of an input value, with their index in a list (none for a single point). */
function pointsOf(input: HitInput, value: unknown): Array<{ point: PointInput; index?: number }> {
  if (input.type === 'point') return isPointInput(value) ? [{ point: value }] : [];
  if (input.type !== 'points' && input.type !== 'point_list') return [];
  if (!Array.isArray(value)) return [];
  return value.flatMap((point, index) => (isPointInput(point) ? [{ point, index }] : []));
}

/**
 * The part of the coordinate inputs of `inputs` (values in `data`) under the pointer. Handles come first,
 * then the nearest point, then the inside of a rectangle, so a handle drawn over a shape stays reachable.
 */
export function hitTestPluginInputs(
  inputs: HitInput[],
  data: Record<string, unknown>,
  world: Point,
  scale: number,
): PluginInputHit | null {
  for (const input of inputs) {
    const key = interactionKeyOf(input);
    const value = data[key];
    if (input.type === 'rectangle' && isRectInput(value)) {
      const hit = hitRectHandle(key, value, world, scale);
      if (hit)
        return hit.handle === 'rotation'
          ? { key, kind: 'rect_rotation' }
          : { key, kind: 'rect_corner', corner: hit.corner };
    }
    if (inputHasHeading(input)) {
      for (const { point, index } of pointsOf(input, value)) {
        const handle = headingHandlePosition(point, scale);
        if (Math.hypot(world.x - handle.x, world.y - handle.y) < POINT_HEADING_HANDLE_RADIUS_PX / scale) {
          return { key, kind: 'heading', index };
        }
      }
    }
  }

  let nearest: PluginInputHit | null = null;
  let nearestDist = POINT_RADIUS_PX / scale;
  for (const input of inputs) {
    const key = interactionKeyOf(input);
    for (const { point, index } of pointsOf(input, data[key])) {
      const dist = Math.hypot(world.x - point.x, world.y - point.y);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = { key, kind: 'point', index };
      }
    }
  }
  if (nearest) return nearest;

  for (const input of inputs) {
    const key = interactionKeyOf(input);
    const value = data[key];
    if (input.type === 'rectangle' && isRectInput(value) && isInsideRect(value, world))
      return { key, kind: 'rect_body' };
  }
  return null;
}

/**
 * The cursor over a part of a plugin input (`hit`; null for empty canvas, where a press places the input
 * anew). `dragging` is for a drag in progress, which holds what it grabbed.
 */
export function pluginInputCursor(hit: PluginInputHit | null, data: Record<string, unknown>, dragging = false): string {
  if (!hit) return 'crosshair';
  switch (hit.kind) {
    case 'point':
    case 'rect_body':
      return dragging ? 'grabbing' : 'move';
    case 'heading':
    case 'rect_rotation':
      return dragging ? 'grabbing' : 'grab';
    case 'rect_corner': {
      const rect = data[hit.key];
      return rectCornerCursor(isRectInput(rect) ? rect : {}, hit.corner);
    }
  }
}

/** Screen-space snap radius (px) for measure-tool object snapping. */
const SNAP_RADIUS_PX = 30;

/** Screen-space radius (px) within which a click picks a waypoint for a plugin's `waypoint` input. */
const WAYPOINT_PICK_RADIUS_PX = 16;

/**
 * The waypoint a click at (worldX, worldY) picks for a plugin's `waypoint` input, as the input stores it: its
 * index among the root items (`rootNodeIds`), which is what the plugin is given (docs/PLUGIN_GUIDE.md). Only a
 * hand-placed waypoint at the root can be picked, the closest one within WAYPOINT_PICK_RADIUS_PX on screen at
 * the zoom `scale`; null when there is none.
 */
export function pickRootWaypointIndex(
  worldX: number,
  worldY: number,
  rootNodeIds: readonly string[],
  nodes: Record<string, WaypointNode>,
  scale: number,
  /** Whether a waypoint is drawn; waypoints that are not are never picked. Default: all are. */
  isNodeDrawn: (id: string) => boolean = () => true,
): number | null {
  let closestDist = WAYPOINT_PICK_RADIUS_PX / Math.max(scale, 0.001);
  let result: number | null = null;
  rootNodeIds.forEach((id, index) => {
    const node = nodes[id];
    if (node?.type !== 'manual' || !node.transform || !isNodeDrawn(id)) return;
    const dist = Math.hypot(node.transform.x - worldX, node.transform.y - worldY);
    if (dist < closestDist) {
      closestDist = dist;
      result = index;
    }
  });
  return result;
}

/**
 * The waypoint or visible annotation whose center is closest to (worldX, worldY), within
 * SNAP_RADIUS_PX on screen at the given zoom `scale`. Used by the measure tool's Alt-snap.
 */
export function findNearestObjectCenter(
  worldX: number,
  worldY: number,
  nodes: Record<string, WaypointNode>,
  annotations: Record<string, AnnotationObject>,
  scale: number,
  annotationGroups: Record<string, AnnotationGroup> = {},
  /** Whether a waypoint is drawn; waypoints that are not are never snapped to. Default: all are. */
  isNodeDrawn: (id: string) => boolean = () => true,
): SnapTarget | null {
  let closestDist = SNAP_RADIUS_PX / Math.max(scale, 0.001);
  let result: SnapTarget | null = null;

  for (const node of Object.values(nodes)) {
    if (!node?.transform || !isNodeDrawn(node.id)) continue;
    const dist = Math.hypot(node.transform.x - worldX, node.transform.y - worldY);
    if (dist < closestDist) {
      closestDist = dist;
      result = {
        x: node.transform.x,
        y: node.transform.y,
        objectId: node.id,
        objectName: node.name || node.id,
        objectType: 'node',
      };
    }
  }

  for (const annot of Object.values(annotations)) {
    if (!annot || !isAnnotationShown(annot, annotationGroups)) continue;
    const center = getAnnotationCenter(annot);
    const dist = Math.hypot(center.x - worldX, center.y - worldY);
    if (dist < closestDist) {
      closestDist = dist;
      result = {
        x: center.x,
        y: center.y,
        objectId: annot.id,
        objectName: annot.name || annot.id,
        objectType: 'annotation',
      };
    }
  }

  return result;
}
