import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { Button } from '../common/Button';
import { Slider } from '../common/Slider';
import { NumericInput } from '../common/NumericInput';
import { cn } from '../../../utils/cn';
import { useMapEditTarget } from './useMapEditTarget';

interface MapEditValueControlsProps {
  /** `banner`: one compact row for the edit banner over the canvas. `panel`: the Inspector, with room for labels. */
  variant: 'banner' | 'panel';
  /** In the banner, drop the text labels to save width. */
  compact?: boolean;
}

/**
 * The fill value (0 = black / obstacle, 255 = white / free space) of the hand-drawn layer editor: black and white
 * presets, a slider and a number field. They edit the picked shape when there is one, otherwise the brush
 * (see `useMapEditTarget`), and say which.
 */
export function MapEditValueControls({ variant, compact = false }: MapEditValueControlsProps) {
  const target = useMapEditTarget();
  const { fillValue, setFillValue } = target;
  const isBanner = variant === 'banner';
  const targetLabel = target.kind === 'object' ? '選択中の図形' : 'ブラシ';

  const presets = [
    { value: 0, label: isBanner ? '黒' : 'Obstacle (0)', title: '障害物 (黒: 0)' },
    { value: 255, label: isBanner ? '白' : 'Free (255)', title: '自由領域 (白: 255)' },
  ];

  return (
    <div
      className={cn('flex items-center gap-1 sm:gap-1.5 flex-shrink-0', !isBanner && 'flex-wrap gap-2')}
      role="group"
      aria-label={`塗りの値（${targetLabel}）`}
    >
      {!(isBanner && compact) && (
        <span
          className={cn(
            'text-[11px] font-semibold whitespace-nowrap',
            target.kind === 'object' ? 'text-primary-base' : 'text-text-muted',
          )}
        >
          {isBanner ? `${targetLabel}:` : `Fill — ${targetLabel}`}
        </span>
      )}
      <div className="flex items-center gap-0.5">
        {presets.map((p) => (
          <Button
            key={p.value}
            variant={fillValue === p.value ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setFillValue(p.value)}
            className={cn(
              'h-6 text-[10px] px-1 font-bold',
              fillValue === p.value &&
                (p.value === 0
                  ? 'bg-surface-base text-text-inverse border border-border-base'
                  : 'bg-text-inverse text-surface-base border border-border-base'),
            )}
            title={p.title}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <div className={isBanner ? 'w-14 sm:w-20 ml-0.5' : 'flex-1 min-w-[6rem]'}>
        <Slider
          min="0"
          max="255"
          step="1"
          value={fillValue}
          aria-label="塗りの値スライダー"
          {...historyEditHandlers}
          onChange={(e) => setFillValue(parseInt(e.target.value, 10))}
        />
      </div>
      <NumericInput
        aria-label="塗りの値 (0〜255)"
        value={fillValue}
        min={0}
        max={255}
        step={1}
        precision={0}
        {...historyEditHandlers}
        onChange={setFillValue}
        className="h-6 w-12 text-[11px] font-mono px-1 text-right"
      />
    </div>
  );
}
