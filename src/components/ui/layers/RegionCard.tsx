import { useState } from 'react';
import { Crop } from 'lucide-react';
import { Input } from '../common/Input';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { ExportRegion } from '../../../types/store';
import { LayerCardShell } from './LayerCardShell';
import { useT } from '../../../hooks/useT';

interface RegionCardProps {
  region: ExportRegion;
  index: number;
  onToggleVisible: () => void;
  onRemove: () => void;
  onUpdateRegion: (updates: Partial<ExportRegion>) => void;
}

export function RegionCard({ region, index, onToggleVisible, onRemove, onUpdateRegion }: RegionCardProps) {
  const [showSettings, setShowSettings] = useState(false);
  const t = useT();

  return (
    <LayerCardShell
      visible={region.visible}
      icon={<Crop className="size-icon-sm text-accent-generator shrink-0" />}
      title={
        <Input
          {...historyEditHandlers}
          value={region.name}
          onChange={(e) => onUpdateRegion({ name: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          placeholder={t('layers.region.namePlaceholder')}
          className="h-6 text-title font-bold bg-transparent border-none p-0 focus:ring-0 focus:bg-surface-field truncate max-w-[140px]"
        />
      }
      subBadges={
        <span className="text-caption font-bold uppercase px-1 py-0.2 rounded-control bg-accent-generator/20 text-accent-generator">
          {t('layers.region.badge', { index: index + 1 })}
        </span>
      }
      showSettings={showSettings}
      onToggleSettings={() => setShowSettings(!showSettings)}
      settingsTooltip={t('layers.region.settings')}
      onToggleVisible={onToggleVisible}
      onRemove={onRemove}
      removeTooltip={t('layers.region.remove')}
    >
      <div className="space-y-2">
        <span className="text-caption font-bold text-text-base">{t('layers.region.bounds')}</span>
        <div className="grid grid-cols-2 gap-2">
          <LabeledNumericInput
            {...historyEditHandlers}
            label={t('layers.region.x')}
            value={region.rect.x}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, x: val } })}
          />
          <LabeledNumericInput
            {...historyEditHandlers}
            label={t('layers.region.y')}
            value={region.rect.y}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, y: val } })}
          />
          <LabeledNumericInput
            {...historyEditHandlers}
            label={t('layers.region.width')}
            value={region.rect.width}
            min={0}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, width: val } })}
          />
          <LabeledNumericInput
            {...historyEditHandlers}
            label={t('layers.region.height')}
            value={region.rect.height}
            min={0}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, height: val } })}
          />
        </div>
      </div>
    </LayerCardShell>
  );
}
