import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import { WaypointNode, InsertionTarget, WaypointSuppressionSet } from '../../types/store';
import type { SelectOptions } from '../../types/selection';
import { v4 as uuidv4 } from 'uuid';
import { detachFromTree, insertIntoTree } from '../../utils/treeOps';
import {
  findHighestLevelParent,
  findNodeParentId,
  collectDescendantIds,
  getFlattenedNodeIds,
  getNextSequentialName,
  validateAndCorrectInsertionTarget,
  isInsertableContainer,
  expandSelectionWithDescendants,
  mapInsertionTarget,
  collectTopLevelInOrder,
} from '../../utils/treeUtils';
import {
  filterTopLevelIds,
  isRunIdUsedBy,
  remapHierarchicalIds,
  resolveMapElementName,
  runIdRenewer,
} from '../../utils/mapElementTreeUtils';
import { WaypointClipboardPayload } from '../../utils/mapElementClipboard';
import type { RigidTransform } from '../../utils/rigidTransform';
import { commitClearBasePose, commitGroupMove, type GroupMoveOptions } from '../groupMove';
import { waypointCanvasSelectableTest } from '../../utils/waypointFlags';

/**
 * Replaces `targetId` with `replacementIds` at the same position in its parent's children (or in
 * the root list). `nodes` must already be in its final state apart from the parent's children.
 */
function replaceInTree(
  rootIds: string[],
  nodes: Record<string, WaypointNode>,
  targetId: string,
  replacementIds: string[],
): { rootIds: string[]; nodes: Record<string, WaypointNode> } {
  const newRootIds = [...rootIds];
  const newNodes = { ...nodes };
  const rootIdx = newRootIds.indexOf(targetId);

  if (rootIdx !== -1) {
    newRootIds.splice(rootIdx, 1, ...replacementIds);
  } else {
    Object.keys(newNodes).forEach((nid) => {
      const parent = newNodes[nid];
      if (parent.children_ids && parent.children_ids.includes(targetId)) {
        const idx = parent.children_ids.indexOf(targetId);
        const nextChildren = [...parent.children_ids];
        nextChildren.splice(idx, 1, ...replacementIds);
        newNodes[nid] = { ...parent, children_ids: nextChildren };
      }
    });
  }

  return { rootIds: newRootIds, nodes: newNodes };
}

export type NodeSlice = {
  nodes: Record<string, WaypointNode>;
  rootNodeIds: string[];
  selectedNodeIds: string[];
  insertionTarget: InsertionTarget | null;

  anchorNodeId: string | null;
  setAnchorNode: (id: string | null) => void;
  addNode: (node: WaypointNode, parentId?: string | null, options?: { skipRecalculate?: boolean }) => void;
  addNodes: (
    nodes: WaypointNode[],
    parentId?: string | null,
    targetIndex?: number,
    options?: { skipRecalculate?: boolean },
  ) => void;
  updateNode: (id: string, updates: Partial<WaypointNode>, options?: { skipRecalculate?: boolean }) => void;
  updateNodes: (updates: Record<string, Partial<WaypointNode>>, options?: { skipRecalculate?: boolean }) => void;
  renameNode: (id: string, name: string) => void;
  /**
   * Suppresses (true) or un-suppresses the nodes: leaves them out of the route, or puts them back. One undo
   * step; nothing is recorded when no node changes. The selection is left as it is.
   */
  setNodesSuppressed: (ids: string[], suppressed: boolean) => void;
  /** Hides (true) or shows the nodes on the canvas. One undo step; nothing is recorded when no node changes. */
  setNodesHidden: (ids: string[], hidden: boolean) => void;
  groupNodes: (selectedIds: string[]) => string | null;
  ungroupNode: (groupId: string) => void;
  moveNodesInTree: (movingIds: string[], targetId: string, position: 'before' | 'after' | 'inside') => void;
  removeNodes: (ids: string[]) => void;
  reorderNodes: (fromIndex: number, toIndex: number) => void;
  reorderMultipleNodes: (movingIds: string[], targetId: string, position: 'before' | 'after') => void;
  selectNodes: (ids: string[], multi?: boolean, options?: SelectOptions) => void;
  selectAllNodes: () => void;
  deselectAllNodes: () => void;
  explodeGenerator: (id: string) => void;
  /** Replaces a generator with the original subtree it consumed (groups and nested generators included). Returns the restored top-level ids. */
  restoreGeneratorSource: (id: string) => string[];
  duplicateNodes: (ids: string[]) => string[];
  pasteWaypoints: (payload: WaypointClipboardPayload, options?: { asGroup?: boolean }) => string[];
  setInsertionTarget: (target: InsertionTarget | null) => void;
  /**
   * Moves a group or generator with everything in it (and the other outputs of the plugin runs inside) as
   * one body, carrying its reference pose. False when there is nothing to move.
   */
  transformNodeGroup: (id: string, transform: RigidTransform, options?: GroupMoveOptions) => boolean;
  /** Puts the reference pose of a group or generator back on the centre of its contents (contents stay). */
  clearNodeBasePose: (id: string) => void;
};

