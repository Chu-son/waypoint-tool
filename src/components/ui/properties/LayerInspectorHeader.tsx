import { useEffect, useState, type ReactNode } from 'react';
import { Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { FieldLabel } from '../common/FieldLabel';
import { useT } from '../../../hooks/useT';

interface LayerInspectorHeaderProps {
  icon: ReactNode;
  kind: string;
  name: string;
  onRename: (name: string) => void;
  visible: boolean;
  /** Hidden by a group above it although its own flag is on. */
  hiddenByAncestor?: boolean;
  onToggleVisible: () => void;
  onDuplicate?: () => void;
  onRemove: () => void;
}

/** Top of the inspector for an item of the layer tree: kind, name, visibility, duplicate and delete. */
export function LayerInspectorHeader({
  icon,
  kind,
  name,
  onRename,
  visible,
  hiddenByAncestor,
  onToggleVisible,
  onDuplicate,
  onRemove,
}: LayerInspectorHeaderProps) {
  const t = useT();
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== name) onRename(trimmed);
    else setDraft(name);
  };

  return (
    <div className="space-y-2 pb-3 border-b border-border-base">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-title font-bold text-text-base flex items-center gap-2 min-w-0">
          {icon}
          <span className="truncate">{kind}</span>
        </h2>
        <div className="flex items-center gap-1 shrink-0">
          {onDuplicate && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDuplicate}
              aria-label={t('common.duplicate')}
              title={t('inspector.layer.duplicate')}
            >
              <Copy className="size-icon-sm" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleVisible}
            aria-label={visible ? t('tree.menu.hide') : t('tree.menu.show')}
            aria-pressed={visible}
            title={hiddenByAncestor ? t('tree.hiddenByAncestor') : undefined}
            className={hiddenByAncestor ? 'text-text-muted/50' : undefined}
          >
            {visible ? <Eye className="size-icon-sm" /> : <EyeOff className="size-icon-sm" />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onRemove}
            aria-label={t('common.delete')}
            title={t('inspector.layer.delete')}
            className="hover:text-danger-base hover:bg-danger-base/10"
          >
            <Trash2 className="size-icon-sm" />
          </Button>
        </div>
      </div>
      <div className="space-y-1">
        <FieldLabel>{t('inspector.name')}</FieldLabel>
        <Input
          aria-label={t('inspector.name')}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
          className="h-7 text-label"
        />
      </div>
    </div>
  );
}
