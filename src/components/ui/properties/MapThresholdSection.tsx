import { RotateCcw } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { Button } from '../common/Button';
import { Slider } from '../common/Slider';
import { Select } from '../common/Select';
import type { ResolvedMapLayer } from '../../../types/store';
import { InspectorGroup } from './InspectorGroup';
import { useT } from '../../../hooks/useT';

export type ThresholdUpdates = Partial<{ occupied_thresh: number; free_thresh: number; negate: number }>;

interface MapThresholdSectionProps {
  layer: ResolvedMapLayer;
  /** Edits occupancy thresholds, which every instance of this map shares. */
  onUpdate: (updates: ThresholdUpdates) => void;
}

/** Occupancy thresholds of the map (shared by every layer of it), with a bar showing the three ranges. */
export function MapThresholdSection({ layer, onUpdate }: MapThresholdSectionProps) {
  const t = useT();
  const occupancySettings = useAppStore((state) => state.occupancySettings);
  const occThresh = layer.info?.occupied_thresh ?? occupancySettings?.defaultOccupiedThresh ?? 0.65;
  const freeThresh = layer.info?.free_thresh ?? occupancySettings?.defaultFreeThresh ?? 0.25;
  const negate = layer.info?.negate ?? occupancySettings?.defaultNegate ?? 0;

  return (
    <InspectorGroup
      id="map.thresholds"
      bodyClassName="space-y-3"
      title={
        <>
          <span className="w-2 h-2 rounded-full bg-occupancy-unknown inline-block shrink-0" />
          {t('inspector.threshold.title')}
        </>
      }
      actions={
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() =>
            onUpdate({
              occupied_thresh: occupancySettings?.defaultOccupiedThresh ?? 0.65,
              free_thresh: occupancySettings?.defaultFreeThresh ?? 0.25,
              negate: occupancySettings?.defaultNegate ?? 0,
            })
          }
          title={t('inspector.threshold.resetHint')}
        >
          <RotateCcw className="size-icon-sm" />
          <span>{t('common.reset')}</span>
        </Button>
      }
    >
      <div className="h-2 w-full rounded-control overflow-hidden flex border border-border-base">
        <div
          style={{ width: `${Math.min(100, Math.max(0, freeThresh * 100))}%` }}
          className="bg-occupancy-free/80"
          title={t('inspector.threshold.free', { range: `0.00 ~ ${freeThresh.toFixed(2)}` })}
        />
        <div
          style={{ width: `${Math.max(0, (occThresh - freeThresh) * 100)}%` }}
          className="bg-occupancy-unknown/80"
          title={t('inspector.threshold.unknown', { range: `${freeThresh.toFixed(2)} ~ ${occThresh.toFixed(2)}` })}
        />
        <div
          style={{ width: `${Math.max(0, (1.0 - occThresh) * 100)}%` }}
          className="bg-occupancy-obstacle/80"
          title={t('inspector.threshold.obstacle', { range: `${occThresh.toFixed(2)} ~ 1.00` })}
        />
      </div>

      <Slider
        {...historyEditHandlers}
        label={t('inspector.threshold.occupied')}
        valueDisplay={occThresh.toFixed(2)}
        min="0"
        max="1"
        step="0.01"
        value={occThresh}
        onChange={(e) => onUpdate({ occupied_thresh: Math.max(parseFloat(e.target.value), freeThresh) })}
      />
      <Slider
        {...historyEditHandlers}
        label={t('inspector.threshold.freeThresh')}
        valueDisplay={freeThresh.toFixed(2)}
        min="0"
        max="1"
        step="0.01"
        value={freeThresh}
        onChange={(e) => onUpdate({ free_thresh: Math.min(parseFloat(e.target.value), occThresh) })}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-text-muted font-medium">{t('inspector.threshold.negate')}</span>
        <Select
          value={negate}
          onChange={(e) => onUpdate({ negate: parseInt(e.target.value) as 0 | 1 })}
          className="h-6 text-caption bg-surface-base border-border-base w-32 py-0"
        >
          <option value={0}>{t('inspector.threshold.negate0')}</option>
          <option value={1}>{t('inspector.threshold.negate1')}</option>
        </Select>
      </div>
    </InspectorGroup>
  );
}
