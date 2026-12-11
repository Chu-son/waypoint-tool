import { useState } from 'react';
import { Crop } from 'lucide-react';
import { Input } from '../common/Input';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { ExportRegion } from '../../../types/store';
import { LayerCardShell } from './LayerCardShell';

interface RegionCardProps {
  region: ExportRegion;
  index: number;
  onToggleVisible: () => void;
  onRemove: () => void;
  onUpdateRegion: (updates: Partial<ExportRegion>) => void;
}

export function RegionCard({ region, index, onToggleVisible, onRemove, onUpdateRegion }: RegionCardProps) {
  const [showSettings, setShowSettings] = useState(false);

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
          placeholder="Region Name"
          className="h-6 text-title font-bold bg-transparent border-none p-0 focus:ring-0 focus:bg-surface-field truncate max-w-[140px]"
        />
      }
      subBadges={
        <span className="text-caption font-bold uppercase px-1 py-0.2 rounded-control bg-accent-generator/20 text-accent-generator">
          Region {index + 1}
        </span>
      }
      showSettings={showSettings}
      onToggleSettings={() => setShowSettings(!showSettings)}
      settingsTooltip="Region Bounds Settings"
      onToggleVisible={onToggleVisible}
      onRemove={onRemove}
      removeTooltip="Remove Region"
    >
      <div className="space-y-2">
        <span className="text-caption font-bold text-text-base">Region Bounds</span>
        <div className="grid grid-cols-2 gap-2">
          <LabeledNumericInput
            {...historyEditHandlers}
            label="X (m)"
            value={region.rect.x}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, x: val } })}
          />
          <LabeledNumericInput
            {...historyEditHandlers}
            label="Y (m)"
            value={region.rect.y}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, y: val } })}
          />
          <LabeledNumericInput
            {...historyEditHandlers}
            label="Width (m)"
            value={region.rect.width}
            min={0}
            step={0.1}
            precision={2}
            onChange={(val) => onUpdateRegion({ rect: { ...region.rect, width: val } })}
          />
          <LabeledNumericInput
            {...historyEditHandlers}
            label="Height (m)"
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
