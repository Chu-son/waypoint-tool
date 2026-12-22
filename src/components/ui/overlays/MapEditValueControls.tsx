import { useState } from 'react';
import { Plus, Eraser, Pipette } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { Button } from '../common/Button';
import { ContextMenu, ContextMenuItem } from '../common/ContextMenu';
import { Slider } from '../common/Slider';
import { NumericInput } from '../common/NumericInput';
import { cn } from '../../../utils/cn';
import { useMapEditTarget } from './useMapEditTarget';
import { useT } from '../../../hooks/useT';
import { MAX_MAP_EDIT_LINE_WIDTH } from '../../../utils/mapEditTools';

interface MapEditValueControlsProps {
  /** `banner`: one compact row for the edit banner over the canvas. `panel`: the Inspector, with room for labels. */
  variant: 'banner' | 'panel';
  /** In the banner, drop the text labels to save width. */
  compact?: boolean;
}

/**
 * The fill value (0 = black / obstacle, 255 = white / free space) of the hand-drawn layer editor: black and white
 * presets, the project's two palette slots, a slider and a number field. They edit the picked shape when there is one, otherwise the brush
 * (see `useMapEditTarget`), and say which.
 */
export function MapEditValueControls({ variant, compact = false }: MapEditValueControlsProps) {
  const t = useT();
  const target = useMapEditTarget();
  const { fillValue, setFillValue } = target;
  const isBanner = variant === 'banner';
  const isObject = target.kind === 'object';

  const presets = [
    {
      value: 0,
      label: t(isBanner ? 'mapEdit.value.black' : 'mapEdit.value.obstacle'),
      title: t('mapEdit.value.obstacleTitle'),
    },
    {
      value: 255,
      label: t(isBanner ? 'mapEdit.value.white' : 'mapEdit.value.free'),
      title: t('mapEdit.value.freeTitle'),
    },
  ];

  return (
    <div
      className={cn('flex items-center gap-1 sm:gap-1.5 flex-shrink-0', !isBanner && 'flex-wrap gap-2')}
      role="group"
      aria-label={t(isObject ? 'mapEdit.value.groupObject' : 'mapEdit.value.groupBrush')}
    >
      {!(isBanner && compact) && (
        <span
          className={cn(
            'text-caption font-semibold whitespace-nowrap',
            target.kind === 'object' ? 'text-primary-text' : 'text-text-muted',
          )}
        >
          {isBanner
            ? t(isObject ? 'mapEdit.value.selectedShape' : 'mapEdit.brush')
            : t(isObject ? 'mapEdit.value.groupObject' : 'mapEdit.value.groupBrush')}
        </span>
      )}
      <div className="flex items-center gap-0.5">
        {presets.map((p) => {
          const isActive = fillValue === p.value;
          return (
            <Button
              key={p.value}
              variant={isActive ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={isActive}
              onClick={() => setFillValue(p.value)}
              // The label keeps the theme's text colour so it stays readable in every style; the swatch shows the
              // grey, and the selection is marked with the accent ring like the palette slots.
              className={cn(
                'h-6 text-caption px-1 gap-1 font-bold',
                isActive && 'bg-surface-selected text-text-base ring-2 ring-primary-base',
              )}
              title={p.title}
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-chip border border-border-strong"
                // The swatch is the map value itself (black or white), so it is drawn from the value rather than a
                // theme colour.
                style={{ backgroundColor: `rgb(${p.value}, ${p.value}, ${p.value})` }}
              />
              {p.label}
            </Button>
          );
        })}
      </div>
      <MapEditPaletteSlots fillValue={fillValue} onPick={setFillValue} />
      <div className={isBanner ? 'w-14 sm:w-20 ml-0.5' : 'flex-1 min-w-[6rem]'}>
        <Slider
          min="0"
          max="255"
          step="1"
          value={fillValue}
          aria-label={t('mapEdit.value.slider')}
          {...historyEditHandlers}
          onChange={(e) => setFillValue(parseInt(e.target.value, 10))}
        />
      </div>
      <NumericInput
        aria-label={t('mapEdit.value.field')}
        value={fillValue}
        min={0}
        max={255}
        step={1}
        precision={0}
        {...historyEditHandlers}
        onChange={setFillValue}
        className="h-6 w-12 text-caption font-mono px-1 text-right"
      />
    </div>
  );
}

const SLOTS = [0, 1] as const;

/**
 * The project's two palette slots. Clicking a set slot uses its value; clicking an empty one stores the current
 * value. Right-click a slot to store the current value over it or to empty it.
 */
function MapEditPaletteSlots({ fillValue, onPick }: { fillValue: number; onPick: (value: number) => void }) {
  const t = useT();
  const palette = useAppStore((state) => state.mapEditPalette);
  const setSlot = useAppStore((state) => state.setMapEditPaletteSlot);
  const [menu, setMenu] = useState<{ index: 0 | 1; x: number; y: number } | null>(null);

  return (
    <div className="flex items-center gap-0.5">
      {SLOTS.map((index) => {
        const value = palette[index];
        const isEmpty = value === null;
        return (
          <button
            key={index}
            type="button"
            aria-label={
              isEmpty
                ? t('mapEdit.palette.registerAria', { slot: index + 1 })
                : t('mapEdit.palette.useAria', { slot: index + 1, value })
            }
            title={
              isEmpty
                ? t('mapEdit.palette.emptyTitle', { value: fillValue })
                : t('mapEdit.palette.slotTitle', { value })
            }
            onClick={() => (isEmpty ? setSlot(index, fillValue) : onPick(value))}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ index, x: e.clientX, y: e.clientY });
            }}
            className={cn(
              'h-6 w-6 rounded-control border flex items-center justify-center text-caption font-mono shrink-0 transition-all',
              isEmpty
                ? 'border-dashed border-border-base text-text-muted hover:text-text-base hover:bg-surface-hover'
                : 'border-border-base shadow-sm',
              !isEmpty && value === fillValue && 'ring-2 ring-primary-base',
            )}
            // The swatch is the stored grey itself, so it is drawn from the value rather than a theme colour.
            style={isEmpty ? undefined : { backgroundColor: `rgb(${value}, ${value}, ${value})` }}
          >
            {isEmpty && <Plus className="size-icon-sm" />}
          </button>
        );
      })}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <ContextMenuItem icon={<Pipette className="size-icon-sm" />} onSelect={() => setSlot(menu.index, fillValue)}>
            {t('mapEdit.palette.register', { value: fillValue })}
          </ContextMenuItem>
          {palette[menu.index] !== null && (
            <ContextMenuItem
              icon={<Eraser className="size-icon-sm" />}
              tone="danger"
              onSelect={() => setSlot(menu.index, null)}
            >
              {t('common.clear')}
            </ContextMenuItem>
          )}
        </ContextMenu>
      )}
    </div>
  );
}

