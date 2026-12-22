import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import type { AnnotationObject, WaypointNode } from '../../types/store';
import {
  annotationAttributeSnapshot,
  annotationAttributeTargets,
  mergeAppearance,
  mergeOptions,
  snapshotPatch,
  waypointAttributeSnapshot,
  waypointAttributeTargets,
  type AttributeKey,
  type AttributeSnapshot,
  type AttributesPatch,
  type OptionsPatch,
} from '../../utils/bulkAttributes';

/** What a paste of attributes did. */
export interface AttributePasteResult {
  /** Elements that changed. */
  changedCount: number;
  /** Elements that took the paste (changed or already had those values). */
  targetCount: number;
  /** Selected elements left out (made by a pipeline). */
  skippedCount: number;
  /** Options of the copy that the schema no longer has, left out. */
  unknownOptions: string[];
}

export type BulkAttributeSlice = {
  /**
   * The attributes taken by "copy attributes", pasted onto other elements by "paste attributes". Kept in the
   * app only (not the system clipboard), not saved, not undone; cleared when another project is opened.
   */
  attributeClipboard: AttributeSnapshot | null;

  /**
   * Merges `patch` into the custom options of the waypoints a selection stands for (`waypointAttributeTargets`:
   * groups and generators give their waypoints). One undo step; none when nothing changes. Returns how many
   * waypoints changed.
   */
  setNodesOptions: (ids: string[], patch: OptionsPatch) => number;
  /** The same for annotations (groups give their objects), with their appearance. */
  setAnnotationsAttributes: (ids: string[], patch: AttributesPatch) => number;

  /** Copies the attributes of the one selected waypoint or annotation. False when not exactly one is selected. */
  copyAttributes: () => boolean;
  /**
   * Merges the copied attributes (all of them, or only `keys`) into the selected elements. Pasting onto waypoints
   * takes the options only. One undo step. Null when there is no copy or nothing is selected.
   */
  pasteAttributes: (options?: { keys?: AttributeKey[] }) => AttributePasteResult | null;
};

export const createBulkAttributeSlice: StateCreator<AppState, [], [], BulkAttributeSlice> = (set, get) => ({
  attributeClipboard: null,

  setNodesOptions: (ids, patch) => {
    const { nodes } = get();
    const { targetIds } = waypointAttributeTargets(ids, nodes);
    const changed: Record<string, WaypointNode> = {};
    for (const id of targetIds) {
      const options = mergeOptions(nodes[id].options, patch);
      if (options) changed[id] = { ...nodes[id], options };
    }
    const count = Object.keys(changed).length;
    if (count === 0) return 0;
    get().pushHistorySnapshot();
    set({ nodes: { ...nodes, ...changed }, isDirty: true });
    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(200);
    }
    return count;
  },

  setAnnotationsAttributes: (ids, patch) => {
    const { annotationObjects, annotationGroups } = get();
    const { targetIds } = annotationAttributeTargets(ids, annotationObjects, annotationGroups);
    const changed: Record<string, AnnotationObject> = {};
    for (const id of targetIds) {
      const obj = annotationObjects[id];
      const options = patch.options ? mergeOptions(obj.options, patch.options) : undefined;
      const appearance = patch.appearance ? mergeAppearance(obj, patch.appearance) : undefined;
      if (options || appearance) {
        changed[id] = { ...obj, ...appearance, ...(options ? { options } : {}) } as AnnotationObject;
      }
    }
    const count = Object.keys(changed).length;
    if (count === 0) return 0;
    get().pushHistorySnapshot();
    set({ annotationObjects: { ...annotationObjects, ...changed }, isDirty: true });
    return count;
  },

  copyAttributes: () => {
    const { selection, nodes, annotationObjects } = get();
    if (selection.type === 'nodes' && selection.ids.length === 1) {
      const node = nodes[selection.ids[0]];
      if (node?.type !== 'manual') return false;
      set({ attributeClipboard: waypointAttributeSnapshot(node) });
      return true;
    }
    if (selection.type === 'annotations' && selection.ids.length === 1) {
      const obj = annotationObjects[selection.ids[0]];
      if (!obj) return false;
      set({ attributeClipboard: annotationAttributeSnapshot(obj) });
      return true;
    }
    return false;
  },

  pasteAttributes: (options = {}) => {
    const { attributeClipboard, selection, optionsSchema } = get();
    if (!attributeClipboard) return null;
    if (selection.type !== 'nodes' && selection.type !== 'annotations') return null;

    const knownOptions = (optionsSchema?.options ?? []).map((opt) => opt.name);
    const patch = snapshotPatch(attributeClipboard, { keys: options.keys, knownOptions });
    const unknownOptions = Object.keys(attributeClipboard.options).filter(
      (name) => !knownOptions.includes(name) && (!options.keys || options.keys.includes(`options.${name}`)),
    );

    if (selection.type === 'nodes') {
      const { targetIds, skippedIds } = waypointAttributeTargets(selection.ids, get().nodes);
      const changedCount = patch.options ? get().setNodesOptions(selection.ids, patch.options) : 0;
      return { changedCount, targetCount: targetIds.length, skippedCount: skippedIds.length, unknownOptions };
    }
    const { annotationObjects, annotationGroups } = get();
    const { targetIds, skippedIds } = annotationAttributeTargets(selection.ids, annotationObjects, annotationGroups);
    const changedCount = get().setAnnotationsAttributes(selection.ids, patch);
    return { changedCount, targetCount: targetIds.length, skippedCount: skippedIds.length, unknownOptions };
  },
});
