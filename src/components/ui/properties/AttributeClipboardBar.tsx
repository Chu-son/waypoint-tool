import { ClipboardCopy, ClipboardList, ClipboardPaste } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import {
  canCopyAttributes,
  copyAttributes,
  openAttributePasteDialog,
  pasteAttributes,
} from '../../../services/attributeCommands';
import { Button } from '../common/Button';
import { useT } from '../../../hooks/useT';

/**
 * The Inspector's "copy attributes / paste attributes" for the selected waypoints or annotations, with the name of
 * what was copied. Paste merges the copy into all of them (the same as Ctrl+Alt+V).
 */
export function AttributeClipboardBar() {
  const t = useT();
  const source = useAppStore((state) => state.attributeClipboard?.source ?? null);
  const canCopy = useAppStore((state) => canCopyAttributes(undefined, state));
  const selectedCount = useAppStore((state) =>
    state.selection.type === 'nodes' || state.selection.type === 'annotations' ? state.selection.ids.length : 0,
  );

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        variant="secondary"
        size="sm"
        className="gap-1"
        disabled={!canCopy}
        title={`${t('attributes.copy')} (Ctrl+Alt+C)`}
        onClick={() => copyAttributes()}
      >
        <ClipboardCopy className="size-icon-sm" />
        <span>{t('attributes.copy')}</span>
      </Button>
      <Button
        variant="secondary"
        size="sm"
        className="gap-1"
        disabled={!source || selectedCount === 0}
        title={`${t('attributes.paste')} (Ctrl+Alt+V)`}
        onClick={() => void pasteAttributes()}
      >
        <ClipboardPaste className="size-icon-sm" />
        <span>{selectedCount > 1 ? t('attributes.pasteN', { count: selectedCount }) : t('attributes.paste')}</span>
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        disabled={!source || selectedCount === 0}
        title={t('attributes.pasteSelected')}
        aria-label={t('attributes.pasteSelected')}
        onClick={() => openAttributePasteDialog()}
      >
        <ClipboardList className="size-icon-sm" />
      </Button>
      {source && (
        <span className="basis-full text-caption text-text-muted truncate">
          {source.name ? t('attributes.clipboard', { name: source.name }) : t('attributes.clipboardUnnamed')}
        </span>
      )}
    </div>
  );
}