/**
 * Width of a line in metres (0 = the thinnest line, 2 px on the map): of the picked line, or of the next line
 * drawn with a line tool. Renders nothing when neither applies.
 */
export function MapEditLineWidthControl({ variant, compact = false }: MapEditValueControlsProps) {
  const t = useT();
  const { kind, lineWidth, setLineWidth } = useMapEditTarget();
  if (lineWidth === null) return null;
  const isBanner = variant === 'banner';

  return (
    <div
      className={cn('flex items-center gap-1 flex-shrink-0', !isBanner && 'gap-2')}
      role="group"
      aria-label={t(kind === 'object' ? 'mapEdit.width.groupSelected' : 'mapEdit.width.groupNext')}
    >
      {!(isBanner && compact) && (
        <span className="text-caption font-semibold text-text-muted whitespace-nowrap">
          {isBanner ? t('mapEdit.width.short') : t('mapEdit.width.field')}
        </span>
      )}
      <div className={isBanner ? 'w-14 sm:w-16' : 'flex-1 min-w-[6rem]'}>
        <Slider
          min="0"
          max="1"
          step="0.01"
          value={Math.min(1, lineWidth)}
          aria-label={t('mapEdit.width.slider')}
          {...historyEditHandlers}
          onChange={(e) => setLineWidth(parseFloat(e.target.value))}
        />
      </div>
      <NumericInput
        aria-label={t('mapEdit.width.field')}
        value={lineWidth}
        min={0}
        max={MAX_MAP_EDIT_LINE_WIDTH}
        step={0.01}
        precision={3}
        {...historyEditHandlers}
        onChange={setLineWidth}
        className="h-6 w-14 text-caption font-mono px-1 text-right"
      />
      {isBanner && !compact && <span className="text-caption text-text-muted">{'m'}</span>}
    </div>
  );
}
