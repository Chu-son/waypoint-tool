import { useCallback, useMemo, useState } from 'react';
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from '../common/ContextMenu';
import { useAppStore } from '../../../stores/appStore';
import {
  Eye,
  EyeOff,
  Trash2,
  Plus,
  Tag,
  Copy,
  Folder,
  FolderOpen,
  FolderPlus,
  Unlink,
  Code2,
  Edit2,
  Scissors,
  CircleDot,
  Navigation,
  Minus,
  Square,
  Circle,
  Wand2,
} from 'lucide-react';
import { Button } from '../common/Button';
import { cn } from '../../../utils/cn';
import { DEFAULT_ANNOTATION_COLOR } from '../../../utils/colorPresets';
import { collectDescendantIds, getAncestorIds, getAnnotationParentId } from '../../../utils/treeUtils';
import { idsHiddenByAnnotationGroups } from '../../../utils/annotationVisibility';
import type { DropTarget, TreeModel, TreeRowInfo } from '../../../utils/treeCore';
import { useTreeReveal } from '../../../hooks/useTreeReveal';
import { ANNOTATION_TREE_ID, groupAnnotationItems, ungroupAnnotationItems } from '../../../services/annotationCommands';
import type { AnnotationType } from '../../../types/store';
import type { SelectOptions } from '../../../types/selection';
import { TreeView } from './core/TreeView';
import type { TreeRowContent } from './core/TreeRow';
import { TREE_MENU_SHORTCUT } from './core/treeMenuShortcuts';
import { PasteMenuItems } from './core/PasteMenuItems';
import { AttributeMenuItems } from './core/AttributeMenuItems';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/translate';

function annotationIcon(type: AnnotationType) {
  switch (type) {
    case 'point':
      return <CircleDot className="size-icon-sm text-primary-text" />;
    case 'oriented_point':
      return <Navigation className="size-icon-sm text-accent-generator" />;
    case 'line':
      return <Minus className="size-icon-sm text-accent-anchor" />;
    case 'rect':
      return <Square className="size-icon-sm text-accent-reference" />;
    case 'circle':
      return <Circle className="size-icon-sm text-accent-reference" />;
    default:
      return <CircleDot className="size-icon-sm" />;
  }
}

const TYPE_LABELS = {
  point: 'tree.ann.type.point',
  oriented_point: 'tree.ann.type.oriented_point',
  line: 'tree.ann.type.line',
  rect: 'tree.ann.type.rect',
  circle: 'tree.ann.type.circle',
} as const satisfies Record<AnnotationType, MessageKey>;

interface MenuState {
  /** The item the menu was opened on, or null for the empty area. */
  id: string | null;
  x: number;
  y: number;
}

