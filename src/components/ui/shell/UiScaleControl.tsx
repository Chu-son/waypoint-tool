import { useState } from 'react';
import { ALargeSmall, Check } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { DEFAULT_UI_SCALE, UI_SCALES, formatUiScale } from '../../../utils/design/uiScale';
import { useT } from '../../../hooks/useT';
import { ContextMenu, ContextMenuItem } from '../common/ContextMenu';

/**
 * The UI size in the status bar (`UI 112.5%`), next to the map zoom but labelled so the two are not confused.
 * Clicking it lists the sizes to switch to; the tooltip gives the shortcuts.
 */
export function UiScaleControl() {
  const t = useT();
  const uiScale = useAppStore((state) => state.uiScale);
  const setUiScale = useAppStore((state) => state.setUiScale);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          // Opened at the button; it flips above the bar since it does not fit below.
          const rect = e.currentTarget.getBoundingClientRect();
          setMenu(menu ? null : { x: rect.left, y: rect.top });
        }}
        // While open, the press must not reach the menu's outside-click handler, so this click closes it.
        onMouseDown={(e) => {
          if (menu) e.nativeEvent.stopImmediatePropagation();
        }}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded-row text-caption text-text-muted hover:text-text-base hover:bg-surface-hover transition-colors shrink-0"
        title={t('status.uiScaleTitle')}
      >
        <ALargeSmall className="size-icon-sm" />
        <span className="font-mono">{t('status.uiScale', { scale: formatUiScale(uiScale) })}</span>
      </button>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} className="min-w-[140px]">
          {UI_SCALES.map((scale) => (
            <ContextMenuItem
              key={scale}
              icon={<Check className={scale === uiScale ? 'size-icon-sm' : 'size-icon-sm invisible'} />}
              emphasis={scale === uiScale ? 'strong' : 'normal'}
              aria-checked={scale === uiScale}
              shortcut={scale === DEFAULT_UI_SCALE ? 'Ctrl+0' : undefined}
              onSelect={() => setUiScale(scale)}
            >
              {formatUiScale(scale)}
            </ContextMenuItem>
          ))}
        </ContextMenu>
      )}
    </>
  );
}
