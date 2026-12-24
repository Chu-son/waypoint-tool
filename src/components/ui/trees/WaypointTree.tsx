import React, { useMemo } from 'react';
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from '../common/ContextMenu';
import { useAppStore } from '../../../stores/appStore';
import {
  Layers,
  GripVertical,
  Anchor,
  Code2,
  Unlink,
  Trash2,
  Copy,
  FolderPlus,
  Edit2,
  ArrowDownToLine,
  Scissors,
  Ban,
  Eye,
  EyeOff,
} from 'lucide-react';
import { DndContext, closestCenter, DragEndEvent, DragStartEvent, DragOverlay } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { WaypointNode } from '../../../types/store';
import {
  getFlattenedWaypointIds,
  getActiveWaypointIds,
  getVisibleTreeNodes,
  computeDragDropPosition,
  findNodeParentId,
  getNodeDepth,
  getNodesAfterInsertionTarget,
  isInsertableContainer,
  escapeCollapsedInsertionTarget,
  determineMultiDepthDropTarget,
  getAncestorIds,
  getHighlightedContainerIds,
  buildParentIndex,
} from '../../../utils/treeUtils';
import { useTreeItemSelection } from '../../../hooks/useTreeItemSelection';
import { useTreeInteractionState } from '../../../hooks/useTreeInteractionState';
import { useTreeReveal } from '../../../hooks/useTreeReveal';
import { INSERTION_BAR_ID, InsertionBarItem } from './InsertionBarItem';
import { SortableTreeNodeItem } from './WaypointTreeRow';
import { useStableCallback } from '../../../hooks/useStableCallback';
import { effectiveWaypointFlags, flagsOf } from '../../../utils/waypointFlags';
import { useT } from '../../../hooks/useT';
import { waypointDisplayName } from '../../../utils/waypointName';
import { TREE_MENU_SHORTCUT } from './core/treeMenuShortcuts';
import { PasteMenuItems } from './core/PasteMenuItems';
import { AttributeMenuItems } from './core/AttributeMenuItems';

