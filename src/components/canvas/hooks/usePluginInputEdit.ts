import { useCallback, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useAppStore } from '../../../stores/appStore';
import type { PluginInputDef } from '../../../types/plugin';
import { interactionKeyOf } from '../../../utils/pluginInputTransform';
import type { PluginInputHit } from '../utils/hitTest';
import {
  isPointInput,
  isRectInput,
  newPointInput,
  rectFromDrag,
  resizeRectByCorner,
  rotateRectToward,
  turnPointToward,
  type Point,
  type PointInput,
  type RectCorner,
  type RectInput,
} from '../utils/pluginInputGeometry';

/** Points a list input takes when its manifest sets no `max_points`. */
const DEFAULT_MAX_POINTS = 50;

/** Which point of an input: the value itself, or the item at `index` of a list. */
type PointRef = { key: string; index?: number };

type Drag =
  | (PointRef & { kind: 'turn' })
  | (PointRef & { kind: 'move'; offset: Point })
  | { kind: 'draw_rect'; key: string; origin: Point }
  | { kind: 'rect_corner'; key: string; corner: RectCorner }
  | { kind: 'rect_rotate'; key: string }
  | { kind: 'rect_move'; key: string; offset: Point };

const readInput = (key: string): unknown => useAppStore.getState().pluginInteractionData[key];
const writeInput = (key: string, value: unknown) => useAppStore.getState().updatePluginInteractionData(key, value);

function readPoint({ key, index }: PointRef): PointInput | null {
  const value = readInput(key);
  const point = index === undefined ? value : Array.isArray(value) ? value[index] : undefined;
  return isPointInput(point) ? point : null;
}

function writePoint({ key, index }: PointRef, point: PointInput) {
  if (index === undefined) {
    writeInput(key, point);
    return;
  }
  const list = readInput(key);
  if (!Array.isArray(list) || index >= list.length) return;
  const next = [...list];
  next[index] = point;
  writeInput(key, next);
}

/** Records a finished change of the inputs as one step of the input editor's own undo, while it is open. */
function recordEdit(key: string, before: unknown) {
  const state = useAppStore.getState();
  if (state.appMode.mode !== 'generator_input_edit') return;
  if (state.pluginInteractionData[key] === before) return;
  state.recordGeneratorInputEdit({ [key]: before });
}

/**
 * Canvas drags of the coordinate inputs of a plugin (`pluginInteractionData`): placing a point and turning it
 * toward the drag, adding points to a list, drawing a rectangle, and grabbing what is already there.
 *
 * An aborted drag (Escape, a lost pointer, a mode change) puts the input back as it was when it began. While
 * the inputs of a generator are edited (`generator_input_edit`), each finished drag is one undo step of that
 * editor; elsewhere the inputs are not part of the undo history.
 */
export function usePluginInputEdit() {
  const drag = useRef<(Drag & { before: unknown }) | null>(null);

  const begin = (next: Drag) => {
    drag.current = { ...next, before: readInput(next.key) };
  };

  /** Starts dragging the part of an input under the pointer (see `hitTestPluginInputs`). */
  const grab = useCallback((hit: PluginInputHit, world: Point) => {
    switch (hit.kind) {
      case 'rect_rotation':
        begin({ kind: 'rect_rotate', key: hit.key });
        return;
      case 'rect_corner':
        begin({ kind: 'rect_corner', key: hit.key, corner: hit.corner });
        return;
      case 'rect_body': {
        const rect = readInput(hit.key);
        if (!isRectInput(rect)) return;
        begin({ kind: 'rect_move', key: hit.key, offset: { x: world.x - rect.center.x, y: world.y - rect.center.y } });
        return;
      }
      case 'heading':
        begin({ kind: 'turn', key: hit.key, index: hit.index });
        return;
      case 'point': {
        const point = readPoint(hit);
        if (!point) return;
        begin({ kind: 'move', key: hit.key, index: hit.index, offset: { x: world.x - point.x, y: world.y - point.y } });
        return;
      }
    }
  }, []);

  /**
   * Gives `input` a new value where the pointer went down, as when the plugin is placed: a point (the drag
   * then turns it), one more point of a list, or the corner a rectangle is drawn from. False when nothing
   * was started (a list that is full).
   */
  const place = useCallback(
    (input: Pick<PluginInputDef, 'id' | 'name' | 'type' | 'allow_yaw' | 'max_points'>, world: Point) => {
      const key = interactionKeyOf(input);
      if (input.type === 'rectangle') {
        begin({ kind: 'draw_rect', key, origin: world });
        writeInput(key, rectFromDrag(world, world));
        return true;
      }
      if (input.type === 'points' || input.type === 'point_list') {
        const value = readInput(key);
        const list = Array.isArray(value) ? value : [];
        if (list.length >= (input.max_points ?? DEFAULT_MAX_POINTS)) return false;
        const index = list.length;
        begin(input.allow_yaw ? { kind: 'turn', key, index } : { kind: 'move', key, index, offset: { x: 0, y: 0 } });
        writeInput(key, [...list, { id: uuidv4(), ...newPointInput(world) }]);
        return true;
      }
      begin({ kind: 'turn', key });
      writeInput(key, newPointInput(world));
      return true;
    },
    [],
  );

  const update = useCallback((world: Point) => {
    const current = drag.current;
    if (!current) return;
    switch (current.kind) {
      case 'turn':
      case 'move': {
        const point = readPoint(current);
        if (!point) return;
        const next =
          current.kind === 'turn'
            ? turnPointToward(point, world)
            : { ...point, x: world.x - current.offset.x, y: world.y - current.offset.y };
        if (next !== point) writePoint(current, next);
        return;
      }
      case 'draw_rect':
        writeInput(current.key, rectFromDrag(current.origin, world));
        return;
    }
    const rect = readInput(current.key);
    if (!isRectInput(rect)) return;
    let next: RectInput = rect;
    if (current.kind === 'rect_corner') next = resizeRectByCorner(rect, current.corner, world);
    else if (current.kind === 'rect_rotate') next = rotateRectToward(rect, world);
    else next = { ...rect, center: { x: world.x - current.offset.x, y: world.y - current.offset.y } };
    if (next !== rect) writeInput(current.key, next);
  }, []);

  /** Finishes the drag, keeping what it changed. */
  const end = useCallback(() => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    recordEdit(current.key, current.before);
  }, []);

  /** Aborts the drag and puts the input back. True when there was one to abort. */
  const abort = useCallback(() => {
    const current = drag.current;
    if (!current) return false;
    drag.current = null;
    writeInput(current.key, current.before);
    return true;
  }, []);

  /** Removes the point at `index` of a list input. */
  const removeListItem = useCallback((key: string, index: number) => {
    const before = readInput(key);
    if (!Array.isArray(before) || index < 0 || index >= before.length) return;
    writeInput(
      key,
      before.filter((_, i) => i !== index),
    );
    recordEdit(key, before);
  }, []);

  const isActive = useCallback(() => drag.current !== null, []);

  return { grab, place, update, end, abort, removeListItem, isActive };
}
