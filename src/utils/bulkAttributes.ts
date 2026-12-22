/**
 * Attributes edited on many elements at once: which elements take them, what value they share, and how a
 * change (or a pasted copy) is merged into each one.
 *
 * The attributes are the custom options (shared by waypoints and annotations, one schema) and, on
 * annotations, how they look. Position, name and the route flags of waypoints are not part of them.
 */
import type { AnnotationGroup, AnnotationObject, OptionValue, WaypointNode, WaypointOptions } from '../types/store';
import { collectDescendantIds } from './treeUtils';
import { deepEqual } from './optionValues';

/** Option values by name. A name whose value is `undefined` goes back to unset (the schema default). */
export type OptionsPatch = Record<string, OptionValue | undefined>;

/** How an annotation looks. `showLength` belongs to lines only. */
export interface AnnotationAppearance {
  color?: string;
  visible?: boolean;
  labelVisible?: boolean;
  showLength?: boolean;
}

export const APPEARANCE_FIELDS = ['color', 'visible', 'labelVisible', 'showLength'] as const;
export type AppearanceField = (typeof APPEARANCE_FIELDS)[number];

/** A change of attributes, merged into each element: what it names is set, everything else stays. */
export interface AttributesPatch {
  options?: OptionsPatch;
  appearance?: AnnotationAppearance;
}

/** The elements that take a change, and the selected elements left out of it. */
export interface AttributeTargets {
  targetIds: string[];
  /** Selected elements that hold attributes but cannot take them: the ones a pipeline made. */
  skippedIds: string[];
}

/**
 * Waypoints that take attributes for a selection: the selected waypoints and those inside selected groups
 * and generators (generator children included). Groups and generators hold no attributes of their own;
 * waypoints made by a pipeline are skipped, since running it again would overwrite them.
 */
export function waypointAttributeTargets(
  ids: readonly string[],
  nodes: Record<string, WaypointNode>,
): AttributeTargets {
  const seen = new Set<string>();
  const targetIds: string[] = [];
  const skippedIds: string[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = nodes[id];
    if (!node) return;
    if (node.type !== 'manual') {
      collectDescendantIds(id, nodes).forEach(visit);
      return;
    }
    (node.pipeline_metadata ? skippedIds : targetIds).push(id);
  };
  ids.forEach(visit);
  return { targetIds, skippedIds };
}

/**
 * Annotations that take attributes for a selection: the selected objects and those inside selected groups.
 * Objects a pipeline made (themselves or through a group they are in) are skipped.
 */
export function annotationAttributeTargets(
  ids: readonly string[],
  objects: Record<string, AnnotationObject>,
  groups: Record<string, AnnotationGroup>,
): AttributeTargets {
  const madeByPipeline = (obj: AnnotationObject): boolean => {
    if (obj.pipeline_metadata) return true;
    const visited = new Set<string>();
    let groupId = obj.group_id;
    while (groupId && !visited.has(groupId)) {
      visited.add(groupId);
      const group = groups[groupId];
      if (!group) return false;
      if (group.pipeline_metadata) return true;
      groupId = group.parent_id;
    }
    return false;
  };
  const seen = new Set<string>();
  const targetIds: string[] = [];
  const skippedIds: string[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const obj = objects[id];
    if (obj) {
      (madeByPipeline(obj) ? skippedIds : targetIds).push(id);
      return;
    }
    if (groups[id]) collectDescendantIds(id, groups).forEach(visit);
  };
  ids.forEach(visit);
  return { targetIds, skippedIds };
}

/** The value shared by every item, or `mixed` when they differ. Unset counts as a value of its own. */
export type CommonValue<T> = { mixed: false; value: T | undefined } | { mixed: true };

export function commonValue<T>(values: readonly (T | undefined)[]): CommonValue<T> {
  if (values.length === 0) return { mixed: false, value: undefined };
  const [first, ...rest] = values;
  return rest.every((v) => deepEqual(v, first)) ? { mixed: false, value: first } : { mixed: true };
}

