import { useEffect, useRef } from 'react';
import { useAppStore } from '../../../stores/appStore';
import type { ElementCopyField } from '../../../types/ui';
import { Button } from '../common/Button';
import { FieldLabel } from '../common/FieldLabel';
import { cn } from '../../../utils/cn';
import { useClampedMenuPosition } from '../../../hooks/useClampedMenuPosition';
import { Anchor } from 'lucide-react';
import { useT } from '../../../hooks/useT';

interface ElementCopyContextMenuProps {
  field: ElementCopyField;
  worldValue: number;
  anchorRelValue?: number;
  anchorAvailable: boolean;
  position: { x: number; y: number };
  onClose: () => void;
}

function CopyMenuItem({
  icon,
  label,
  value,
  isAnchor,
  onClick,
}: {
  icon?: React.ReactNode;
  label: string;
  value: number;
  isAnchor?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className={cn(
        'w-full text-left justify-between px-2.5 py-1.5 h-8 text-body hover:bg-surface-hover transition-colors rounded-row',
        isAnchor ? 'text-accent-anchor' : 'text-text-base',
      )}
    >
      <span className="flex items-center gap-1.5">
        {icon}
        {label}
      </span>
      <span className={cn('font-mono ml-2', isAnchor ? 'text-accent-anchor/80' : 'text-text-muted')}>
        {value.toFixed(4)}
      </span>
    </Button>
  );
}

export function ElementCopyContextMenu({
  field,
  worldValue,
  anchorRelValue,
  anchorAvailable,
  position,
  onClose,
}: ElementCopyContextMenuProps) {
  const t = useT();
  const setElementCopyState = useAppStore((state) => state.setElementCopyState);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleScroll = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const fieldUpper = field.toUpperCase();
  const clamped = useClampedMenuPosition(menuRef, position.x, position.y);

  return (
    <div
      ref={menuRef}
      style={clamped}
      className="fixed z-[9999] bg-surface-panel border border-border-base rounded-group shadow-xl py-1 min-w-[220px] text-label text-text-base select-none"
    >
      <div className="px-3 py-1.5 border-b border-border-base mb-1">
        <FieldLabel>{t('inspector.copy.title', { field: fieldUpper })}</FieldLabel>
      </div>
      <CopyMenuItem
        label={t('inspector.copy.world')}
        value={worldValue}
        onClick={() => {
          setElementCopyState({
            field,
            value: worldValue,
            coordSystem: 'world',
            previewNodeId: null,
          });
          onClose();
        }}
      />
      {anchorAvailable && anchorRelValue !== undefined && (
        <CopyMenuItem
          icon={<Anchor className="size-icon-sm shrink-0" />}
          label={t('inspector.copy.anchor')}
          value={anchorRelValue}
          isAnchor
          onClick={() => {
            setElementCopyState({
              field,
              value: anchorRelValue,
              coordSystem: 'anchor',
              previewNodeId: null,
            });
            onClose();
          }}
        />
      )}
    </div>
  );
}