/**
 * Sets `flag` on the nodes that do not have it yet (or clears it), storing only `true`. Records one undo
 * step and returns true when anything changed.
 */
function setNodeFlag(
  get: () => AppState,
  set: (partial: Partial<AppState>) => void,
  ids: string[],
  flag: 'suppressed' | 'hidden',
  value: boolean,
): boolean {
  const { nodes } = get();
  const changing = [...new Set(ids)].filter((id) => nodes[id] && (nodes[id][flag] === true) !== value);
  if (changing.length === 0) return false;
  get().pushHistorySnapshot();
  const nextNodes = { ...nodes };
  for (const id of changing) {
    const { [flag]: _previous, ...rest } = nextNodes[id];
    nextNodes[id] = value ? { ...rest, [flag]: true } : rest;
  }
  set({ nodes: nextNodes, isDirty: true });
  return true;
}

/**
 * When a group or generator is dissolved (ungroup, explode, restore), its own suppressed / hidden flag is
 * pushed down onto the nodes that take its place, so that nothing in it changes route or visibility.
 * Suppression sets that suppress the container suppress those nodes instead.
 */
function pushDownContainerFlags(
  container: WaypointNode,
  replacementIds: string[],
  nodes: Record<string, WaypointNode>,
  sets: WaypointSuppressionSet[],
): { nodes: Record<string, WaypointNode>; sets: WaypointSuppressionSet[] } {
  const inherited = {
    ...(container.suppressed ? { suppressed: true as const } : {}),
    ...(container.hidden ? { hidden: true as const } : {}),
  };
  let nextNodes = nodes;
  if (Object.keys(inherited).length > 0) {
    nextNodes = { ...nodes };
    for (const id of replacementIds) {
      if (nextNodes[id]) nextNodes[id] = { ...nextNodes[id], ...inherited };
    }
  }
  const nextSets = sets.some((set) => set.suppressed[container.id] === true)
    ? sets.map((set) =>
        set.suppressed[container.id] === true
          ? { ...set, suppressed: { ...set.suppressed, ...Object.fromEntries(replacementIds.map((id) => [id, true])) } }
          : set,
      )
    : sets;
  return { nodes: nextNodes, sets: nextSets };
}

