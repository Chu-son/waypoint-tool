/**
 * Moving the coordinates a user gave a plugin (its interaction inputs) along with a rigid move of what the
 * plugin produced, so running it again puts the output where it was moved to.
 */
import type { PluginInputDef, PluginInstance, PluginManifest } from '../types/plugin';
import { rotateQuaternionAboutZ } from './transformUtils';
import { transformPoint, type RigidTransform } from './rigidTransform';

const COORDINATE_INPUTS = new Set(['point', 'points', 'point_list', 'rectangle']);
const REFERENCE_INPUTS = new Set(['waypoint', 'annotation', 'custom_layer']);

/** The key a plugin input's value is stored under in `interaction_data`. */
export const interactionKeyOf = (input: Pick<PluginInputDef, 'name' | 'id'>): string => input.name || input.id;

/** Whether an input is given as coordinates on the canvas (a point, a list of points or a rectangle). */
export const isCoordinateInput = (input: Pick<PluginInputDef, 'type'>): boolean => COORDINATE_INPUTS.has(input.type);

/**
 * Whether a coordinate input of `inputs` has another value in `after` than in `before` (stored interaction
 * data): the output of a run with `after` is then placed anew, not where the earlier output was moved to.
 */
export function coordinateInputsChanged(
  inputs: PluginInputDef[],
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
): boolean {
  return inputs.some((input) => {
    if (!isCoordinateInput(input)) return false;
    const key = interactionKeyOf(input);
    return JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]);
  });
}

/**
 * How a plugin's output follows a move when it is run again:
 * - `full`: every position comes from inputs that move (coordinates, or the fixed waypoint range).
 * - `partial`: some positions come from things that do not move (referenced objects, the map, the selection).
 * - `none`: no input moves, so it comes out where it was first made.
 */
export type MoveFollowing = 'full' | 'partial' | 'none';

export function moveFollowing(manifest: Pick<PluginManifest, 'inputs' | 'needs'>): MoveFollowing {
  const types = (manifest.inputs ?? []).map((input) => input.type);
  const needs = manifest.needs ?? [];
  const usesRange = needs.includes('waypoint_range');
  if (!usesRange && !types.some((type) => COORDINATE_INPUTS.has(type))) return 'none';
  // With a range, the `waypoint` input only picks the range, which is fixed at the first run and moves.
  const referencesOthers = types.some((type) => REFERENCE_INPUTS.has(type) && !(usesRange && type === 'waypoint'));
  const readsSurroundings = needs.some((need) => need !== 'waypoint_range' && need !== 'robot_footprint');
  return referencesOthers || readsSurroundings ? 'partial' : 'full';
}

type Point = { x: number; y: number };
const isPoint = (value: unknown): value is Point =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as Point).x === 'number' &&
  typeof (value as Point).y === 'number';

/** A clicked point after the move; its heading (quaternion, and `yaw` when stored) turns only when `turn`. */
function movePointItem<T extends Point>(item: T, t: RigidTransform, turn: boolean): T {
  const moved: Record<string, unknown> = { ...item, ...transformPoint(item, t) };
  if (turn) {
    Object.assign(moved, rotateQuaternionAboutZ(item as Partial<Record<'qx' | 'qy' | 'qz' | 'qw', number>>, t.dyaw));
    const yaw = (item as { yaw?: unknown }).yaw;
    if (typeof yaw === 'number') moved.yaw = yaw + t.dyaw;
  }
  return moved as T;
}

function moveInputValue(input: PluginInputDef, value: unknown, t: RigidTransform): unknown {
  switch (input.type) {
    case 'point':
      return isPoint(value) ? movePointItem(value, t, input.allow_yaw !== false) : value;
    case 'points':
    case 'point_list':
      return Array.isArray(value)
        ? value.map((item) => (isPoint(item) ? movePointItem(item, t, input.allow_yaw === true) : item))
        : value;
    case 'rectangle': {
      if (!value || typeof value !== 'object') return value;
      const rect = value as { center?: unknown; origin?: unknown; yaw?: unknown };
      return {
        ...rect,
        ...(isPoint(rect.center) && { center: transformPoint(rect.center, t) }),
        ...(isPoint(rect.origin) && { origin: transformPoint(rect.origin, t) }),
        yaw: (typeof rect.yaw === 'number' ? rect.yaw : 0) + t.dyaw,
      };
    }
    default:
      return value;
  }
}

/**
 * `data` with the values of the coordinate inputs moved. Which values are coordinates is read from the
 * manifest's input types only. Everything else (references, resolved payloads such as layer images) keeps
 * its reference, and `data` itself comes back when nothing moved.
 */
export function transformInteractionData(
  inputs: PluginInputDef[],
  data: Record<string, unknown> | undefined,
  t: RigidTransform,
): Record<string, unknown> | undefined {
  if (!data) return data;
  let next: Record<string, unknown> | undefined;
  for (const input of inputs) {
    if (!COORDINATE_INPUTS.has(input.type)) continue;
    const key = interactionKeyOf(input);
    if (!(key in data)) continue;
    next ??= { ...data };
    next[key] = moveInputValue(input, data[key], t);
  }
  return next ?? data;
}

/**
 * How the output of one stored run follows a move. Pipeline outputs are re-run from the pipeline's own
 * inputs, and without the plugin the input types are unknown: neither has inputs that can move.
 */
export function followingOf(
  item: { plugin_id?: string; pipeline_metadata?: unknown },
  plugins: Record<string, PluginInstance>,
): MoveFollowing {
  if (item.pipeline_metadata) return 'none';
  const plugin = item.plugin_id ? plugins[item.plugin_id] : undefined;
  return plugin ? moveFollowing(plugin.manifest) : 'none';
}

/**
 * Moved copies of stored inputs, keyed by the original object. Outputs of one run may share the same
 * stored object; each is moved once and every output gets the same moved copy.
 */
export type MovedInputs = Map<object, unknown>;

/** What a move of stored plugin outputs needs besides the transform. */
export interface MoveContext {
  plugins: Record<string, PluginInstance>;
  moved: MovedInputs;
}

function movedOnce<T extends object>(original: T, moved: MovedInputs, move: () => T): T {
  const cached = moved.get(original);
  if (cached) return cached as T;
  const next = move();
  moved.set(original, next);
  return next;
}

/** Stored interaction data of a run after the move (see `transformInteractionData`). */
export function moveStoredInputs(
  data: Record<string, unknown> | undefined,
  inputs: PluginInputDef[],
  t: RigidTransform,
  moved: MovedInputs,
): Record<string, unknown> | undefined {
  if (!data) return data;
  return movedOnce(data, moved, () => transformInteractionData(inputs, data, t) ?? data);
}

/** Stored `generator_params` (the run's context) with its `interaction_data` moved. */
export function moveGeneratorParams<T extends { interaction_data?: Record<string, unknown> }>(
  params: T,
  inputs: PluginInputDef[],
  t: RigidTransform,
  moved: MovedInputs,
): T {
  return movedOnce(params, moved, () => ({
    ...params,
    interaction_data: moveStoredInputs(params.interaction_data, inputs, t, moved),
  }));
}
