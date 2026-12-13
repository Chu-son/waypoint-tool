import { ArrowDown, ArrowUp, PanelBottom, PanelTop, RotateCcw } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { findTab } from '../../../utils/dockLayout';
import type { DockGroupIndex, DockSide } from '../../../types/ui';
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from '../common/ContextMenu';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/translate';

interface DockTabMenuProps {
  tabId: string;
  title: string;
  x: number;
  y: number;
  onClose: () => void;
}

const SIDE_NAME: Record<DockSide, MessageKey> = { left: 'dock.leftPanel', right: 'dock.rightPanel' };
const GROUP_NAME: Record<DockGroupIndex, MessageKey> = { 0: 'dock.topGroup', 1: 'dock.bottomGroup' };
const groupIcon = (group: DockGroupIndex) =>
  group === 0 ? <PanelTop className="size-icon-sm" /> : <PanelBottom className="size-icon-sm" />;

/**
 * The menu of a rail tab: move it to the other column or the other side panel, reorder it within its column, or
 * reset the layout. Every entry that would leave the tab where it is stays out of the list.
 */
export function DockTabMenu({ tabId, title, x, y, onClose }: DockTabMenuProps) {
  const dockLayout = useAppStore((state) => state.dockLayout);
  const customPanelLayout = useAppStore((state) => state.customPanelLayout);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const movePanelTab = useAppStore((state) => state.movePanelTab);
  const reorderPanelTab = useAppStore((state) => state.reorderPanelTab);
  const resetPanelLayout = useAppStore((state) => state.resetPanelLayout);
  const t = useT();

  const layout = isCustomUiMode && customPanelLayout ? customPanelLayout : dockLayout;
  const loc = findTab(layout, tabId);
  if (!loc) return null;

  const count = layout[loc.side].groups[loc.group].tabs.length;
  const otherSide: DockSide = loc.side === 'left' ? 'right' : 'left';
  const otherGroup: DockGroupIndex = loc.group === 0 ? 1 : 0;

  return (
    <ContextMenu x={x} y={y} onClose={onClose} aria-label={t('dock.tabMenu', { tab: title })}>
      <div className="px-3 py-1 text-caption font-semibold tracking-wider text-text-muted uppercase truncate">
        {title}
      </div>
      <ContextMenuItem
        icon={groupIcon(otherGroup)}
        onSelect={() => movePanelTab(tabId, { side: loc.side, group: otherGroup })}
      >
        {t('dock.moveToGroup', { group: t(GROUP_NAME[otherGroup]) })}
      </ContextMenuItem>
      {([0, 1] as const).map((group) => (
        <ContextMenuItem
          key={group}
          icon={groupIcon(group)}
          onSelect={() => movePanelTab(tabId, { side: otherSide, group })}
        >
          {t('dock.moveToSide', { side: t(SIDE_NAME[otherSide]), group: t(GROUP_NAME[group]) })}
        </ContextMenuItem>
      ))}
      {count > 1 && (
        <>
          <ContextMenuItem
            icon={<ArrowUp className="size-icon-sm" />}
            disabled={loc.index <= 0}
            onSelect={() => reorderPanelTab(loc.side, loc.group, loc.index, loc.index - 1)}
          >
            {t('dock.moveUp')}
          </ContextMenuItem>
          <ContextMenuItem
            icon={<ArrowDown className="size-icon-sm" />}
            disabled={loc.index >= count - 1}
            onSelect={() => reorderPanelTab(loc.side, loc.group, loc.index, loc.index + 1)}
          >
            {t('dock.moveDown')}
          </ContextMenuItem>
        </>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem icon={<RotateCcw className="size-icon-sm" />} onSelect={resetPanelLayout}>
        {t('dock.resetLayout')}
      </ContextMenuItem>
    </ContextMenu>
  );
}
