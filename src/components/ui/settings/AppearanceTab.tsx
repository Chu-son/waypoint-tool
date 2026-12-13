import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { isMessageKey } from '../../../utils/i18n/translate';
import type { MessageKey } from '../../../utils/i18n/messages/ja';
import { Select } from '../common/Select';
import { Input } from '../common/Input';
import { Checkbox } from '../common/Checkbox';
import { FormField } from '../common/FormField';
import { Slider } from '../common/Slider';
import { DEFAULT_PATH_COLOR } from '../../../utils/colorPresets';
import { ACCENT_THEME_PRESETS } from '../../../utils/themePresets';
import { DESIGN_STYLES } from '../../../utils/design/resolveDesign';
import { DESIGN_STYLE_IDS, type DesignStyleId } from '../../../utils/design/types';
import { UI_SCALES, formatUiScale } from '../../../utils/design/uiScale';
import { NumericInput } from '../common/NumericInput';
import { Moon, Sun, Palette, SlidersHorizontal, Map as MapIcon } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { TabSectionHeader } from './TabSectionHeader';
import { SettingsPage } from './SettingsPage';
import { SettingsSection } from './SettingsSection';

const DESIGN_STYLE_DESCRIPTIONS: Record<DesignStyleId, MessageKey> = {
  carbon: 'settings.appearance.designStyle.carbon',
  linear: 'settings.appearance.designStyle.linear',
  fluent: 'settings.appearance.designStyle.fluent',
  material: 'settings.appearance.designStyle.material',
};

const COLOR_SCHEMES = [
  { mode: 'light', label: 'settings.appearance.light', Icon: Sun },
  { mode: 'dark', label: 'settings.appearance.dark', Icon: Moon },
] as const;

/** A choice button of a single-select group: the selected one is outlined in the accent. */
function choiceClass(selected: boolean) {
  return cn(
    'rounded-control border transition-colors',
    selected
      ? 'bg-surface-selected border-primary-base text-text-base'
      : 'bg-surface-field border-border-base text-text-muted hover:text-text-base hover:bg-surface-hover hover:border-border-strong',
  );
}

