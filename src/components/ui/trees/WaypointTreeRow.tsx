import React, { memo } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { ChevronRight, Layers, GripVertical, Anchor, Folder, Target, Ban, Eye, EyeOff } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { WaypointNode } from '../../../types/store';
import { InlineNameInput } from '../common/InlineNameInput';
import { TREE_TOGGLE_MUTED, TreeToggleButton } from './core/TreeToggleButton';
import type { EffectiveWaypointFlags } from '../../../utils/waypointFlags';
import { useT } from '../../../hooks/useT';

interface TreeItemRowProps {
  id: string;
  node: WaypointNode;
  depth: number;
  isSelected: boolean;
  hasSelectedChild?: boolean;
  isFlashing?: boolean;
  isAnchor?: boolean;
  isExpanded?: boolean;
  isEditing?: boolean;
  isAfterInsertion?: boolean;
  /** Route number; none for a suppressed waypoint. */
  globalIndex?: number;
  indexStartIndex: number;
  /** View > Highlight Suppressed / Hidden Waypoints: mark excluded rows with a colour band. */
  highlightExcluded: boolean;
  // The handlers are shared by every row and take the row's id, so that they stay the same function.
  onToggleSuppressed: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleExpand?: (id: string) => void;
  onClick: (id: string, e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent, id: string) => void;
  onRename: (id: string, newName: string) => void;
  onCancelRename: () => void;
}

/**
 * Suppressed / hidden, including what the groups above pass down. Given as separate values rather than one
 * object, which is rebuilt whenever a waypoint changes, so that the other rows are not re-rendered.
 */
type TreeItemRowFlagProps = { [K in keyof EffectiveWaypointFlags]: boolean };

/**
 * One row of the waypoint tree. Memoized: a drag on the canvas changes a waypoint on each pointer move, and
 * only the row of that waypoint needs to be drawn again.
 */
