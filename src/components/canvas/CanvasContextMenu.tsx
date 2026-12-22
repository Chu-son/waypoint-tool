import { useEffect, useRef } from 'react';
import { useAppStore } from '../../stores/appStore';
import { ListTree, Folder, Layers, RotateCcw } from 'lucide-react';
import { cn } from '../../utils/cn';
import { useClampedMenuPosition } from '../../hooks/useClampedMenuPosition';
import { useT } from '../../hooks/useT';
import { waypointDisplayName } from '../../utils/waypointName';
import { useShallow } from 'zustand/react/shallow';
import { ContextMenuCloseProvider, ContextMenuSeparator } from '../ui/common/ContextMenu';
import { AttributeMenuItems } from '../ui/trees/core/AttributeMenuItems';

export interface CanvasContextMenuTarget {
  type: 'node' | 'annotation';
  id: string;
  name?: string;
  parentContainerId: string | null;
  parentContainerKind: 'generator' | 'group' | null;
  parentContainerName?: string | null;
}

export interface CanvasContextMenuProps {
  x: number;
  y: number;
  target: CanvasContextMenuTarget;
  onClose: () => void;
}

export function CanvasContextMenu({ x, y, target, onClose }: CanvasContextMenuProps) {
  const t = useT();
  const menuRef = useRef<HTMLDivElement>(null);
  const revealInTree = useAppStore((state) => state.revealInTree);
  const selectNodes = useAppStore((state) => state.selectNodes);
  const selectAnnotationObjects = useAppStore((state) => state.selectAnnotationObjects);
  const resetAttributeCards = useAppStore((state) => state.resetAttributeCards);
  // Pressed on one of several selected waypoints: the menu acts on the whole selection.
  const cardIds = useAppStore((state) => {
    if (target.type !== 'node') return null;
    const { selectedNodeIds } = state;
    return selectedNodeIds.length > 1 && selectedNodeIds.includes(target.id) ? selectedNodeIds : null;
  });
  // The elements "copy / paste attributes" act on: the selection when the menu was opened on part of it.
  const attributeIds = useAppStore(
    useShallow((state) => {
      const selected = target.type === 'node' ? state.selectedNodeIds : state.selectedAnnotationIds;
      return selected.length > 1 && selected.includes(target.id) ? selected : [target.id];
    }),
  );
  const movedCardCount = useAppStore((state) =>
    target.type === 'node' ? (cardIds ?? [target.id]).filter((id) => id in state.attributeCardOffsets).length : 0,
  );

  useEffect(() => {
    let isActive = false;
    const timer = setTimeout(() => {
      isActive = true;
    }, 50);

    const handleClickOutside = (e: MouseEvent | PointerEvent) => {
      if (!isActive) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('pointerdown', handleClickOutside);
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', handleClickOutside);
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  // ウィンドウ外へのはみ出し防止（実寸を測って補正する）
  const position = useClampedMenuPosition(menuRef, x, y);

  const handleReveal = () => {
    revealInTree(target.type, target.id);
    onClose();
  };

  const handleResetCard = () => {
    resetAttributeCards(cardIds ?? [target.id]);
    onClose();
  };

  const handleSelectParent = () => {
    if (!target.parentContainerId) return;
    if (target.type === 'node') {
      selectNodes([target.parentContainerId]);
    } else {
      selectAnnotationObjects([target.parentContainerId]);
    }
    onClose();
  };

  const isGenerator = target.parentContainerKind === 'generator';
  const hasParent = Boolean(target.parentContainerId);

  return (
    <div
      ref={menuRef}
      style={position}
      className="fixed z-[9999] bg-surface-raised border border-border-strong rounded-group shadow-modal py-1 min-w-[210px] text-label text-text-base select-none flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100"
    >
      {/* Header Info */}
      <div className="px-3 py-1 text-caption font-semibold text-text-muted border-b border-border-base flex items-center justify-between">
        <span className="truncate max-w-[170px]">
          {target.type === 'node' ? waypointDisplayName(target) : target.name || t('canvas.menu.annotation')}
        </span>
        <span className="text-caption uppercase tracking-wider px-1 py-0.2 bg-surface-hover rounded-control text-text-muted">
          {/* Type badges: codes, the same in both languages. */}
          {target.type === 'node' ? 'WP' : 'ROI'}
        </span>
      </div>

      {/* 一覧リストで表示 */}
      <button
        type="button"
        onClick={handleReveal}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-group hover:bg-surface-hover text-left w-full transition-colors text-text-base font-medium"
      >
        <ListTree className="size-icon-sm text-primary-text" />
        <span>{t('canvas.menu.revealInTree')}</span>
      </button>

      {movedCardCount > 0 && (
        <button
          type="button"
          onClick={handleResetCard}
          className="flex items-center gap-2.5 px-3 py-1.5 rounded-group hover:bg-surface-hover text-left w-full transition-colors text-text-base font-medium"
        >
          <RotateCcw className="size-icon-sm text-primary-text" />
          <span>
            {cardIds ? t('canvas.menu.resetSelectedCards', { count: movedCardCount }) : t('canvas.menu.resetCard')}
          </span>
        </button>
      )}

      {/* 所属グループ / ジェネレータ全体を選択 */}
      <button
        type="button"
        disabled={!hasParent}
        onClick={handleSelectParent}
        className={cn(
          'flex items-center gap-2.5 px-3 py-1.5 rounded-group text-left w-full transition-colors font-medium',
          hasParent ? 'hover:bg-surface-hover text-text-base cursor-pointer' : 'text-text-muted/40 cursor-not-allowed',
        )}
      >
        {isGenerator ? (
          <Layers className={`size-icon-sm ${hasParent ? 'text-accent-generator' : 'text-text-muted/40'}`} />
        ) : (
          <Folder className={`size-icon-sm ${hasParent ? 'text-accent-anchor' : 'text-text-muted/40'}`} />
        )}
        <div className="flex flex-col min-w-0">
          <span>{t(isGenerator ? 'canvas.menu.selectGenerator' : 'canvas.menu.selectGroup')}</span>
          {hasParent && target.parentContainerName && (
            <span className="text-caption text-text-muted truncate max-w-[150px]">({target.parentContainerName})</span>
          )}
          {!hasParent && <span className="text-caption text-text-muted/50">{t('canvas.menu.noGroup')}</span>}
        </div>
      </button>

      <ContextMenuSeparator />
      <ContextMenuCloseProvider value={onClose}>
        <AttributeMenuItems elements={{ kind: target.type === 'node' ? 'nodes' : 'annotations', ids: attributeIds }} />
      </ContextMenuCloseProvider>
    </div>
  );
}
