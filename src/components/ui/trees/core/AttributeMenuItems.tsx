import { ClipboardCopy, ClipboardList, ClipboardPaste } from 'lucide-react';
import { ContextMenuItem } from '../../common/ContextMenu';
import { useAppStore } from '../../../../stores/appStore';
import type { AttributeElements } from '../../../../stores/slices/bulkAttributeSlice';
import {
  canCopyAttributes,
  canPasteAttributes,
  copyAttributes,
  openAttributePasteDialog,
  pasteAttributes,
} from '../../../../services/attributeCommands';
import { useT } from '../../../../hooks/useT';
import { TREE_MENU_SHORTCUT } from './treeMenuShortcuts';

/**
 * "Copy attributes", "Paste attributes" and "Paste selected attributes…" for the elements a menu acts on (the
 * waypoint and annotation tree menus and the canvas menu). Copy needs one element; paste needs a copy.
 */
export function AttributeMenuItems({ elements }: { elements: AttributeElements }) {
  const t = useT();
  // Subscribed so that the paste items show once something is copied.
  const hasCopy = useAppStore((state) => state.attributeClipboard !== null);
  const count = elements.ids.length;
  return (
    <>
      <ContextMenuItem
        icon={<ClipboardCopy className="size-icon-sm text-accent-automation" />}
        disabled={!canCopyAttributes(elements)}
        onSelect={() => copyAttributes(elements)}
        shortcut={TREE_MENU_SHORTCUT.copyAttributes}
      >
        {t('attributes.copy')}
      </ContextMenuItem>
      <ContextMenuItem
        icon={<ClipboardPaste className="size-icon-sm text-accent-automation" />}
        disabled={!hasCopy || !canPasteAttributes(elements)}
        onSelect={() => void pasteAttributes({ onto: elements })}
        shortcut={TREE_MENU_SHORTCUT.pasteAttributes}
      >
        {count > 1 ? t('attributes.pasteN', { count }) : t('attributes.paste')}
      </ContextMenuItem>
      <ContextMenuItem
        icon={<ClipboardList className="size-icon-sm text-accent-automation" />}
        disabled={!hasCopy || !canPasteAttributes(elements)}
        onSelect={() => openAttributePasteDialog(elements)}
      >
        {t('attributes.pasteSelected')}
      </ContextMenuItem>
    </>
  );
}
