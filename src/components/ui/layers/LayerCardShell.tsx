import { Eye, EyeOff, Trash2, ChevronUp, ChevronDown, SlidersHorizontal, Copy } from 'lucide-react';
import { Button } from '../common/Button';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';

export function CardFrame({
  visible = true,
  children,
  className,
  isActive = false,
  onClick,
  onContextMenu,
}: {
  visible?: boolean;
  children: React.ReactNode;
  className?: string;
  isActive?: boolean;
  onClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={cn(
        'bg-surface-group border border-border-group rounded-group p-3 shadow-group hover:border-border-strong transition-all group overflow-hidden relative cursor-pointer',
        isActive ? 'border-primary-base/80 bg-primary-base/5 ring-1 ring-primary-base/30' : 'border-border-group',
        className,
      )}
    >
      {!visible && (
        <div className="absolute inset-0 bg-surface-base/40 z-1 pointer-events-none backdrop-grayscale-[0.5]" />
      )}
      {children}
    </div>
  );
}

interface LayerCardShellProps {
  visible: boolean;
  isActive?: boolean;
  onClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
  icon?: React.ReactNode;
  title: React.ReactNode;
  subBadges?: React.ReactNode;
  headerActions?: React.ReactNode;
  showSettings: boolean;
  onToggleSettings: () => void;
  settingsTooltip?: string;
  onToggleVisible: () => void;
  onRemove: () => void;
  removeTooltip?: string;
  /** Shows a duplicate button when given. */
  onDuplicate?: () => void;
  duplicateTooltip?: string;
  children?: React.ReactNode;
}

export function LayerCardShell({
  visible,
  isActive = false,
  onClick,
  onContextMenu,
  onMoveUp,
  onMoveDown,
  isFirst = false,
  isLast = false,
  icon,
  title,
  subBadges,
  headerActions,
  showSettings,
  onToggleSettings,
  settingsTooltip = 'Settings',
  onToggleVisible,
  onRemove,
  removeTooltip = 'Remove',
  onDuplicate,
  duplicateTooltip = 'Duplicate',
  children,
}: LayerCardShellProps) {
  const t = useT();
  const hasReorder = !!onMoveUp && !!onMoveDown;

  return (
    <CardFrame visible={visible} isActive={isActive} onClick={onClick} onContextMenu={onContextMenu}>
      <div className={cn('flex items-center justify-between relative z-10', showSettings ? 'mb-2.5' : 'mb-0')}>
        <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-1.5">
          {hasReorder && (
            <div className="flex flex-col gap-0.5 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 text-text-muted hover:text-text-base hover:bg-surface-hover disabled:opacity-30 p-0"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveUp?.();
                }}
                disabled={isFirst}
                title={t('common.moveUp')}
              >
                <ChevronUp className="size-icon-sm" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 text-text-muted hover:text-text-base hover:bg-surface-hover disabled:opacity-30 p-0"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveDown?.();
                }}
                disabled={isLast}
                title={t('common.moveDown')}
              >
                <ChevronDown className="size-icon-sm" />
              </Button>
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {icon}
              {title}
            </div>
            {subBadges && <div className="flex items-center gap-1.5 mt-0.5">{subBadges}</div>}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {headerActions}

          {onDuplicate && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-text-muted hover:text-text-base"
              onClick={(e) => {
                e.stopPropagation();
                onDuplicate();
              }}
              title={duplicateTooltip}
            >
              <Copy className="size-icon-sm" />
            </Button>
          )}

          <Button
            variant={showSettings ? 'secondary' : 'ghost'}
            size="icon"
            className={cn(
              'h-7 w-7 text-text-muted hover:text-text-base transition-all',
              showSettings && 'text-accent-reference bg-accent-reference/10 border border-accent-reference/20',
            )}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSettings();
            }}
            title={settingsTooltip}
            aria-expanded={showSettings}
          >
            <SlidersHorizontal className="size-icon-sm" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-text-muted hover:text-primary-text hover:bg-primary-base/10"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisible();
            }}
            title={t('layers.card.toggleVisibility')}
          >
            {visible ? <Eye className="size-icon-md" /> : <EyeOff className="size-icon-md" />}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-text-muted hover:text-danger-base hover:bg-danger-base/10"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            title={removeTooltip}
          >
            <Trash2 className="size-icon-md" />
          </Button>
        </div>
      </div>

      {showSettings && children && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 mt-2.5 pt-2.5 border-t border-border-base space-y-3 bg-surface-group-head p-2.5 rounded-control animate-in fade-in slide-in-from-top-1 duration-150"
        >
          {children}
        </div>
      )}
    </CardFrame>
  );
}