export const createNodeSlice: StateCreator<AppState, [], [], NodeSlice> = (set, get) => ({
  nodes: {},
  rootNodeIds: [],
  selectedNodeIds: [],
  insertionTarget: null,
  anchorNodeId: null,

  setAnchorNode: (id: string | null) => set({ anchorNodeId: id }),

  transformNodeGroup: (id, transform, options) => commitGroupMove(get, set, 'node', id, transform, options),

  clearNodeBasePose: (id) => commitClearBasePose(get, set, 'node', id),

  setInsertionTarget: (target: InsertionTarget | null) =>
    set((state) => ({
      insertionTarget: validateAndCorrectInsertionTarget(target, state.rootNodeIds, state.nodes),
    })),

  addNodes: (
    nodesToAdd: WaypointNode[],
    parentId?: string | null,
    targetIndex?: number,
    options?: { skipRecalculate?: boolean },
  ) => {
    if (!nodesToAdd || nodesToAdd.length === 0) return;
    get().pushHistorySnapshot();
    set((state) => {
      const newNodes = { ...state.nodes };
      nodesToAdd.forEach((n) => {
        newNodes[n.id] = n;
      });
      const nodeIds = nodesToAdd.map((n) => n.id);
      let newRootIds = [...state.rootNodeIds];

      const isExplicitPlacement = parentId !== undefined || targetIndex !== undefined;
      const effectiveParentId =
        parentId !== undefined ? (parentId ?? undefined) : (state.insertionTarget?.parentId ?? undefined);

      let nextInsertionTarget = state.insertionTarget;

      if (effectiveParentId && newNodes[effectiveParentId]) {
        const parent = newNodes[effectiveParentId];
        const children = [...(parent.children_ids || [])];
        let insIdx = targetIndex !== undefined ? Math.min(targetIndex, children.length) : children.length;

        if (
          !isExplicitPlacement &&
          state.insertionTarget?.parentId === effectiveParentId &&
          state.insertionTarget.index >= 0
        ) {
          insIdx = Math.min(state.insertionTarget.index, children.length);
        }

        children.splice(insIdx, 0, ...nodeIds);
        newNodes[effectiveParentId] = {
          ...parent,
          children_ids: children,
        };

        if (
          !isExplicitPlacement &&
          state.insertionTarget?.parentId === effectiveParentId &&
          state.insertionTarget.index >= 0
        ) {
          nextInsertionTarget = { parentId: effectiveParentId, index: insIdx + nodeIds.length };
        }
      } else {
        let insIdx = targetIndex !== undefined ? Math.min(targetIndex, newRootIds.length) : newRootIds.length;

        if (
          !isExplicitPlacement &&
          state.insertionTarget?.parentId === null &&
          state.insertionTarget !== null &&
          state.insertionTarget.index >= 0
        ) {
          insIdx = Math.min(state.insertionTarget.index, newRootIds.length);
        }

        newRootIds.splice(insIdx, 0, ...nodeIds);

        if (!isExplicitPlacement && state.insertionTarget?.parentId === null && state.insertionTarget.index >= 0) {
          nextInsertionTarget = { parentId: null, index: insIdx + nodeIds.length };
        }
      }

      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        insertionTarget: validateAndCorrectInsertionTarget(nextInsertionTarget, newRootIds, newNodes),
        isDirty: true,
      };
    });
    if (!options?.skipRecalculate && get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(150);
    }
  },

  addNode: (node: WaypointNode, parentId?: string | null, options?: { skipRecalculate?: boolean }) => {
    get().addNodes([node], parentId, undefined, options);
  },

  updateNode: (id: string, updates: Partial<WaypointNode>, options?: { skipRecalculate?: boolean }) => {
    if (!options?.skipRecalculate) {
      get().pushHistorySnapshot();
    }
    set((state) => {
      const existing = state.nodes[id];
      if (!existing) return state;
      return {
        nodes: {
          ...state.nodes,
          [id]: { ...existing, ...updates },
        },
        isDirty: true,
      };
    });
    if (!options?.skipRecalculate && get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(200);
    }
  },

  renameNode: (id: string, name: string) => {
    const trimmed = name.trim();
    const existing = get().nodes[id];
    if (!existing || (existing.name ?? '') === trimmed) return;
    // An empty name removes it (the node is shown by its type again).
    get().updateNode(id, { name: trimmed || undefined });
  },

  setNodesSuppressed: (ids, suppressed) => {
    if (!setNodeFlag(get, set, ids, 'suppressed', suppressed)) return;
    // The route changed, so a calculated path is out of date.
    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(200);
    }
  },

  setNodesHidden: (ids, hidden) => {
    setNodeFlag(get, set, ids, 'hidden', hidden);
  },

  updateNodes: (updates: Record<string, Partial<WaypointNode>>, options?: { skipRecalculate?: boolean }) => {
    if (!options?.skipRecalculate) {
      get().pushHistorySnapshot();
    }
    set((state) => {
      const nextNodes = { ...state.nodes };
      Object.entries(updates).forEach(([id, upd]) => {
        if (nextNodes[id]) {
          nextNodes[id] = { ...nextNodes[id], ...upd };
        }
      });
      return {
        nodes: nextNodes,
        isDirty: true,
      };
    });
    if (!options?.skipRecalculate && get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(200);
    }
  },

  groupNodes: (selectedIds: string[]): string | null => {
    if (!selectedIds || selectedIds.length === 0) return null;
    get().pushHistorySnapshot();

    const newGroupId = uuidv4();

    set((state) => {
      // 1. 最上位階層の親IDと挿入インデックスを特定
      const { parentId: targetParentId, insertIndex } = findHighestLevelParent(
        selectedIds,
        state.rootNodeIds,
        state.nodes,
      );

      // 2. 連番でグループ名を生成 ("Group 1", "Group 2", ...)
      const existingNames = Object.values(state.nodes)
        .filter((n) => n.type === 'manual_group' || n.type === 'group' || n.type === 'generator')
        .map((n) => n.name);
      const groupName = getNextSequentialName('Group', existingNames);

      // 3. 選択されたアイテム群の順序をツリー全体の走査順でソート
      const flatNodeIds = getFlattenedNodeIds(state.rootNodeIds, state.nodes);
      // 親が選択されている場合、その子孫は children_ids 内に既に含まれているため、トップレベル選択ノードのみをグループ直下に入れる
      const directMovingIds = collectTopLevelInOrder(flatNodeIds, new Set(selectedIds), state.nodes);

      if (directMovingIds.length === 0) return state;

      const newNodes = { ...state.nodes };
      let newRootIds = [...state.rootNodeIds];
      const movingSet = new Set(directMovingIds);

      // 4. 移動するノードを元の親 / Root から削除
      newRootIds = newRootIds.filter((id) => !movingSet.has(id));
      Object.keys(newNodes).forEach((nid) => {
        const node = newNodes[nid];
        if (node.children_ids) {
          newNodes[nid] = {
            ...node,
            children_ids: node.children_ids.filter((cid) => !movingSet.has(cid)),
          };
        }
      });

      // 5. 新規グループノードを作成
      const newGroupNode: WaypointNode = {
        id: newGroupId,
        type: 'manual_group',
        name: groupName,
        children_ids: directMovingIds,
      };
      newNodes[newGroupId] = newGroupNode;

      // 6. 新規グループを配置
      if (targetParentId && newNodes[targetParentId]) {
        const parentNode = newNodes[targetParentId];
        const currentChildren = [...(parentNode.children_ids || [])];
        const safeIdx = Math.min(insertIndex, currentChildren.length);
        currentChildren.splice(safeIdx, 0, newGroupId);
        newNodes[targetParentId] = {
          ...parentNode,
          children_ids: currentChildren,
        };
      } else {
        const safeIdx = Math.min(insertIndex, newRootIds.length);
        newRootIds.splice(safeIdx, 0, newGroupId);
      }

      const nextTarget = mapInsertionTarget(
        state.insertionTarget,
        state.rootNodeIds,
        state.nodes,
        newRootIds,
        newNodes,
      );

      const nextSelected = expandSelectionWithDescendants([newGroupId], newNodes);
      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        insertionTarget: nextTarget,
        selectedNodeIds: nextSelected,
        selection: { type: 'nodes', ids: nextSelected },
        selectedAnnotationIds: [],
        activeCustomLayerId: null,
        selectedEditObjectId: null,
        isDirty: true,
      };
    });

    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(100);
    }

    return newGroupId;
  },

  ungroupNode: (groupId: string) => {
    get().pushHistorySnapshot();
    set((state) => {
      const groupNode = state.nodes[groupId];
      if (
        !groupNode ||
        (groupNode.type !== 'manual_group' && groupNode.type !== 'group' && groupNode.type !== 'generator')
      ) {
        return state;
      }

      const childIds = groupNode.children_ids || [];
      const withoutGroup = { ...state.nodes };
      delete withoutGroup[groupId];

      const replaced = replaceInTree(state.rootNodeIds, withoutGroup, groupId, childIds);
      const newRootIds = replaced.rootIds;
      const { nodes: newNodes, sets: waypointSuppressionSets } = pushDownContainerFlags(
        groupNode,
        childIds,
        replaced.nodes,
        state.waypointSuppressionSets,
      );

      const nextTarget = mapInsertionTarget(
        state.insertionTarget,
        state.rootNodeIds,
        state.nodes,
        newRootIds,
        newNodes,
      );

      const nextSelected = expandSelectionWithDescendants(childIds, newNodes);
      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        waypointSuppressionSets,
        insertionTarget: nextTarget,
        selectedNodeIds: nextSelected,
        selection: nextSelected.length > 0 ? { type: 'nodes', ids: nextSelected } : { type: 'none' },
        selectedAnnotationIds: [],
        activeCustomLayerId: null,
        selectedEditObjectId: null,
        isDirty: true,
      };
    });

    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(100);
    }
  },

  explodeGenerator: (id: string) => {
    get().ungroupNode(id);
  },

  restoreGeneratorSource: (id: string) => {
    const generator = get().nodes[id];
    if (!generator || generator.type !== 'generator' || !generator.source_snapshot) return [];
    get().pushHistorySnapshot();

    let restoredIds: string[] = [];
    set((state) => {
      const snapshot = state.nodes[id].source_snapshot!;
      // 新しい ID で作り直す。ジェネレーターを複製してから戻した場合でも ID が衝突しない。
      const remapped = remapHierarchicalIds(snapshot.topLevelIds, snapshot.nodes);
      restoredIds = remapped.newTopLevelIds;

      const withoutGenerator = { ...state.nodes };
      collectDescendantIds(id, state.nodes).forEach((childId) => delete withoutGenerator[childId]);
      delete withoutGenerator[id];

      const replaced = replaceInTree(state.rootNodeIds, { ...withoutGenerator, ...remapped.newItems }, id, restoredIds);
      const newRootIds = replaced.rootIds;
      const { nodes: newNodes, sets: waypointSuppressionSets } = pushDownContainerFlags(
        state.nodes[id],
        restoredIds,
        replaced.nodes,
        state.waypointSuppressionSets,
      );

      const nextTarget = mapInsertionTarget(
        state.insertionTarget,
        state.rootNodeIds,
        state.nodes,
        newRootIds,
        newNodes,
      );

      const nextSelected = expandSelectionWithDescendants(restoredIds, newNodes);
      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        waypointSuppressionSets,
        insertionTarget: nextTarget,
        selectedNodeIds: nextSelected,
        selection: nextSelected.length > 0 ? { type: 'nodes', ids: nextSelected } : { type: 'none' },
        selectedAnnotationIds: [],
        activeCustomLayerId: null,
        selectedEditObjectId: null,
        isDirty: true,
      };
    });

    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(100);
    }

    return restoredIds;
  },

  moveNodesInTree: (movingIds: string[], targetId: string, position: 'before' | 'after' | 'inside') => {
    if (!movingIds || movingIds.length === 0 || !targetId) return;
    if (movingIds.includes(targetId) && position !== 'inside') return;

    if (position === 'inside') {
      const targetNode = get().nodes[targetId];
      if (!targetNode || !isInsertableContainer(targetNode)) {
        return; // generator や manual へのドロップ投入拒絶
      }
    }

    get().pushHistorySnapshot();

    set((state) => {
      // 1. 循環参照防止: targetId が movingIds のいずれかの子孫であれば操作を拒否
      for (const movingId of movingIds) {
        const descendants = collectDescendantIds(movingId, state.nodes);
        if (descendants.includes(targetId) || movingId === targetId) {
          return state; // 循環参照を防止
        }
      }

      // 2. 移動対象のトップレベルノードのみを順序を維持して抽出
      const flatNodeIds = getFlattenedNodeIds(state.rootNodeIds, state.nodes);
      const directMovingIds = collectTopLevelInOrder(flatNodeIds, new Set(movingIds), state.nodes);

      if (directMovingIds.length === 0) return state;

      // 3. 元の親 / Root から削除し、4. ドロップ位置に挿入
      const detached = detachFromTree({ rootIds: state.rootNodeIds, containers: state.nodes }, directMovingIds);
      const { rootIds: newRootIds, containers: newNodes } = insertIntoTree(
        detached,
        directMovingIds,
        targetId,
        position,
        position === 'inside'
          ? undefined
          : (findNodeParentId(targetId, detached.rootIds, detached.containers) ?? undefined),
      );

      const nextTarget = mapInsertionTarget(
        state.insertionTarget,
        state.rootNodeIds,
        state.nodes,
        newRootIds,
        newNodes,
      );

      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        insertionTarget: nextTarget,
        isDirty: true,
      };
    });

    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(100);
    }
  },

  reorderNodes: (fromIndex: number, toIndex: number) => {
    get().pushHistorySnapshot();
    set((state) => {
      const newRootIds = [...state.rootNodeIds];
      const [moved] = newRootIds.splice(fromIndex, 1);
      newRootIds.splice(toIndex, 0, moved);
      return { rootNodeIds: newRootIds, isDirty: true };
    });
    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(100);
    }
  },

  reorderMultipleNodes: (movingIds: string[], targetId: string, position: 'before' | 'after') => {
    get().moveNodesInTree(movingIds, targetId, position);
  },

  removeNodes: (ids: string[]) => {
    get().pushHistorySnapshot();
    set((state) => {
      const newNodes = { ...state.nodes };
      const idsToRemove = new Set<string>();
      ids.forEach((id) => {
        idsToRemove.add(id);
        const descendants = collectDescendantIds(id, newNodes);
        descendants.forEach((dId) => idsToRemove.add(dId));
      });

      idsToRemove.forEach((id) => {
        delete newNodes[id];
      });
      const newRootIds = state.rootNodeIds.filter((rid) => !idsToRemove.has(rid));

      Object.keys(newNodes).forEach((nid) => {
        const node = newNodes[nid];
        if (node.children_ids && node.children_ids.some((cid) => idsToRemove.has(cid))) {
          newNodes[nid] = {
            ...node,
            children_ids: node.children_ids.filter((cid) => !idsToRemove.has(cid)),
          };
        }
      });

      const nextTarget = mapInsertionTarget(
        state.insertionTarget,
        state.rootNodeIds,
        state.nodes,
        newRootIds,
        newNodes,
      );

      const nextSelected = state.selectedNodeIds.filter((id) => !idsToRemove.has(id));
      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        insertionTarget: nextTarget,
        selectedNodeIds: nextSelected,
        selection: nextSelected.length > 0 ? { type: 'nodes', ids: nextSelected } : { type: 'none' },
        anchorNodeId: state.anchorNodeId && idsToRemove.has(state.anchorNodeId) ? null : state.anchorNodeId,
        isDirty: true,
      };
    });
    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().recalculatePath({ immediate: true });
    }
  },

  selectNodes: (ids: string[], multi = false, options?: SelectOptions) => {
    const state = get();
    // グループが含まれる場合、その全子孫ノードIDを自動収集して展開（generatorは除外）
    const targetIds = expandSelectionWithDescendants(ids, state.nodes);

    const nextIds = multi
      ? (() => {
          const current = new Set(state.selectedNodeIds);
          const allSelected = targetIds.every((id) => current.has(id));
          if (allSelected) {
            targetIds.forEach((id) => current.delete(id));
          } else {
            targetIds.forEach((id) => current.add(id));
          }
          return Array.from(current);
        })()
      : targetIds;

    state.setSelection(nextIds.length > 0 ? { type: 'nodes', ids: nextIds } : { type: 'none' }, options);
    if (nextIds.length > 0 && state.isAnnotationEditMode) {
      set({ isAnnotationEditMode: false });
    }
  },

  selectAllNodes: () => {
    // Only what the canvas could pick: hidden waypoints (unless highlighted) and, when the View menu says
    // so, suppressed ones are left out.
    const selectable = waypointCanvasSelectableTest(get());
    const ids = Object.keys(get().nodes).filter(selectable);
    get().setSelection(ids.length > 0 ? { type: 'nodes', ids } : { type: 'none' });
  },

  deselectAllNodes: () => {
    get().setSelection({ type: 'none' });
  },

  duplicateNodes: (ids: string[]) => {
    if (!ids || ids.length === 0) return [];
    get().pushHistorySnapshot();

    let createdTopLevelIds: string[] = [];

    set((state) => {
      const flatNodeIds = getFlattenedNodeIds(state.rootNodeIds, state.nodes);
      const topLevelIds = filterTopLevelIds(ids, flatNodeIds, (id) => collectDescendantIds(id, state.nodes));
      if (topLevelIds.length === 0) return state;

      const existingNames = new Set(
        Object.values(state.nodes)
          .map((n) => n.name)
          .filter(Boolean) as string[],
      );

      const renewRunId = runIdRenewer(isRunIdUsedBy(state.nodes));
      const remapResult = remapHierarchicalIds(topLevelIds, state.nodes, {
        onCloneItem: (cloned) => {
          if (cloned.name) {
            cloned.name = resolveMapElementName(cloned.name, { existingNames, forceCopySuffix: true });
          }
          if (cloned.source_execution_id) cloned.source_execution_id = renewRunId(cloned.source_execution_id);
          // オフセットは加算せず元座標をそのまま維持
        },
      });

      createdTopLevelIds = remapResult.newTopLevelIds;
      const newNodes = { ...state.nodes, ...remapResult.newItems };
      let newRootIds = [...state.rootNodeIds];

      let nextInsertionTarget = state.insertionTarget;
      const validTarget = validateAndCorrectInsertionTarget(state.insertionTarget, newRootIds, newNodes);

      if (validTarget) {
        if (validTarget.parentId !== null && newNodes[validTarget.parentId]) {
          const parent = newNodes[validTarget.parentId];
          const siblings = [...(parent.children_ids || [])];
          siblings.splice(validTarget.index, 0, ...createdTopLevelIds);
          newNodes[validTarget.parentId] = {
            ...parent,
            children_ids: siblings,
          };
          nextInsertionTarget = {
            parentId: validTarget.parentId,
            index: validTarget.index + createdTopLevelIds.length,
          };
        } else {
          newRootIds.splice(validTarget.index, 0, ...createdTopLevelIds);
          nextInsertionTarget = {
            parentId: null,
            index: validTarget.index + createdTopLevelIds.length,
          };
        }
      } else {
        newRootIds.push(...createdTopLevelIds);
        nextInsertionTarget = null;
      }

      const nextSelected = expandSelectionWithDescendants(createdTopLevelIds, newNodes);
      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        insertionTarget: validateAndCorrectInsertionTarget(nextInsertionTarget, newRootIds, newNodes),
        selectedNodeIds: nextSelected,
        selection: nextSelected.length > 0 ? { type: 'nodes', ids: nextSelected } : { type: 'none' },
        selectedAnnotationIds: [],
        activeCustomLayerId: null,
        selectedEditObjectId: null,
        isDirty: true,
      };
    });

    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(150);
    }

    return createdTopLevelIds;
  },

  pasteWaypoints: (payload: WaypointClipboardPayload, options?: { asGroup?: boolean }) => {
    if (!payload || !payload.topLevelIds || payload.topLevelIds.length === 0) return [];
    get().pushHistorySnapshot();

    let finalTopLevelIds: string[] = [];

    set((state) => {
      const existingNames = new Set(
        Object.values(state.nodes)
          .map((n) => n.name)
          .filter(Boolean) as string[],
      );

      // 1. クリップボード内のノード群のIDを新規UUIDへ再採番
      const renewRunId = runIdRenewer(isRunIdUsedBy(state.nodes));
      const remapResult = remapHierarchicalIds(payload.topLevelIds, payload.nodes, {
        onCloneItem: (cloned) => {
          if (cloned.name) {
            // 同名が存在すれば (Copy) を付加、別ウィンドウ等で同名がなければ元の名前を維持
            cloned.name = resolveMapElementName(cloned.name, { existingNames, forceCopySuffix: false });
          }
          if (cloned.source_execution_id) cloned.source_execution_id = renewRunId(cloned.source_execution_id);
        },
      });

      const newNodes = { ...state.nodes, ...remapResult.newItems };
      let newRootIds = [...state.rootNodeIds];
      let insertTopLevelIds = remapResult.newTopLevelIds;

      // 2. asGroup が指定されている場合、新規 manual_group を作成してまとめる
      if (options?.asGroup) {
        const newGroupId = uuidv4();
        const existingGroupNames = Object.values(state.nodes)
          .filter((n) => n.type === 'manual_group' || n.type === 'group' || n.type === 'generator')
          .map((n) => n.name);
        const groupName = getNextSequentialName('Group', existingGroupNames);

        const groupNode: WaypointNode = {
          id: newGroupId,
          type: 'manual_group',
          name: groupName,
          children_ids: remapResult.newTopLevelIds,
        };

        newNodes[newGroupId] = groupNode;
        insertTopLevelIds = [newGroupId];
      }

      finalTopLevelIds = insertTopLevelIds;

      // 3. 挿入位置の決定（insertionTarget 優先、次に単一選択ノード直後、または末尾）
      let targetToUse = state.insertionTarget;
      if (!targetToUse && state.selectedNodeIds.length === 1) {
        const selId = state.selectedNodeIds[0];
        const selNode = state.nodes[selId];
        if (selNode && isInsertableContainer(selNode)) {
          // グループ選択中ならそのグループの末尾
          targetToUse = { parentId: selId, index: (selNode.children_ids || []).length };
        } else {
          // ノード選択中ならその直後
          const parentId = findNodeParentId(selId, state.rootNodeIds, state.nodes);
          const siblings = parentId ? state.nodes[parentId]?.children_ids || [] : state.rootNodeIds;
          const idx = siblings.indexOf(selId);
          if (idx !== -1) {
            targetToUse = { parentId, index: idx + 1 };
          }
        }
      }

      let nextInsertionTarget: InsertionTarget | null = null;
      const validTarget = validateAndCorrectInsertionTarget(targetToUse, newRootIds, newNodes);

      if (validTarget) {
        if (validTarget.parentId !== null && newNodes[validTarget.parentId]) {
          const parent = newNodes[validTarget.parentId];
          const siblings = [...(parent.children_ids || [])];
          siblings.splice(validTarget.index, 0, ...insertTopLevelIds);
          newNodes[validTarget.parentId] = {
            ...parent,
            children_ids: siblings,
          };
          // 元の insertionTarget が明示的に設定されていた場合のみインデックスを進め、
          // 選択フォールバック等で挿入した場合は insertionTarget を null のままにして不要なバー残留を防ぐ
          if (state.insertionTarget !== null) {
            nextInsertionTarget = {
              parentId: validTarget.parentId,
              index: validTarget.index + insertTopLevelIds.length,
            };
          }
        } else {
          newRootIds.splice(validTarget.index, 0, ...insertTopLevelIds);
          if (state.insertionTarget !== null) {
            nextInsertionTarget = {
              parentId: null,
              index: validTarget.index + insertTopLevelIds.length,
            };
          }
        }
      } else {
        newRootIds.push(...insertTopLevelIds);
        nextInsertionTarget = null;
      }

      const nextSelected = expandSelectionWithDescendants(finalTopLevelIds, newNodes);
      return {
        nodes: newNodes,
        rootNodeIds: newRootIds,
        insertionTarget: validateAndCorrectInsertionTarget(nextInsertionTarget, newRootIds, newNodes),
        selectedNodeIds: nextSelected,
        selection: nextSelected.length > 0 ? { type: 'nodes', ids: nextSelected } : { type: 'none' },
        selectedAnnotationIds: [],
        activeCustomLayerId: null,
        selectedEditObjectId: null,
        isDirty: true,
      };
    });

    if (get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(150);
    }

    return finalTopLevelIds;
  },
});