export function WaypointTree() {
  const t = useT();
  const rootNodeIds = useAppStore((state) => state.rootNodeIds);
  const nodes = useAppStore((state) => state.nodes);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const selectNodes = useAppStore((state) => state.selectNodes);
  const duplicateNodes = useAppStore((state) => state.duplicateNodes);
  const moveNodesInTree = useAppStore((state) => state.moveNodesInTree);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);
  const groupNodes = useAppStore((state) => state.groupNodes);
  const ungroupNode = useAppStore((state) => state.ungroupNode);
  const renameNode = useAppStore((state) => state.renameNode);
  const removeNodes = useAppStore((state) => state.removeNodes);
  const activateTab = useAppStore((state) => state.activateTab);
  const openPluginDataModal = useAppStore((state) => state.openPluginDataModal);
  const anchorNodeId = useAppStore((state) => state.anchorNodeId);
  const setAnchorNode = useAppStore((state) => state.setAnchorNode);
  const elementCopyState = useAppStore((state) => state.elementCopyState);
  const setElementCopyState = useAppStore((state) => state.setElementCopyState);
  const insertionTarget = useAppStore((state) => state.insertionTarget);
  const setInsertionTarget = useAppStore((state) => state.setInsertionTarget);
  const copySelectedMapElements = useAppStore((state) => state.copySelectedMapElements);
  const cutSelectedMapElements = useAppStore((state) => state.cutSelectedMapElements);
  const pasteMapElements = useAppStore((state) => state.pasteMapElements);
  const setNodesSuppressed = useAppStore((state) => state.setNodesSuppressed);
  const setNodesHidden = useAppStore((state) => state.setNodesHidden);
  const highlightExcluded = useAppStore((state) => state.highlightExcludedWaypoints);

  const {
    expanded: expandedNodes,
    setExpanded: setExpandedNodes,
    editingId: editingNodeId,
    setEditingId: setEditingNodeId,
    activeDragId,
    setActiveDragId,
    contextMenu: menuState,
    setContextMenu: setMenuState,
    sensors,
  } = useTreeInteractionState();
  const contextMenu = menuState && { nodeId: menuState.id, x: menuState.x, y: menuState.y };
  const setContextMenu = (m: { nodeId: string | null; x: number; y: number } | null) =>
    setMenuState(m && { id: m.nodeId, x: m.x, y: m.y });

  const toggleExpand = (id: string) => {
    const isCurrentlyExpanded = expandedNodes.has(id);
    const next = new Set(expandedNodes);
    if (isCurrentlyExpanded) {
      next.delete(id);
      if (insertionTarget) {
        const escaped = escapeCollapsedInsertionTarget(insertionTarget, next, rootNodeIds, nodes);
        if (escaped && (escaped.parentId !== insertionTarget.parentId || escaped.index !== insertionTarget.index)) {
          setInsertionTarget(escaped);
        }
      }
    } else {
      next.add(id);
    }
    setExpandedNodes(next);
  };

  // ルート上の番号（抑制したウェイポイントは番号を持たない）
  const waypointIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    getActiveWaypointIds(rootNodeIds, nodes).forEach((id, idx) => map.set(id, idx));
    return map;
  }, [rootNodeIds, nodes]);
  const waypointFlags = useMemo(() => effectiveWaypointFlags(rootNodeIds, nodes), [rootNodeIds, nodes]);
  const totalWaypointsCount = useMemo(() => getFlattenedWaypointIds(rootNodeIds, nodes).length, [rootNodeIds, nodes]);

  // 画面上に展開されている全ノードを深さ優先順で取得
  const visibleNodes = useMemo(() => {
    return getVisibleTreeNodes(rootNodeIds, nodes, expandedNodes);
  }, [rootNodeIds, nodes, expandedNodes]);

  // insertionTarget より後方のノードIDを算出（グレーアウト判定用）
  const afterNodeIds = useMemo(() => {
    return getNodesAfterInsertionTarget(rootNodeIds, nodes, insertionTarget);
  }, [rootNodeIds, nodes, insertionTarget]);

  const parentIndex = useMemo(() => buildParentIndex(rootNodeIds, nodes), [rootNodeIds, nodes]);
  const getWaypointParentId = React.useCallback(
    (id: string) => findNodeParentId(id, rootNodeIds, nodes, parentIndex),
    [rootNodeIds, nodes, parentIndex],
  );

  const highlightedContainerIds = useMemo(
    () => getHighlightedContainerIds(selectedNodeIds, getWaypointParentId),
    [selectedNodeIds, getWaypointParentId],
  );
  const selectedIdSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const { flashingId } = useTreeReveal({
    treeType: 'node',
    getAncestorIds: React.useCallback((id: string) => getAncestorIds(id, getWaypointParentId), [getWaypointParentId]),
    expandItems: React.useCallback(
      (ids: string[]) =>
        setExpandedNodes((prev) => (ids.every((id) => prev.has(id)) ? prev : new Set([...prev, ...ids]))),
      [setExpandedNodes],
    ),
  });

  interface DisplayTreeItem {
    id: string;
    isInsertionBar?: boolean;
    depth: number;
    node?: WaypointNode;
    isAtEnd?: boolean;
  }

  // ドラッグ可能な挿入バーを含めた表示用リストを構築
  const displayItems = useMemo<DisplayTreeItem[]>(() => {
    if (rootNodeIds.length === 0) {
      return [{ id: INSERTION_BAR_ID, isInsertionBar: true, depth: 0, isAtEnd: true }];
    }

    // insertionTarget が null の場合: ツリーの末尾に挿入バーを配置
    if (!insertionTarget) {
      const result: DisplayTreeItem[] = visibleNodes.map((item) => ({
        id: item.id,
        depth: item.depth,
        node: nodes[item.id],
      }));
      result.push({ id: INSERTION_BAR_ID, isInsertionBar: true, depth: 0, isAtEnd: true });
      return result;
    }

    // insertionTarget が存在する場合の挿入バー配置位置を特定
    let insertBarAfterVisibleIndex: number | null = null; // -1 は先頭（第0要素の前）
    let insertBarDepth = 0;

    if (insertionTarget.parentId === null) {
      insertBarDepth = 0;
      if (insertionTarget.index === 0) {
        insertBarAfterVisibleIndex = -1;
      } else {
        const refIndex = Math.min(insertionTarget.index - 1, rootNodeIds.length - 1);
        const refChildId = rootNodeIds[refIndex];
        const visibleIdx = visibleNodes.findIndex((v) => v.id === refChildId);
        if (visibleIdx !== -1) {
          // refChildId の全可視子孫ノードを走査し、最後の子孫の直後を挿入位置とする
          const refDepth = visibleNodes[visibleIdx].depth;
          let lastDescendantIdx = visibleIdx;
          for (let j = visibleIdx + 1; j < visibleNodes.length; j++) {
            if (visibleNodes[j].depth > refDepth) {
              lastDescendantIdx = j;
            } else {
              break;
            }
          }
          insertBarAfterVisibleIndex = lastDescendantIdx;
        }
      }
    } else {
      // 親グループが存在する場合
      const parentNode = nodes[insertionTarget.parentId];
      const children = parentNode?.children_ids || [];
      const parentVisibleIdx = visibleNodes.findIndex((v) => v.id === insertionTarget.parentId);
      const parentDepth =
        parentVisibleIdx !== -1
          ? visibleNodes[parentVisibleIdx].depth
          : getNodeDepth(insertionTarget.parentId, rootNodeIds, nodes, parentIndex);
      insertBarDepth = parentDepth + 1;

      let found = false;

      if (insertionTarget.index > 0 && children.length > 0) {
        const refIndex = Math.min(insertionTarget.index - 1, children.length - 1);
        const refChildId = children[refIndex];
        const visibleIdx = visibleNodes.findIndex((v) => v.id === refChildId);
        if (visibleIdx !== -1) {
          const refDepth = visibleNodes[visibleIdx].depth;
          let lastDescendantIdx = visibleIdx;
          for (let j = visibleIdx + 1; j < visibleNodes.length; j++) {
            if (visibleNodes[j].depth > refDepth) {
              lastDescendantIdx = j;
            } else {
              break;
            }
          }
          insertBarAfterVisibleIndex = lastDescendantIdx;
          found = true;
        }
      }

      if (!found) {
        // index === 0 または 子ノードが非表示（親や先祖が折りたたまれている）場合
        // insertionTarget.parentId から遡って最も近い可視の先祖ノードを探索
        let ancestorId: string | null = insertionTarget.parentId;
        while (ancestorId) {
          const ancestorVisibleIdx = visibleNodes.findIndex((v) => v.id === ancestorId);
          if (ancestorVisibleIdx !== -1) {
            insertBarAfterVisibleIndex = ancestorVisibleIdx;
            insertBarDepth = visibleNodes[ancestorVisibleIdx].depth + 1;
            found = true;
            break;
          }
          ancestorId = findNodeParentId(ancestorId, rootNodeIds, nodes, parentIndex);
        }
      }
    }

    const result: DisplayTreeItem[] = [];

    if (insertBarAfterVisibleIndex === -1) {
      result.push({ id: INSERTION_BAR_ID, isInsertionBar: true, depth: insertBarDepth, isAtEnd: false });
    }

    for (let i = 0; i < visibleNodes.length; i++) {
      const item = visibleNodes[i];
      result.push({ id: item.id, depth: item.depth, node: nodes[item.id] });

      if (insertBarAfterVisibleIndex === i) {
        result.push({ id: INSERTION_BAR_ID, isInsertionBar: true, depth: insertBarDepth, isAtEnd: false });
      }
    }

    // もし親が非表示などで可視ツリー内に挿入バーが配置できなかった場合の安全なフォールバック
    const hasBar = result.some((item) => item.isInsertionBar);
    if (!hasBar) {
      result.push({ id: INSERTION_BAR_ID, isInsertionBar: true, depth: 0, isAtEnd: false });
    }

    return result;
  }, [visibleNodes, insertionTarget, rootNodeIds, nodes, parentIndex]);

  // The same array while the ids are the same: dnd-kit re-renders every sortable row when `items` changes,
  // and `displayItems` is rebuilt on each change of a waypoint (each pointer move of a drag on the canvas).
  const visibleIdsKey = displayItems.map((n) => n.id).join('\0');
  const visibleIds = useMemo(() => (visibleIdsKey ? visibleIdsKey.split('\0') : []), [visibleIdsKey]);
  const selectableIds = useMemo(() => displayItems.filter((n) => !n.isInsertionBar).map((n) => n.id), [displayItems]);

  const { handleItemClick, handleItemContextMenu } = useTreeItemSelection({
    selectedIds: selectedNodeIds,
    selectFn: selectNodes,
    visibleIds: selectableIds,
    onInspect: () => activateTab('inspector'),
    elementCopyState,
    onElementCopySelect: (id) => {
      selectNodes([id]);
      if (elementCopyState) {
        setElementCopyState({ ...elementCopyState, previewNodeId: id });
      }
    },
  });

  const handleContextMenu = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    handleItemContextMenu(e, nodeId);
    setContextMenu({ nodeId, x: e.clientX, y: e.clientY });
  };

  // One function per row action, shared by every row and never replaced, so that the memoized rows are
  // re-rendered only for changes of their own (docs/PERFORMANCE.md).
  const rowHandlers = {
    toggleSuppressed: useStableCallback((id: string) => setNodesSuppressed([id], nodes[id]?.suppressed !== true)),
    toggleHidden: useStableCallback((id: string) => setNodesHidden([id], nodes[id]?.hidden !== true)),
    toggleExpand: useStableCallback(toggleExpand),
    click: useStableCallback(handleItemClick),
    contextMenu: useStableCallback(handleContextMenu),
    rename: useStableCallback((id: string, newName: string) => {
      renameNode(id, newName);
      setEditingNodeId(null);
    }),
    cancelRename: useStableCallback(() => setEditingNodeId(null)),
  };

  const handleCreateGroup = () => {
    const targetIds = selectedNodeIds.length > 0 ? selectedNodeIds : contextMenu?.nodeId ? [contextMenu.nodeId] : [];
    if (targetIds.length === 0) return;

    const newGroupId = groupNodes(targetIds);
    if (newGroupId) {
      setExpandedNodes((prev) => new Set([...prev, newGroupId]));
      setEditingNodeId(newGroupId);
    }
    setContextMenu(null);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over || active.id === over.id || rootNodeIds.length === 0) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    // 挿入バーがドラッグされた場合
    if (activeId === INSERTION_BAR_ID) {
      let relativeX = 0;
      if (event.activatorEvent && 'clientX' in event.activatorEvent && over.rect) {
        const currentPointerX = (event.activatorEvent as MouseEvent).clientX + event.delta.x;
        relativeX = currentPointerX - over.rect.left;
      } else {
        relativeX = event.delta.x;
      }

      const position = computeDragDropPosition(activeId, overId, visibleIds);
      const target = determineMultiDepthDropTarget({
        activeId,
        overId,
        relativeX,
        position,
        rootNodeIds,
        nodes,
        expandedNodes,
      });

      setInsertionTarget(target);
      return;
    }

    // 通常のノードがドラッグされ、挿入バーの上にドロップされた場合
    if (overId === INSERTION_BAR_ID) {
      const movingIds = selectedNodeIds.includes(activeId) && selectedNodeIds.length > 1 ? selectedNodeIds : [activeId];
      if (insertionTarget) {
        const { parentId, index } = insertionTarget;
        const siblings = parentId ? nodes[parentId]?.children_ids || [] : rootNodeIds;
        if (siblings.length === 0 && parentId) {
          moveNodesInTree(movingIds, parentId, 'inside');
        } else {
          const targetNodeId = siblings[index] || siblings[siblings.length - 1];
          if (targetNodeId && !movingIds.includes(targetNodeId)) {
            moveNodesInTree(movingIds, targetNodeId, index < siblings.length ? 'before' : 'after');
          }
        }
      } else {
        // insertionTarget === null (ツリー末尾)
        const lastRootId = rootNodeIds[rootNodeIds.length - 1];
        if (lastRootId && !movingIds.includes(lastRootId)) {
          moveNodesInTree(movingIds, lastRootId, 'after');
        }
      }
      return;
    }

    // 通常のノード同士のドラッグ移動
    const movingIds = selectedNodeIds.includes(activeId) && selectedNodeIds.length > 1 ? selectedNodeIds : [activeId];

    if (movingIds.includes(overId)) return;

    const position = computeDragDropPosition(activeId, overId, visibleIds);
    moveNodesInTree(movingIds, overId, position);
  };

  const activeDragNode = activeDragId ? nodes[activeDragId] : null;

  return (
    <div
      className="w-full flex flex-col space-y-2 relative min-h-[120px]"
      onContextMenu={(e) => {
        e.preventDefault();
        setContextMenu({ nodeId: null, x: e.clientX, y: e.clientY });
      }}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="text-label font-bold text-text-base uppercase tracking-wider">{t('tree.wp.title')}</span>
          <span className="text-caption px-1.5 py-0.2 rounded-full bg-surface-hover text-text-muted font-bold">
            {totalWaypointsCount}
          </span>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="p-1">
          <SortableContext items={visibleIds} strategy={verticalListSortingStrategy}>
            <ul className="space-y-1">
              {displayItems.map((item) => {
                if (item.isInsertionBar) {
                  return (
                    <InsertionBarItem
                      key={INSERTION_BAR_ID}
                      depth={item.depth}
                      isAtEnd={item.isAtEnd}
                      onReset={() => setInsertionTarget(null)}
                    />
                  );
                }

                const node = item.node;
                if (!node) return null;

                const isSelected = selectedIdSet.has(item.id);
                const hasSelectedChild = !isSelected && highlightedContainerIds.has(item.id);
                const isFlashing = flashingId === item.id;
                const isAnchor = anchorNodeId === item.id;
                const isExpanded = expandedNodes.has(item.id);
                const isEditing = editingNodeId === item.id;
                const globalIdx = waypointIndexMap.get(item.id);
                const isAfter = afterNodeIds.has(item.id);

                return (
                  <SortableTreeNodeItem
                    key={item.id}
                    id={item.id}
                    node={node}
                    depth={item.depth}
                    isSelected={isSelected}
                    hasSelectedChild={hasSelectedChild}
                    isFlashing={isFlashing}
                    isAnchor={isAnchor}
                    isExpanded={isExpanded}
                    isEditing={isEditing}
                    isAfterInsertion={isAfter}
                    globalIndex={globalIdx}
                    indexStartIndex={indexStartIndex}
                    {...flagsOf(waypointFlags, item.id)}
                    highlightExcluded={highlightExcluded}
                    onToggleSuppressed={rowHandlers.toggleSuppressed}
                    onToggleHidden={rowHandlers.toggleHidden}
                    onToggleExpand={rowHandlers.toggleExpand}
                    onClick={rowHandlers.click}
                    onContextMenu={rowHandlers.contextMenu}
                    onRename={rowHandlers.rename}
                    onCancelRename={rowHandlers.cancelRename}
                  />
                );
              })}
            </ul>
          </SortableContext>
          {rootNodeIds.length === 0 && (
            <div className="text-title text-text-muted/60 italic p-4 text-center">{t('tree.wp.empty')}</div>
          )}
        </div>

        <DragOverlay>
          {activeDragId === INSERTION_BAR_ID ? (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-row bg-surface-raised border border-primary-base shadow-modal text-primary-text w-48">
              <GripVertical className="size-icon-sm" />
              <div className="h-1.5 w-full bg-primary-base rounded-full" />
            </div>
          ) : activeDragNode ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-row bg-surface-raised border border-primary-base shadow-modal text-label text-text-base">
              <GripVertical className="size-icon-sm text-primary-text" />
              <span className="font-semibold">{waypointDisplayName(activeDragNode)}</span>
              {selectedNodeIds.length > 1 && (
                <span className="px-1.5 py-0.2 rounded-full bg-primary-base text-text-inverse font-bold text-caption">
                  +{selectedNodeIds.length}
                </span>
              )}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)}>
          {contextMenu.nodeId === null ? (
            <PasteMenuItems onPaste={(asGroup) => pasteMapElements({ asGroup })} />
          ) : (
            (() => {
              const contextNodeId = contextMenu.nodeId;
              if (!contextNodeId) return null;

              const targetNode = nodes[contextNodeId];
              const isContainer =
                targetNode?.type === 'generator' || targetNode?.type === 'manual_group' || targetNode?.type === 'group';
              const isInsertable = isInsertableContainer(targetNode);
              const isMultiSelected = selectedNodeIds.length > 1 && selectedNodeIds.includes(contextNodeId);
              const targetIds = isMultiSelected ? selectedNodeIds : [contextNodeId];
              // 対象がすべて抑制済み（非表示）なら解除、そうでなければまとめて抑制（非表示に）する
              const allSuppressed = targetIds.every((id) => nodes[id]?.suppressed === true);
              const allHidden = targetIds.every((id) => nodes[id]?.hidden === true);
              const count = targetIds.length;

              return (
                <>
                  <ContextMenuItem
                    emphasis="strong"
                    icon={<FolderPlus className="size-icon-sm text-accent-anchor" />}
                    onSelect={handleCreateGroup}
                    shortcut={TREE_MENU_SHORTCUT.group}
                  >
                    {count > 1 ? t('tree.menu.groupN', { count }) : t('tree.menu.group')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    icon={<Edit2 className="size-icon-sm text-primary-text" />}
                    onSelect={() => setEditingNodeId(contextNodeId)}
                    shortcut={TREE_MENU_SHORTCUT.rename}
                  >
                    {t('tree.menu.rename')}
                  </ContextMenuItem>
                  {isContainer && (
                    <ContextMenuItem
                      icon={<Unlink className="size-icon-sm text-accent-anchor" />}
                      onSelect={() => ungroupNode(contextNodeId)}
                      shortcut={TREE_MENU_SHORTCUT.ungroup}
                    >
                      {t('tree.menu.ungroup')}
                    </ContextMenuItem>
                  )}
                  <ContextMenuItem
                    icon={<ArrowDownToLine className="size-icon-sm text-primary-text" />}
                    onSelect={() => {
                      let targetParentId = findNodeParentId(contextNodeId, rootNodeIds, nodes);
                      let refNodeId = contextNodeId;
                      while (targetParentId && !isInsertableContainer(nodes[targetParentId])) {
                        refNodeId = targetParentId;
                        targetParentId = findNodeParentId(targetParentId, rootNodeIds, nodes);
                      }
                      const siblings = targetParentId ? nodes[targetParentId]?.children_ids || [] : rootNodeIds;
                      const idx = siblings.indexOf(refNodeId);
                      setInsertionTarget({ parentId: targetParentId, index: idx + 1 });
                    }}
                  >
                    {t('tree.wp.menu.insertAfter')}
                  </ContextMenuItem>
                  {isInsertable && (
                    <ContextMenuItem
                      icon={<ArrowDownToLine className="size-icon-sm text-accent-anchor" />}
                      onSelect={() => {
                        setInsertionTarget({ parentId: contextNodeId, index: 0 });
                        setExpandedNodes((prev) => new Set([...prev, contextNodeId]));
                      }}
                    >
                      {t('tree.wp.menu.insertAtGroupStart')}
                    </ContextMenuItem>
                  )}

                  <ContextMenuSeparator />

                  <ContextMenuItem
                    icon={<Ban className="size-icon-sm text-exclusion-suppressed" />}
                    onSelect={() => setNodesSuppressed(targetIds, !allSuppressed)}
                  >
                    {count > 1
                      ? t(allSuppressed ? 'tree.wp.menu.unsuppressN' : 'tree.wp.menu.suppressN', { count })
                      : t(allSuppressed ? 'tree.wp.menu.unsuppress' : 'tree.wp.menu.suppress')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    icon={
                      allHidden ? (
                        <Eye className="size-icon-sm text-exclusion-hidden" />
                      ) : (
                        <EyeOff className="size-icon-sm text-exclusion-hidden" />
                      )
                    }
                    onSelect={() => setNodesHidden(targetIds, !allHidden)}
                  >
                    {count > 1
                      ? t(allHidden ? 'tree.menu.showN' : 'tree.menu.hideN', { count })
                      : t(allHidden ? 'tree.menu.show' : 'tree.menu.hide')}
                  </ContextMenuItem>

                  <ContextMenuSeparator />

                  <ContextMenuItem
                    icon={<Scissors className="size-icon-sm text-accent-automation" />}
                    onSelect={() => cutSelectedMapElements()}
                    shortcut={TREE_MENU_SHORTCUT.cut}
                  >
                    {isMultiSelected ? t('tree.menu.cutN', { count }) : t('tree.menu.cut')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    icon={<Copy className="size-icon-sm text-accent-automation" />}
                    onSelect={() => copySelectedMapElements()}
                    shortcut={TREE_MENU_SHORTCUT.copy}
                  >
                    {isMultiSelected ? t('tree.menu.copyN', { count }) : t('tree.menu.copy')}
                  </ContextMenuItem>
                  <PasteMenuItems onPaste={(asGroup) => pasteMapElements({ asGroup })} />
                  <ContextMenuItem
                    icon={<Copy className="size-icon-sm text-accent-automation" />}
                    onSelect={() => duplicateNodes(targetIds)}
                    shortcut={TREE_MENU_SHORTCUT.duplicate}
                  >
                    {isMultiSelected ? t('tree.menu.duplicateN', { count }) : t('tree.menu.duplicate')}
                  </ContextMenuItem>
                  <AttributeMenuItems elements={{ kind: 'nodes', ids: targetIds }} />
                  <ContextMenuItem
                    icon={<Code2 className="size-icon-sm text-accent-automation" />}
                    onSelect={() => {
                      const titleName =
                        targetNode?.type === 'generator'
                          ? targetNode.name || t('tree.defaultGenerator')
                          : waypointDisplayName(targetNode);
                      openPluginDataModal(
                        t('tree.internal.node', { name: titleName }),
                        targetNode?.plugin_data,
                        t('tree.internal.byNode', { id: targetNode?.id ?? '' }),
                      );
                    }}
                  >
                    {t('tree.menu.showInternal')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    icon={<Layers className="size-icon-sm text-text-muted" />}
                    onSelect={() => {
                      selectNodes([contextNodeId]);
                      activateTab('inspector');
                    }}
                  >
                    {t('tree.menu.openInspector')}
                  </ContextMenuItem>
                  {!isContainer && !isMultiSelected && (
                    <ContextMenuItem
                      icon={<Anchor className="size-icon-sm text-accent-anchor" />}
                      onSelect={() => setAnchorNode(anchorNodeId === contextNodeId ? null : contextNodeId)}
                    >
                      {anchorNodeId === contextNodeId ? t('tree.wp.menu.clearAnchor') : t('tree.wp.menu.setAnchor')}
                    </ContextMenuItem>
                  )}

                  <ContextMenuSeparator />

                  <ContextMenuItem
                    tone="danger"
                    icon={<Trash2 className="size-icon-sm" />}
                    onSelect={() => removeNodes(targetIds)}
                    shortcut={TREE_MENU_SHORTCUT.delete}
                  >
                    {isMultiSelected ? t('tree.menu.deleteN', { count }) : t('tree.menu.delete')}
                  </ContextMenuItem>
                </>
              );
            })()
          )}
        </ContextMenu>
      )}
    </div>
  );
}
