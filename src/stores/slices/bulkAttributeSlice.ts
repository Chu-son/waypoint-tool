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

/** Elements named for "copy / paste attributes": waypoints or annotations (groups give what they hold). */
export interface AttributeElements {
  kind: 'nodes' | 'annotations';
  ids: string[];
}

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
  /** The elements the "paste selected attributes" dialog pastes onto, while it is open. */
  attributePasteDialog: AttributeElements | null;

  /**
   * Merges `patch` into the custom options of the waypoints a selection stands for (`waypointAttributeTargets`:
   * groups and generators give their waypoints). One undo step; none when nothing changes. Returns how many
   * waypoints changed.
   */
  setNodesOptions: (ids: string[], patch: OptionsPatch) => number;
  /** The same for annotations (groups give their objects), with their appearance. */
  setAnnotationsAttributes: (ids: string[], patch: AttributesPatch) => number;

  /**
   * Copies the attributes of one waypoint or annotation (`from`, or else the selection). False when that is not
   * exactly one waypoint or annotation object.
   */
  copyAttributes: (from?: AttributeElements) => boolean;
  /**
   * Merges the copied attributes (all of them, or only `keys`) into elements (`onto`, or else the selection).
   * Pasting onto waypoints takes the options only. One undo step. Null when there is no copy or no elements.
   */
  pasteAttributes: (options?: { onto?: AttributeElements; keys?: AttributeKey[] }) => AttributePasteResult | null;
  /** Opens the dialog that chooses which copied attributes to paste onto `onto` (or else the selection). */
  openAttributePasteDialog: (onto?: AttributeElements) => void;
  closeAttributePasteDialog: () => void;
};

/** The selection as elements for "copy / paste attributes", or null when no waypoint or annotation is selected. */
export function selectedAttributeElements(state: Pick<AppState, 'selection'>): AttributeElements | null {
  const { selection } = state;
  if ((selection.type === 'nodes' || selection.type === 'annotations') && selection.ids.length > 0) {
    return { kind: selection.type, ids: selection.ids };
  }
  return null;
}

export const createBulkAttributeSlice: StateCreator<AppState, [], [], BulkAttributeSlice> = (set, get) => ({
  attributeClipboard: null,
  attributePasteDialog: null,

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

  copyAttributes: (from) => {
    const elements = from ?? selectedAttributeElements(get());
    if (!elements || elements.ids.length !== 1) return false;
    const [id] = elements.ids;
    if (elements.kind === 'nodes') {
      const node = get().nodes[id];
      if (node?.type !== 'manual') return false;
      set({ attributeClipboard: waypointAttributeSnapshot(node) });
      return true;
    }
    const obj = get().annotationObjects[id];
    if (!obj) return false;
    set({ attributeClipboard: annotationAttributeSnapshot(obj) });
    return true;
  },

  pasteAttributes: (options = {}) => {
    const { attributeClipboard, optionsSchema } = get();
    const onto = options.onto ?? selectedAttributeElements(get());
    if (!attributeClipboard || !onto || onto.ids.length === 0) return null;

    const knownOptions = (optionsSchema?.options ?? []).map((opt) => opt.name);
    const patch = snapshotPatch(attributeClipboard, { keys: options.keys, knownOptions });
    const unknownOptions = Object.keys(attributeClipboard.options).filter(
      (name) => !knownOptions.includes(name) && (!options.keys || options.keys.includes(`options.${name}`)),
    );

    if (onto.kind === 'nodes') {
      const { targetIds, skippedIds } = waypointAttributeTargets(onto.ids, get().nodes);
      const changedCount = patch.options ? get().setNodesOptions(onto.ids, patch.options) : 0;
      return { changedCount, targetCount: targetIds.length, skippedCount: skippedIds.length, unknownOptions };
    }
    const { annotationObjects, annotationGroups } = get();
    const { targetIds, skippedIds } = annotationAttributeTargets(onto.ids, annotationObjects, annotationGroups);
    const changedCount = get().setAnnotationsAttributes(onto.ids, patch);
    return { changedCount, targetCount: targetIds.length, skippedCount: skippedIds.length, unknownOptions };
  },

  openAttributePasteDialog: (onto) => {
    const elements = onto ?? selectedAttributeElements(get());
    if (!get().attributeClipboard || !elements) return;
    set({ attributePasteDialog: elements });
    get().pushModal('paste_attributes');
  },

  closeAttributePasteDialog: () => get().closeModal('paste_attributes'),
});
