import { Palette } from 'lucide-react';
import { Label } from '../common/Label';
import { ANNOTATION_COLOR_PRESETS, DEFAULT_ANNOTATION_COLOR } from '../../../utils/colorPresets';
import { useT } from '../../../hooks/useT';
import { isMessageKey } from '../../../utils/i18n/translate';

/**
 * The colour of one annotation or of many: the preset swatches and a custom colour. `null` when the selected
 * annotations differ: no swatch is marked, and the colour chosen applies to all of them.
 */
export function AnnotationColorPicker({ value, onChange }: { value: string | null; onChange: (hex: string) => void }) {
  const t = useT();
  const presetName = (name: string) => {
    const key = `inspector.colorPreset.${name}`;
    return isMessageKey(key) ? t(key) : name;
  };

  return (
    <div>
      <Label className="text-caption mb-1.5 flex items-center gap-1">
        <Palette className="size-icon-sm" />
        <span>{t('common.color')}</span>
        {value === null && <span className="text-text-muted font-normal">({t('inspector.mixedShort')})</span>}
      </Label>
      <div className="flex items-center gap-1.5">
        {ANNOTATION_COLOR_PRESETS.map((preset) => {
          const chosen = value !== null && value.toUpperCase() === preset.hex.toUpperCase();
          return (
            <button
              key={preset.hex}
              type="button"
              onClick={() => onChange(preset.hex)}
              className={`w-6 h-6 rounded-full border transition-all ${
                chosen
                  ? 'ring-2 ring-border-focus scale-110 border-text-inverse shadow-sm'
                  : 'border-border-base hover:scale-105 opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: preset.hex }}
              title={presetName(preset.name)}
              aria-label={presetName(preset.name)}
              aria-pressed={chosen}
            />
          );
        })}
        <label
          className="w-6 h-6 rounded-full border border-border-base cursor-pointer overflow-hidden relative flex items-center justify-center bg-surface-panel hover:scale-105 transition-all"
          title={t('inspector.customColor')}
        >
          <input
            type="color"
            aria-label={t('inspector.customColor')}
            value={value ?? DEFAULT_ANNOTATION_COLOR}
            onChange={(e) => onChange(e.target.value)}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
          />
          <Palette className="size-icon-sm text-text-muted" />
        </label>
      </div>
    </div>
  );
}
