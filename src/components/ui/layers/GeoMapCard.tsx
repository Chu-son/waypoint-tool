import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Globe, Move, RotateCcw } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import type { BasemapId, GeoAlignment } from '../../../types/geo';
import { BASEMAP_CHOICES, isValidTileTemplate, resolveBasemap } from '../../../utils/geo/basemapPresets';
import { Button } from '../common/Button';
import { FieldLabel } from '../common/FieldLabel';
import { Input } from '../common/Input';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { PoseAdjuster } from '../common/PoseAdjuster';
import { Select } from '../common/Select';
import { Slider } from '../common/Slider';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { CardFrame } from './LayerCardShell';
import { GeoOriginFields } from './GeoOriginFields';
import { useT } from '../../../hooks/useT';

/** Card for the geographic base map (OSM / satellite tiles behind every layer): source, origin and alignment. */
export function GeoMapCard() {
  const t = useT();
  const { geoMap, isAligning } = useAppStore(
    useShallow((state) => ({ geoMap: state.geoMap, isAligning: state.appMode.mode === 'geo_map_align' })),
  );
  const setGeoMapEnabled = useAppStore((state) => state.setGeoMapEnabled);
  const setGeoMapOpacity = useAppStore((state) => state.setGeoMapOpacity);
  const setBasemap = useAppStore((state) => state.setBasemap);
  const updateCustomBasemap = useAppStore((state) => state.updateCustomBasemap);
  const setGeoOrigin = useAppStore((state) => state.setGeoOrigin);
  const setGeoOriginKind = useAppStore((state) => state.setGeoOriginKind);
  const resetGeoAlignment = useAppStore((state) => state.resetGeoAlignment);
  const setGeoAlignment = useAppStore((state) => state.setGeoAlignment);
  const setActiveTool = useAppStore((state) => state.setActiveTool);

  const [isOpen, setIsOpen] = useState(false);
  const basemapId = useId();
  const urlId = useId();
  const attributionId = useId();

  const { enabled, alignment, customBasemap } = geoMap;
  const source = resolveBasemap(geoMap.basemapId, customBasemap);

  // Typing into a number field is one editing session, so it becomes a single undo step.
  const numberField = (label: string, key: keyof GeoAlignment, precision: number, step: number) => (
    <LabeledNumericInput
      label={label}
      value={alignment[key]}
      step={step}
      precision={precision}
      onChange={(value) => setGeoAlignment({ ...alignment, [key]: value })}
      {...historyEditHandlers}
    />
  );

  return (
    <CardFrame visible={enabled} className="cursor-default">
      <div className="flex items-center justify-between gap-2 relative z-10">
        <span className="text-title font-bold text-text-base flex items-center gap-1.5">
          <Globe className="size-icon-sm text-accent-reference" />
          {t('layers.geo.title')}
        </span>
        <div className="flex items-center gap-1.5">
          {enabled && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-text-muted hover:text-text-base"
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              title={isOpen ? t('layers.geo.collapse') : t('layers.geo.expand')}
            >
              {isOpen ? <ChevronUp className="size-icon-md" /> : <ChevronDown className="size-icon-md" />}
            </Button>
          )}
          <ToggleSwitch checked={enabled} onChange={setGeoMapEnabled} title={t('layers.geo.show')} />
        </div>
      </div>

      {enabled && isOpen && (
        <div className="relative z-10 mt-2.5 pt-2.5 border-t border-border-base space-y-3">
          <div className="space-y-2">
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor={basemapId}>{t('layers.geo.basemap')}</FieldLabel>
              <Select
                id={basemapId}
                value={geoMap.basemapId}
                onChange={(e) => setBasemap(e.target.value as BasemapId)}
                className="text-label border-border-base h-7"
              >
                {BASEMAP_CHOICES.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {t(`layers.geo.basemap.${choice.id}`)}
                  </option>
                ))}
              </Select>
            </div>

            {geoMap.basemapId === 'custom' && (
              <div className="space-y-2">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor={urlId}>{t('layers.geo.tileUrl')}</FieldLabel>
                  <Input
                    {...historyEditHandlers}
                    id={urlId}
                    value={customBasemap.urlTemplate}
                    onChange={(e) => updateCustomBasemap({ urlTemplate: e.target.value })}
                    className="h-7 text-caption font-mono"
                    placeholder={'https://example.com/{z}/{x}/{y}.png'}
                    spellCheck={false}
                  />
                  {!isValidTileTemplate(customBasemap.urlTemplate) && (
                    <p role="alert" className="text-caption text-danger-base">
                      {t('layers.geo.tileUrlInvalid')}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <LabeledNumericInput
                    {...historyEditHandlers}
                    label={t('layers.geo.maxZoom')}
                    value={customBasemap.maxZoom}
                    precision={0}
                    min={0}
                    max={24}
                    onChange={(maxZoom) => updateCustomBasemap({ maxZoom: Math.round(maxZoom) })}
                  />
                  <div className="space-y-0.5">
                    <FieldLabel htmlFor={attributionId} className="mb-0.5">
                      {t('layers.geo.attribution')}
                    </FieldLabel>
                    <Input
                      {...historyEditHandlers}
                      id={attributionId}
                      value={customBasemap.attribution}
                      onChange={(e) => updateCustomBasemap({ attribution: e.target.value })}
                      className="h-7 text-caption"
                    />
                  </div>
                </div>
              </div>
            )}

            <Slider
              {...historyEditHandlers}
              label={t('common.opacity')}
              valueDisplay={`${Math.round(geoMap.opacity * 100)}%`}
              min="0"
              max="1"
              step="0.05"
              value={geoMap.opacity}
              aria-label={t('layers.geo.opacityAria')}
              onChange={(e) => setGeoMapOpacity(parseFloat(e.target.value))}
            />
            <p className="text-caption text-text-muted px-0.5">
              {t('layers.geo.usagePolicy', { attribution: source.attribution || t('layers.geo.noAttribution') })}
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t border-border-base">
            <span className="text-caption font-bold text-text-base">{t('layers.geo.originAt')}</span>
            <GeoOriginFields origin={geoMap.origin} onChange={setGeoOrigin} onChangeKind={setGeoOriginKind} />
          </div>

          <div className="space-y-2 pt-2 border-t border-border-base">
            <div className="flex items-center justify-between">
              <span className="text-caption font-bold text-text-base flex items-center gap-1.5">
                <Move className="size-icon-sm text-accent-generator" />
                {t('layers.geo.alignment')}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-caption text-text-muted hover:text-text-base gap-1"
                onClick={resetGeoAlignment}
                title={t('layers.geo.resetAlignment')}
              >
                <RotateCcw className="size-icon-sm" />
                <span>{t('common.reset')}</span>
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {numberField(t('layers.geo.offsetX'), 'dx', 3, 0.1)}
              {numberField(t('layers.geo.offsetY'), 'dy', 3, 0.1)}
              {numberField(t('layers.geo.rotation'), 'yawDeg', 2, 1)}
            </div>
            <PoseAdjuster
              {...historyEditHandlers}
              onNudge={({ dx, dy, dyawDeg }) =>
                setGeoAlignment({
                  ...alignment,
                  dx: alignment.dx + dx,
                  dy: alignment.dy + dy,
                  yawDeg: alignment.yawDeg + dyawDeg,
                })
              }
            />
            <Button
              type="button"
              variant={isAligning ? 'primary' : 'secondary'}
              size="sm"
              className="w-full gap-1.5"
              aria-pressed={isAligning}
              onClick={() => setActiveTool(isAligning ? 'select' : 'geo_align')}
              title={t('layers.geo.alignTitle')}
            >
              <Move className="size-icon-sm" />
              <span>{isAligning ? t('layers.geo.doneAligning') : t('layers.geo.align')}</span>
            </Button>
          </div>
        </div>
      )}
    </CardFrame>
  );
}
