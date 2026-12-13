import { ClipboardPaste, FolderPlus } from 'lucide-react';
import { ContextMenuItem } from '../../common/ContextMenu';
import { useT } from '../../../../hooks/useT';
import { TREE_MENU_SHORTCUT } from './treeMenuShortcuts';

/** "Paste" and "Paste as Group" of the waypoint and annotation tree menus. */
export function PasteMenuItems({ onPaste }: { onPaste: (asGroup: boolean) => void }) {
  const t = useT();
  return (
    <>
      <ContextMenuItem
        icon={<ClipboardPaste className="size-icon-sm text-primary-text" />}
        onSelect={() => onPaste(false)}
        shortcut={TREE_MENU_SHORTCUT.paste}
      >
        {t('tree.menu.paste')}
      </ContextMenuItem>
      <ContextMenuItem
        icon={<FolderPlus className="size-icon-sm text-primary-text" />}
        onSelect={() => onPaste(true)}
        shortcut={TREE_MENU_SHORTCUT.pasteAsGroup}
      >
        {t('tree.menu.pasteAsGroup')}
      </ContextMenuItem>
    </>
  );
}