export const SortableTreeNodeItem = memo(function SortableTreeNodeItem({
  id,
  node,
  depth,
  isSelected,
  hasSelectedChild,
  isFlashing,
  isAnchor,
  isExpanded,
  isEditing,
  isAfterInsertion,
  globalIndex,
  indexStartIndex,
  suppressed,
  hidden,
  suppressedByAncestor,
  hiddenByAncestor,
  highlightExcluded,
  onToggleSuppressed,
  onToggleHidden,
  onToggleExpand,
  onClick,
  onContextMenu,
  onRename,
  onCancelRename,
}: TreeItemRowProps & TreeItemRowFlagProps) {
  const flags = { suppressed, hidden, suppressedByAncestor, hiddenByAncestor };
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const plugins = useAppStore((state) => state.plugins);
  const t = useT();

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 50 : 'auto',
    position: 'relative' as const,
  };

  const isGenerator = node.type === 'generator';
  const isGroup = node.type === 'manual_group' || node.type === 'group';
  const isContainer = isGenerator || isGroup;

  const pluginName =
    isGenerator && node.plugin_id && plugins[node.plugin_id]
      ? plugins[node.plugin_id].manifest.name
      : t('tree.defaultGenerator');

  const defaultDisplayName = isGenerator
    ? pluginName
    : isGroup
      ? node.name || t('tree.defaultGroup')
      : node.name
        ? t('tree.defaultWaypointNamed', { name: node.name })
        : t('tree.defaultWaypoint');

  const childCount = node.children_ids?.length || 0;
  const rowName = isContainer ? node.name || defaultDisplayName : defaultDisplayName;
  const ownSuppressed = node.suppressed === true;
  const ownHidden = node.hidden === true;
  const excludedBand = !highlightExcluded
    ? null
    : flags.suppressed
      ? 'border-l-2 border-l-exclusion-suppressed'
      : flags.hidden
        ? 'border-l-2 border-l-exclusion-hidden'
        : null;

  return (
    <li ref={setNodeRef} style={style} data-tree-item-id={id} className="space-y-1 select-none">
      <div
        onClick={(e) => onClick(id, e)}
        onContextMenu={(e) => onContextMenu(e, id)}
        style={{ paddingLeft: `${Math.min(depth * 10 + 6, 32)}px` }}
        className={cn(
          'group relative flex items-center justify-between gap-1 py-1 pr-1.5 rounded-control text-label transition-colors cursor-pointer border overflow-hidden',
          isSelected
            ? isGenerator
              ? 'bg-accent-generator/15 border-accent-generator/50 text-text-base'
              : 'bg-primary-base/15 border-primary-base/50 text-text-base'
            : hasSelectedChild
              ? isGenerator
                ? 'bg-accent-generator/10 border-accent-generator/40 ring-1 ring-accent-generator/25 text-text-base'
                : 'bg-primary-base/10 border-primary-base/40 ring-1 ring-primary-base/25 text-text-base'
              : 'bg-surface-group hover:bg-surface-hover border-border-group text-text-muted hover:text-text-base',
          isFlashing && 'ring-2 ring-primary-base ring-offset-1 shadow-lg bg-primary-base/25 animate-pulse',
          isAnchor && 'border-accent-anchor/60 bg-accent-anchor/20',
          flags.hidden && 'opacity-70',
          flags.suppressed && 'opacity-50',
          isAfterInsertion && 'opacity-40 grayscale-[35%] hover:opacity-75',
          excludedBand,
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          {/* Grip Icon for DnD */}
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-text-muted/40 hover:text-text-muted shrink-0 touch-none"
          >
            <GripVertical className="size-icon-sm" />
          </div>

          {/* Expand/Collapse Chevron for Groups/Generators */}
          {isContainer ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand?.(id);
              }}
              aria-label={t(isExpanded ? 'tree.collapseItem' : 'tree.expandItem', { name: rowName })}
              aria-expanded={!!isExpanded}
              className="p-0.5 hover:bg-surface-hover rounded-row text-text-muted hover:text-text-base transition-transform shrink-0"
            >
              <ChevronRight
                className={cn('size-icon-sm', 'transition-transform duration-150', isExpanded ? 'rotate-90' : '')}
              />
            </button>
          ) : (
            <span className="w-3 shrink-0" />
          )}

          {/* Node Icon */}
          <div className="shrink-0 flex items-center">
            {isGenerator ? (
              <Layers className="size-icon-sm text-accent-generator" />
            ) : isGroup ? (
              <Folder className="size-icon-sm text-accent-anchor" />
            ) : (
              <Target className="size-icon-sm text-primary-text" />
            )}
          </div>

          {/* Node Name / Inline Editing */}
          {isEditing ? (
            <InlineNameInput
              name={node.name || ''}
              onRename={(newName) => onRename(id, newName)}
              onCancel={onCancelRename}
            />
          ) : (
            <div className="flex items-center gap-1 min-w-0 flex-1 truncate">
              {!isContainer && (
                <span
                  className="opacity-60 font-mono text-caption shrink-0"
                  title={globalIndex === undefined ? t('tree.wp.noIndex') : undefined}
                >
                  [{globalIndex === undefined ? '—' : globalIndex + indexStartIndex}]
                </span>
              )}
              <span
                className={cn('truncate font-medium text-text-base', flags.suppressed && 'line-through')}
                title={defaultDisplayName}
              >
                {rowName}
              </span>
              {isAnchor && (
                <span title={t('tree.wp.anchor')} className="shrink-0 flex items-center">
                  <Anchor className="size-icon-sm text-accent-anchor" />
                </span>
              )}
            </div>
          )}

          {/* Child Selection Dot Indicator for Collapsed Container */}
          {isContainer && !isExpanded && hasSelectedChild && (
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0 animate-pulse ring-2 ring-surface-panel shadow-xs',
                isGenerator ? 'bg-accent-generator' : 'bg-primary-base',
              )}
              title={t('tree.holdsSelection')}
            />
          )}

          {/* Item Count Badge for Groups/Generators */}
          {isContainer && (
            <span className="text-caption px-1.5 py-0.2 rounded-full bg-surface-hover text-text-muted border border-border-base shrink-0 font-mono font-bold">
              {childCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0 ml-1">
          <TreeToggleButton
            pressed={ownSuppressed}
            icon={<Ban className="size-icon-sm" />}
            label={t(ownSuppressed ? 'tree.wp.unsuppressItem' : 'tree.wp.suppressItem', { name: rowName })}
            title={
              flags.suppressedByAncestor
                ? t('tree.wp.suppressedByAncestor')
                : ownSuppressed
                  ? t('tree.wp.suppressed')
                  : t('tree.wp.suppress')
            }
            toneClassName={
              ownSuppressed && !flags.suppressedByAncestor ? 'text-exclusion-suppressed' : TREE_TOGGLE_MUTED
            }
            revealOnHover={!flags.suppressed}
            onToggle={() => onToggleSuppressed(id)}
          />
          <TreeToggleButton
            pressed={ownHidden}
            icon={flags.hidden ? <EyeOff className="size-icon-sm" /> : <Eye className="size-icon-sm" />}
            label={t(ownHidden ? 'tree.showItem' : 'tree.hideItem', { name: rowName })}
            title={
              flags.hiddenByAncestor
                ? t('tree.wp.hiddenByAncestor')
                : ownHidden
                  ? t('tree.wp.hidden')
                  : t('tree.wp.hide')
            }
            toneClassName={ownHidden && !flags.hiddenByAncestor ? 'text-exclusion-hidden' : TREE_TOGGLE_MUTED}
            revealOnHover={!flags.hidden}
            onToggle={() => onToggleHidden(id)}
          />
        </div>
      </div>
    </li>
  );
});