export function AnnotationTree() {
  const t = useT();
  const annotationObjects = useAppStore((state) => state.annotationObjects) || {};
  const annotationGroups = useAppStore((state) => state.annotationGroups) || {};
  const rootAnnotationIds = useAppStore((state) => state.rootAnnotationIds) || [];
  const selectedAnnotationIds = useAppStore((state) => state.selectedAnnotationIds) || [];
  const selectAnnotationObjects = useAppStore((state) => state.selectAnnotationObjects);
  const duplicateAnnotations = useAppStore((state) => state.duplicateAnnotations);
  const renameAnnotation = useAppStore((state) => state.renameAnnotation);
  const moveAnnotationsInTree = useAppStore((state) => state.moveAnnotationsInTree);
  const removeAnnotationObjects = useAppStore((state) => state.removeAnnotationObjects);
  const toggleAnnotationVisibility = useAppStore((state) => state.toggleAnnotationVisibility);
  const toggleAnnotationGroupVisibility = useAppStore((state) => state.toggleAnnotationGroupVisibility);
  const toggleAnnotationLabelVisibility = useAppStore((state) => state.toggleAnnotationLabelVisibility);
  const setAnnotationEditMode = useAppStore((state) => state.setAnnotationEditMode);
  const isAnnotationEditMode = useAppStore((state) => state.isAnnotationEditMode);
  const showAnnotations = useAppStore((state) => state.showAnnotations);
  const setShowAnnotations = useAppStore((state) => state.setShowAnnotations);
  const showAnnotationLabels = useAppStore((state) => state.showAnnotationLabels);
  const setShowAnnotationLabels = useAppStore((state) => state.setShowAnnotationLabels);
  const activateTab = useAppStore((state) => state.activateTab);
  const openPluginDataModal = useAppStore((state) => state.openPluginDataModal);
  const copySelectedMapElements = useAppStore((state) => state.copySelectedMapElements);
  const cutSelectedMapElements = useAppStore((state) => state.cutSelectedMapElements);
  const pasteMapElements = useAppStore((state) => state.pasteMapElements);
  const expandTreeItems = useAppStore((state) => state.expandTreeItems);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<MenuState | null>(null);

  const model: TreeModel = useMemo(
    () => ({ rootIds: rootAnnotationIds, childrenOf: (id) => annotationGroups[id]?.children_ids ?? undefined }),
    [rootAnnotationIds, annotationGroups],
  );
  const hiddenByGroups = useMemo(() => idsHiddenByAnnotationGroups(annotationGroups), [annotationGroups]);

  const getParentId = useCallback(
    (id: string) => getAnnotationParentId(id, rootAnnotationIds, annotationGroups, annotationObjects),
    [rootAnnotationIds, annotationGroups, annotationObjects],
  );
  const { flashingId } = useTreeReveal({
    treeType: 'annotation',
    getAncestorIds: useCallback((id: string) => getAncestorIds(id, getParentId), [getParentId]),
    expandItems: useCallback((ids: string[]) => expandTreeItems(ANNOTATION_TREE_ID, ids), [expandTreeItems]),
  });

  const select = (ids: string[], options?: SelectOptions) => {
    selectAnnotationObjects(ids, false, options);
    if (ids.length > 0 && options?.focusInspector !== false && useAppStore.getState().autoFocusInspector) {
      activateTab('inspector');
    }
  };

  const renderRow = (row: TreeRowInfo): TreeRowContent | null => {
    const hiddenByAncestor = hiddenByGroups.has(row.id);
    const group = annotationGroups[row.id];
    if (group) {
      const isGenerator = group.type === 'generator';
      return {
        name: group.name,
        icon: isGenerator ? (
          <Wand2 className="size-icon-sm text-primary-text" />
        ) : row.isExpanded ? (
          <FolderOpen className="size-icon-sm text-accent-anchor" />
        ) : (
          <Folder className="size-icon-sm text-accent-anchor" />
        ),
        badges: (
          <span className="text-caption px-1.5 rounded-full bg-surface-hover text-text-muted border border-border-base shrink-0 font-mono font-bold">
            {group.children_ids?.length ?? 0}
          </span>
        ),
        actions: <DeleteButton name={group.name} onDelete={() => removeAnnotationObjects([row.id])} />,
        visible: group.visible ?? true,
        hiddenByAncestor,
      };
    }

    const obj = annotationObjects[row.id];
    if (!obj) return null;
    return {
      name: obj.name,
      icon: (
        <span className="flex items-center gap-1">
          <span
            className="w-2 h-2 rounded-full border border-border-base shadow-xs shrink-0"
            style={{ backgroundColor: obj.color || DEFAULT_ANNOTATION_COLOR }}
            title={t('tree.ann.color', { color: obj.color || DEFAULT_ANNOTATION_COLOR })}
          />
          {annotationIcon(obj.type)}
        </span>
      ),
      badges: (
        <span className="text-caption px-1 rounded-control bg-surface-hover text-text-muted border border-border-base shrink-0 font-mono hidden xs:inline-block sm:inline-block">
          {obj.type in TYPE_LABELS ? t(TYPE_LABELS[obj.type]) : obj.type}
        </span>
      ),
      actions: (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              toggleAnnotationLabelVisibility(obj.id);
            }}
            className={cn(
              'w-5 h-5 p-0 hover:bg-surface-hover',
              obj.labelVisible ? 'text-primary-text' : 'text-text-muted/40 hover:text-text-muted',
            )}
            title={obj.labelVisible ? t('tree.ann.labelShown') : t('tree.ann.labelHidden')}
            aria-label={t(obj.labelVisible ? 'tree.ann.hideLabel' : 'tree.ann.showLabel', { name: obj.name })}
          >
            <Tag className="size-icon-sm" />
          </Button>
          <DeleteButton name={obj.name} onDelete={() => removeAnnotationObjects([row.id])} />
        </>
      ),
      visible: obj.visible ?? true,
      hiddenByAncestor,
    };
  };

  const toggleVisible = (id: string) => {
    if (annotationGroups[id]) toggleAnnotationGroupVisibility(id);
    else toggleAnnotationVisibility(id);
  };

  const canDrop = (movingIds: string[], target: DropTarget) => {
    if (movingIds.includes(target.targetId)) return false;
    if (target.position === 'inside' && !annotationGroups[target.targetId]) return false;
    // Not into itself: a group cannot go next to or inside what it holds.
    return !movingIds.some(
      (id) => annotationGroups[id] && collectDescendantIds(id, annotationGroups).includes(target.targetId),
    );
  };

  const handleCreateGroup = () => {
    const targetIds =
      selectedAnnotationIds.length > 0 ? selectedAnnotationIds : contextMenu?.id ? [contextMenu.id] : [];
    setContextMenu(null);
    if (targetIds.length === 0) return;
    const newGroupId = groupAnnotationItems(targetIds);
    if (newGroupId) setEditingId(newGroupId);
  };

  return (
    <div
      className="w-full flex flex-col space-y-2 relative min-h-[120px]"
      onContextMenu={(e) => {
        e.preventDefault();
        setContextMenu({ id: null, x: e.clientX, y: e.clientY });
      }}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="text-label font-bold text-text-base uppercase tracking-wider">{t('tree.ann.title')}</span>
          <span className="text-caption px-1.5 py-0.2 rounded-full bg-surface-hover text-text-muted font-bold">
            {Object.keys(annotationObjects).length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {/* Toggle All Labels */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAnnotationLabels(!showAnnotationLabels)}
            className={cn(
              'h-6 px-1.5 text-caption gap-1',
              showAnnotationLabels ? 'text-primary-text' : 'text-text-muted',
            )}
            title={showAnnotationLabels ? t('tree.ann.hideAllLabels') : t('tree.ann.showAllLabels')}
          >
            <Tag className="size-icon-sm" />
          </Button>

          {/* Toggle All Annotations */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAnnotations(!showAnnotations)}
            className={cn('h-6 px-1.5 text-caption gap-1', showAnnotations ? 'text-text-base' : 'text-text-muted')}
            title={showAnnotations ? t('tree.ann.hideAll') : t('tree.ann.showAll')}
          >
            {showAnnotations ? <Eye className="size-icon-sm" /> : <EyeOff className="size-icon-sm" />}
          </Button>

          {/* Add Annotation Button */}
          <Button
            variant={isAnnotationEditMode ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setAnnotationEditMode(true)}
            className="h-6 px-2 text-caption font-bold gap-1 shadow-xs"
            title={t('tree.ann.addTitle')}
          >
            <Plus className="size-icon-sm" />
            <span>{t('tree.ann.add')}</span>
          </Button>
        </div>
      </div>

      <TreeView
        treeId={ANNOTATION_TREE_ID}
        ariaLabel={t('tree.ann.title')}
        model={model}
        selectedIds={selectedAnnotationIds}
        onSelectionChange={select}
        renderRow={renderRow}
        onToggleVisible={toggleVisible}
        onRename={renameAnnotation}
        editingId={editingId}
        onEditingChange={setEditingId}
        canDrop={canDrop}
        onDrop={(ids, target) => moveAnnotationsInTree(ids, target.targetId, target.position)}
        onItemContextMenu={(e, id) => {
          e.stopPropagation();
          setContextMenu({ id, x: e.clientX, y: e.clientY });
        }}
        flashingId={flashingId}
        emptyState={
          <div className="text-center py-4 text-label text-text-muted/60 italic bg-surface-group rounded-group border border-border-group">
            {t('tree.ann.empty')}
          </div>
        }
      />

      {contextMenu && (
        <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)}>
          {contextMenu.id === null ? (
            <PasteMenuItems onPaste={(asGroup) => pasteMapElements({ asGroup })} />
          ) : (
            (() => {
              const contextId = contextMenu.id;
              const isGroup = !!annotationGroups[contextId];
              const groupObj = isGroup ? annotationGroups[contextId] : undefined;
              const itemObj = !isGroup ? annotationObjects[contextId] : undefined;
              const isMultiSelected = selectedAnnotationIds.length > 1 && selectedAnnotationIds.includes(contextId);
              const targetIds = isMultiSelected ? selectedAnnotationIds : [contextId];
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
                    onSelect={() => setEditingId(contextId)}
                    shortcut={TREE_MENU_SHORTCUT.rename}
                  >
                    {t('tree.menu.rename')}
                  </ContextMenuItem>
                  {isGroup && (
                    <ContextMenuItem
                      icon={<Unlink className="size-icon-sm text-accent-anchor" />}
                      onSelect={() => ungroupAnnotationItems([contextId])}
                      shortcut={TREE_MENU_SHORTCUT.ungroup}
                    >
                      {t('tree.menu.ungroup')}
                    </ContextMenuItem>
                  )}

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
                    onSelect={() => duplicateAnnotations(targetIds)}
                    shortcut={TREE_MENU_SHORTCUT.duplicate}
                  >
                    {isMultiSelected ? t('tree.menu.duplicateN', { count }) : t('tree.menu.duplicate')}
                  </ContextMenuItem>
                  <AttributeMenuItems elements={{ kind: 'annotations', ids: targetIds }} />
                  <ContextMenuItem
                    icon={<Code2 className="size-icon-sm text-accent-automation" />}
                    onSelect={() => {
                      if (isGroup) {
                        openPluginDataModal(
                          t('tree.internal.group', { name: groupObj?.name || t('tree.defaultGroup') }),
                          groupObj?.plugin_data,
                          t('tree.internal.byPlugin', { plugin: groupObj?.plugin_id || t('tree.internal.manual') }),
                        );
                      } else {
                        openPluginDataModal(
                          t('tree.internal.annotation', { name: itemObj?.name || t('tree.defaultAnnotation') }),
                          itemObj?.plugin_data,
                          t('tree.internal.byType', { type: itemObj?.type ?? '' }),
                        );
                      }
                    }}
                  >
                    {t('tree.menu.showInternal')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    icon={<Folder className="size-icon-sm text-text-muted" />}
                    onSelect={() => select([contextId])}
                  >
                    {t('tree.menu.openInspector')}
                  </ContextMenuItem>

                  <ContextMenuSeparator />

                  <ContextMenuItem
                    tone="danger"
                    icon={<Trash2 className="size-icon-sm" />}
                    onSelect={() => removeAnnotationObjects(targetIds)}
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

function DeleteButton({ name, onDelete }: { name: string; onDelete: () => void }) {
  const t = useT();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={(e) => {
        e.stopPropagation();
        onDelete();
      }}
      className="w-5 h-5 p-0 hover:bg-danger-base/10 hover:text-danger-base text-text-muted/40 transition-colors"
      title={t('tree.menu.delete')}
      aria-label={t('tree.deleteItem', { name })}
    >
      <Trash2 className="size-icon-sm" />
    </Button>
  );
}