export function AppearanceTab() {
  const t = useT();
  const themeMode = useAppStore((state) => state.themeMode);
  const setThemeMode = useAppStore((state) => state.setThemeMode);
  const themePreset = useAppStore((state) => state.themePreset);
  const setThemePreset = useAppStore((state) => state.setThemePreset);
  const designStyle = useAppStore((state) => state.designStyle);
  const setDesignStyle = useAppStore((state) => state.setDesignStyle);
  const uiScale = useAppStore((state) => state.uiScale);
  const setUiScale = useAppStore((state) => state.setUiScale);
  const styleAccent = DESIGN_STYLES[designStyle].palette(themeMode, 'default').primaryBase;
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const customUiConfig = useAppStore((state) => state.customUiConfig);

  const defaultMapOpacity = useAppStore((state) => state.defaultMapOpacity);
  const setDefaultMapOpacity = useAppStore((state) => state.setDefaultMapOpacity);

  const pathColor = useAppStore((state) => state.pathColor);
  const setPathColor = useAppStore((state) => state.setPathColor);
  const pathOpacity = useAppStore((state) => state.pathOpacity);
  const setPathOpacity = useAppStore((state) => state.setPathOpacity);
  const pathWidth = useAppStore((state) => state.pathWidth);
  const setPathWidth = useAppStore((state) => state.setPathWidth);
  const syncPathWidthWithFootprint = useAppStore((state) => state.syncPathWidthWithFootprint);
  const setSyncPathWidthWithFootprint = useAppStore((state) => state.setSyncPathWidthWithFootprint);

  const occupancySettings = useAppStore((state) => state.occupancySettings);
  const updateOccupancySettings = useAppStore((state) => state.updateOccupancySettings);

  const freeThresh = occupancySettings.defaultFreeThresh.toFixed(2);
  const occupiedThresh = occupancySettings.defaultOccupiedThresh.toFixed(2);
  const accentName = (id: string, fallback: string) => {
    const key = `settings.appearance.accent.${id}`;
    return isMessageKey(key) ? t(key) : fallback;
  };

  return (
    <SettingsPage
      header={
        <TabSectionHeader
          title={t('settings.appearance.title')}
          subtitle={t('settings.appearance.subtitle')}
          icon={Palette}
        />
      }
    >
      {/* 1. Theme & Accent Colors */}
      <SettingsSection
        title={t('settings.appearance.style')}
        description={t('settings.appearance.styleDescription')}
        icon={SlidersHorizontal}
      >
        <FormField
          label={t('settings.appearance.designStyle')}
          description={t('settings.appearance.designStyleDescription')}
        >
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            role="group"
            aria-label={t('settings.appearance.designStyle')}
          >
            {DESIGN_STYLE_IDS.map((id) => {
              const isSelected = designStyle === id;
              const palette = DESIGN_STYLES[id].palette(themeMode, 'default');
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDesignStyle(id)}
                  aria-pressed={isSelected}
                  className={cn(choiceClass(isSelected), 'flex items-start gap-3 p-3 text-left')}
                >
                  {/* A sample of the style's panel, heading band and accent in the current scheme. */}
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-9 shrink-0 grid-rows-[1fr_2fr] border border-border-strong"
                    style={{ backgroundColor: palette.surfacePanel }}
                  >
                    <span style={{ backgroundColor: palette.surfaceGroupHead }} />
                    <span className="flex items-end p-1">
                      <span className="h-1.5 w-full" style={{ backgroundColor: palette.primaryBase }} />
                    </span>
                  </span>
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-body font-semibold text-text-base">{DESIGN_STYLES[id].label}</span>
                    <span className="block text-caption text-text-muted leading-relaxed">
                      {t(DESIGN_STYLE_DESCRIPTIONS[id])}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </FormField>

        <FormField
          label={t('settings.appearance.colorScheme')}
          description={t('settings.appearance.colorSchemeDescription')}
        >
          <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('settings.appearance.colorScheme')}>
            {COLOR_SCHEMES.map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setThemeMode(mode)}
                aria-pressed={themeMode === mode}
                className={cn(
                  choiceClass(themeMode === mode),
                  'h-control flex items-center justify-center gap-2 text-body font-medium',
                )}
              >
                <Icon className="size-icon-md shrink-0" />
                <span>{t(label)}</span>
              </button>
            ))}
          </div>
        </FormField>

        <FormField label={t('settings.appearance.accent')} description={t('settings.appearance.accentDescription')}>
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            role="group"
            aria-label={t('settings.appearance.accent')}
          >
            {ACCENT_THEME_PRESETS.map((preset) => {
              const currentPreset =
                themePreset === 'roomba' ? 'emerald' : themePreset === 'dark' ? 'default' : themePreset || 'default';
              const isSelected = currentPreset === preset.id;
              const swatch = preset.id === 'default' ? styleAccent : preset.primaryColor;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setThemePreset(preset.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    choiceClass(isSelected),
                    'h-control flex items-center justify-start gap-2 px-2.5 text-label font-medium',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full shrink-0 ring-1 ring-border-strong"
                    style={{ backgroundColor: swatch }}
                  />
                  <span className="truncate">{accentName(preset.id, preset.title)}</span>
                </button>
              );
            })}
          </div>
        </FormField>

        <FormField label={t('settings.appearance.uiSize')} description={t('settings.appearance.uiSizeDescription')}>
          <div
            className="grid grid-cols-3 sm:grid-cols-5 gap-2"
            role="group"
            aria-label={t('settings.appearance.uiSize')}
          >
            {UI_SCALES.map((scale) => (
              <button
                key={scale}
                type="button"
                onClick={() => setUiScale(scale)}
                aria-pressed={uiScale === scale}
                className={cn(choiceClass(uiScale === scale), 'h-control px-2 text-label font-medium tabular-nums')}
              >
                {formatUiScale(scale)}
              </button>
            ))}
          </div>
        </FormField>

        {isCustomUiMode && customUiConfig?.theme && (
          <p className="text-caption text-text-muted">{t('settings.appearance.customUiTheme')}</p>
        )}
      </SettingsSection>

      {/* 2. Canvas & Path Appearance */}
      <SettingsSection
        title={t('settings.appearance.canvas')}
        description={t('settings.appearance.canvasDescription')}
        icon={MapIcon}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            label={t('settings.appearance.mapOpacity')}
            labelRight={`${Math.round(defaultMapOpacity * 100)}%`}
            description={t('settings.appearance.mapOpacityDescription')}
          >
            <Slider
              min={0}
              max={1}
              step={0.05}
              value={defaultMapOpacity}
              onChange={(e) => setDefaultMapOpacity(parseFloat(e.target.value))}
            />
          </FormField>

          <FormField
            label={t('settings.appearance.pathOpacity')}
            labelRight={`${Math.round((pathOpacity ?? 0.7) * 100)}%`}
            description={t('settings.appearance.pathOpacityDescription')}
          >
            <Slider
              min={0.1}
              max={1}
              step={0.05}
              value={pathOpacity ?? 0.7}
              onChange={(e) => setPathOpacity(parseFloat(e.target.value))}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-border-base">
          <FormField
            label={t('settings.appearance.pathColor')}
            description={t('settings.appearance.pathColorDescription')}
          >
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={pathColor || DEFAULT_PATH_COLOR}
                onChange={(e) => setPathColor(e.target.value)}
                className="w-8 h-8 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                value={pathColor || DEFAULT_PATH_COLOR}
                onChange={(e) => setPathColor(e.target.value)}
                className="w-32 font-mono"
              />
            </div>
          </FormField>

          <FormField
            label={t('settings.appearance.pathWidth')}
            description={t('settings.appearance.pathWidthDescription')}
          >
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-label text-text-muted cursor-pointer hover:text-text-base">
                <Checkbox
                  checked={syncPathWidthWithFootprint}
                  onChange={(e) => setSyncPathWidthWithFootprint(e.target.checked)}
                />
                <span>{t('settings.appearance.syncWidth')}</span>
              </label>
              <div className="flex items-center gap-2">
                <NumericInput
                  min={0.01}
                  step={0.01}
                  precision={2}
                  value={pathWidth ?? 0.1}
                  disabled={syncPathWidthWithFootprint}
                  onChange={(val) => setPathWidth(val)}
                  className="w-32 h-8 text-label font-mono"
                />
                <span className="text-label text-text-muted font-mono">{t('settings.appearance.meters')}</span>
              </div>
            </div>
          </FormField>
        </div>
      </SettingsSection>

      {/* 3. Occupancy Grid & Map Thresholds */}
      <SettingsSection
        title={t('settings.appearance.occupancy')}
        description={t('settings.appearance.occupancyDescription')}
      >
        {/* Visual Threshold Bar */}
        <div className="p-3 bg-surface-group border border-border-group rounded-group space-y-2">
          <div className="flex justify-between text-caption font-semibold text-text-muted">
            <span className="text-occupancy-free flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-occupancy-free inline-block" />
              {t('settings.appearance.freeLegend', { value: freeThresh })}
            </span>
            <span className="text-occupancy-unknown flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-occupancy-unknown inline-block" />
              {t('settings.appearance.unknown')}
            </span>
            <span className="text-occupancy-obstacle flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-occupancy-obstacle inline-block" />
              {t('settings.appearance.obstacleLegend', { value: occupiedThresh })}
            </span>
          </div>

          <div className="h-4 w-full rounded-control overflow-hidden flex border border-border-base text-caption font-bold text-text-inverse text-center leading-4">
            <div
              style={{
                width: `${Math.min(100, Math.max(0, occupancySettings.defaultFreeThresh * 100))}%`,
              }}
              className="bg-occupancy-free/80 transition-all"
              title={t('settings.appearance.freeRange', { from: '0.00', to: freeThresh })}
            >
              {t('settings.appearance.free')}
            </div>
            <div
              style={{
                width: `${Math.max(
                  0,
                  (occupancySettings.defaultOccupiedThresh - occupancySettings.defaultFreeThresh) * 100,
                )}%`,
              }}
              className="bg-occupancy-unknown/80 transition-all"
              title={t('settings.appearance.unknownRange', { from: freeThresh, to: occupiedThresh })}
            >
              {t('settings.appearance.unknown')}
            </div>
            <div
              style={{
                width: `${Math.max(0, (1.0 - occupancySettings.defaultOccupiedThresh) * 100)}%`,
              }}
              className="bg-occupancy-obstacle/80 transition-all"
              title={t('settings.appearance.obstacleRange', { from: occupiedThresh, to: '1.00' })}
            >
              {t('settings.appearance.obstacle')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <FormField
            label={t('settings.appearance.occupiedThresh')}
            labelRight={occupiedThresh}
            description={t('settings.appearance.occupiedThreshDescription')}
          >
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={occupancySettings.defaultOccupiedThresh}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const curFree = occupancySettings.defaultFreeThresh;
                updateOccupancySettings({
                  defaultOccupiedThresh: Math.max(val, curFree),
                });
              }}
            />
          </FormField>

          <FormField
            label={t('settings.appearance.freeThresh')}
            labelRight={freeThresh}
            description={t('settings.appearance.freeThreshDescription')}
          >
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={occupancySettings.defaultFreeThresh}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const curOcc = occupancySettings.defaultOccupiedThresh;
                updateOccupancySettings({
                  defaultFreeThresh: Math.min(val, curOcc),
                });
              }}
            />
          </FormField>
        </div>

        <FormField label={t('settings.appearance.negate')} description={t('settings.appearance.negateDescription')}>
          <Select
            value={occupancySettings.defaultNegate}
            onChange={(e) =>
              updateOccupancySettings({
                defaultNegate: parseInt(e.target.value) as 0 | 1,
              })
            }
            className="w-full sm:w-80"
          >
            <option value={0}>{t('settings.appearance.negate0')}</option>
            <option value={1}>{t('settings.appearance.negate1')}</option>
          </Select>
        </FormField>
      </SettingsSection>
    </SettingsPage>
  );
}