/** `options` with `patch` merged in, or undefined when nothing would change. */
export function mergeOptions(options: WaypointOptions | undefined, patch: OptionsPatch): WaypointOptions | undefined {
  const current = options ?? {};
  let next: WaypointOptions | undefined;
  for (const [name, value] of Object.entries(patch)) {
    const has = Object.prototype.hasOwnProperty.call(current, name);
    if (value === undefined ? !has : has && deepEqual(current[name], value)) continue;
    next ??= { ...current };
    if (value === undefined) delete next[name];
    else next[name] = value;
  }
  return next;
}

/** The fields of `patch` an annotation would change (lines alone take `showLength`), or undefined when none. */
export function mergeAppearance(
  obj: AnnotationObject,
  patch: AnnotationAppearance,
): Partial<AnnotationObject> | undefined {
  let changes: Record<string, unknown> | undefined;
  for (const field of APPEARANCE_FIELDS) {
    const value = patch[field];
    if (value === undefined) continue;
    if (field === 'showLength' && obj.type !== 'line') continue;
    const current = (obj as unknown as Record<string, unknown>)[field];
    if (current === value) continue;
    changes ??= {};
    changes[field] = value;
  }
  return changes as Partial<AnnotationObject> | undefined;
}

/** What "copy attributes" keeps of one element: the options set on it and, on an annotation, how it looks. */
export interface AttributeSnapshot {
  source: { kind: 'waypoint' | 'annotation'; id: string; name: string };
  options: WaypointOptions;
  appearance?: AnnotationAppearance;
}

export function waypointAttributeSnapshot(node: WaypointNode): AttributeSnapshot {
  return {
    source: { kind: 'waypoint', id: node.id, name: node.name ?? '' },
    options: structuredClone(node.options ?? {}),
  };
}

export function annotationAttributeSnapshot(obj: AnnotationObject): AttributeSnapshot {
  const appearance: AnnotationAppearance = { visible: obj.visible, labelVisible: obj.labelVisible };
  if (obj.color !== undefined) appearance.color = obj.color;
  if (obj.type === 'line' && obj.showLength !== undefined) appearance.showLength = obj.showLength;
  return {
    source: { kind: 'annotation', id: obj.id, name: obj.name },
    options: structuredClone(obj.options ?? {}),
    appearance,
  };
}

/** Names an attribute of a snapshot: `options.<name>` or `appearance.<field>`. */
export type AttributeKey = `options.${string}` | `appearance.${AppearanceField}`;

/** Every attribute a snapshot sets, options first (in `optionOrder`, then the rest), then the appearance. */
export function snapshotAttributeKeys(
  snapshot: AttributeSnapshot,
  optionOrder: readonly string[] = [],
): AttributeKey[] {
  const names = Object.keys(snapshot.options);
  const ordered = [
    ...optionOrder.filter((name) => names.includes(name)),
    ...names.filter((name) => !optionOrder.includes(name)),
  ];
  const keys: AttributeKey[] = ordered.map((name) => `options.${name}` as const);
  for (const field of APPEARANCE_FIELDS) {
    if (snapshot.appearance?.[field] !== undefined) keys.push(`appearance.${field}`);
  }
  return keys;
}

/**
 * The patch that pastes a snapshot: every attribute it sets (or only `keys`), merged into the targets.
 * Options the schema does not know (`knownOptions`) are left out.
 */
export function snapshotPatch(
  snapshot: AttributeSnapshot,
  options: { keys?: readonly AttributeKey[]; knownOptions?: readonly string[] } = {},
): AttributesPatch {
  const chosen = options.keys ? new Set<string>(options.keys) : null;
  const take = (key: AttributeKey) => !chosen || chosen.has(key);
  const optionsPatch: OptionsPatch = {};
  for (const [name, value] of Object.entries(snapshot.options)) {
    if (options.knownOptions && !options.knownOptions.includes(name)) continue;
    if (take(`options.${name}`)) optionsPatch[name] = structuredClone(value);
  }
  const appearance: AnnotationAppearance = {};
  for (const field of APPEARANCE_FIELDS) {
    const value = snapshot.appearance?.[field];
    if (value !== undefined && take(`appearance.${field}`)) (appearance as Record<string, unknown>)[field] = value;
  }
  return {
    ...(Object.keys(optionsPatch).length > 0 ? { options: optionsPatch } : {}),
    ...(Object.keys(appearance).length > 0 ? { appearance } : {}),
  };
}
