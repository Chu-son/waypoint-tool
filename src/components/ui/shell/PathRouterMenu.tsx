import React, { useState, useRef } from 'react';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useAppStore } from '../../../stores/appStore';
import { PluginPropertyEditor } from '../plugins/PluginPropertyEditor';
import { Button } from '../common/Button';
import { Select } from '../common/Select';
import { Input } from '../common/Input';
import { Slider } from '../common/Slider';
import { Label } from '../common/Label';
import { Checkbox } from '../common/Checkbox';
import { NumericInput } from '../common/NumericInput';
import { Route, RefreshCcw, ChevronDown } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { PATH_COLOR_PRESETS, DEFAULT_PATH_COLOR } from '../../../utils/colorPresets';
import { getFootprintWidth } from '../../../utils/footprint';
import { useT } from '../../../hooks/useT';

export function PathRouterMenu() {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const plugins = useAppStore((state) => state.plugins) || {};
  const activePathCalculatorPluginId = useAppStore((state) => state.activePathCalculatorPluginId);
  const setActivePathCalculatorPluginId = useAppStore((state) => state.setActivePathCalculatorPluginId);
  const pathCalculatorParams = useAppStore((state) => state.pathCalculatorParams) || {};
  const setPathCalculatorParams = useAppStore((state) => state.setPathCalculatorParams);
  const autoRecalculatePath = useAppStore((state) => state.autoRecalculatePath);
  const setAutoRecalculatePath = useAppStore((state) => state.setAutoRecalculatePath);
  const isCalculatingPath = useAppStore((state) => state.isCalculatingPath);
  const recalculatePath = useAppStore((state) => state.recalculatePath);

  const pathColor = useAppStore((state) => state.pathColor) || DEFAULT_PATH_COLOR;
  const setPathColor = useAppStore((state) => state.setPathColor);
  const pathWidth = useAppStore((state) => state.pathWidth) ?? 0.1;
  const setPathWidth = useAppStore((state) => state.setPathWidth);
  const pathOpacity = useAppStore((state) => state.pathOpacity) ?? 0.7;
  const setPathOpacity = useAppStore((state) => state.setPathOpacity);
  const syncPathWidthWithFootprint = useAppStore((state) => state.syncPathWidthWithFootprint);
  const setSyncPathWidthWithFootprint = useAppStore((state) => state.setSyncPathWidthWithFootprint);
  const robotFootprint = useAppStore((state) => state.robotFootprint);

  const currentFootprintWidth = robotFootprint ? getFootprintWidth(robotFootprint) : 0.5;

  const pathPlugins = Object.values(plugins).filter(
    (p) => p && p.manifest && p.manifest.category === 'path_calculator',
  );

  const activePlugin = activePathCalculatorPluginId ? plugins[activePathCalculatorPluginId] : null;

  useClickOutside(menuRef, () => setIsOpen(false), isOpen);

  const handlePluginSelect = (pluginId: string) => {
    if (!pluginId) {
      setActivePathCalculatorPluginId(null);
    } else {
      const p = plugins[pluginId];
      if (p) {
        const initialParams: Record<string, any> = {};
        p.manifest.properties?.forEach((prop) => {
          if (prop.name) initialParams[prop.name] = prop.default ?? '';
        });
        setPathCalculatorParams(initialParams);
      }
      setActivePathCalculatorPluginId(pluginId);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'px-2.5 py-1 text-label font-medium transition-all rounded-control flex items-center gap-1.5 border',
          activePlugin
            ? 'bg-accent-generator/10 text-accent-generator border-accent-generator/30 hover:bg-accent-generator/20'
            : 'text-text-muted border-border-base hover:bg-surface-hover hover:text-text-base',
          isOpen && 'ring-1 ring-primary-base',
        )}
        title={t('route.settings')}
      >
        <Route className={`size-icon-sm ${activePlugin ? 'text-accent-generator' : 'text-text-muted'}`} />
        {/* Icon only in a narrow title bar (the bar is the `@container`); the title still names the button. */}
        <span className="truncate max-w-[140px] @max-[52rem]:hidden">
          {activePlugin ? activePlugin.manifest.name : t('route.straightBadge')}
        </span>
        <ChevronDown className="size-icon-sm opacity-60" />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-80 bg-surface-raised border border-border-strong shadow-modal rounded-group p-4 z-50 animate-in fade-in slide-in-from-top-1 duration-100 space-y-4 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-border-base pb-2">
            <div className="flex items-center gap-2">
              <Route className="size-icon-md text-accent-generator" />
              <h3 className="text-label font-bold text-text-base">{t('route.title')}</h3>
            </div>
            {isCalculatingPath && (
              <span className="text-caption text-accent-generator font-mono flex items-center gap-1">
                <RefreshCcw className="size-icon-sm animate-spin" /> {t('route.calculating')}
              </span>
            )}
          </div>

          {/* Plugin Selection */}
          <div className="space-y-1.5">
            <Label className="text-caption font-semibold text-text-muted">{t('route.algorithm')}</Label>
            <Select
              value={activePathCalculatorPluginId || ''}
              onChange={(e) => handlePluginSelect(e.target.value)}
              className="w-full text-label h-8"
            >
              <option value="">{t('route.straight')}</option>
              {pathPlugins.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.manifest.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Path Appearance (Common Settings) */}
          <div className="space-y-3 pt-2 border-t border-border-base">
            <div className="flex items-center justify-between">
              <Label className="text-caption font-bold text-text-base uppercase tracking-wider">
                {t('route.appearance')}
              </Label>
            </div>

            {/* Color */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-caption text-text-muted">{t('common.color')}</Label>
                <div className="flex items-center gap-1">
                  {PATH_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPathColor(c)}
                      className={cn(
                        'w-3.5 h-3.5 rounded-full border transition-transform hover:scale-110',
                        pathColor.toLowerCase() === c.toLowerCase()
                          ? 'ring-2 ring-primary-base ring-offset-1 border-text-inverse'
                          : 'border-border-base',
                      )}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={pathColor}
                  onChange={(e) => setPathColor(e.target.value)}
                  className="w-7 h-7 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
                />
                <Input
                  value={pathColor}
                  onChange={(e) => setPathColor(e.target.value)}
                  className="flex-1 h-7 px-2 py-1 text-label font-mono"
                  placeholder={DEFAULT_PATH_COLOR}
                />
              </div>
            </div>

            {/* Opacity */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-caption text-text-muted">{t('common.opacity')}</Label>
                <span className="text-caption font-mono text-text-base">{Math.round((pathOpacity ?? 0.7) * 100)}%</span>
              </div>
              <Slider
                min={0.1}
                max={1.0}
                step={0.05}
                value={pathOpacity ?? 0.7}
                onChange={(e) => setPathOpacity(parseFloat(e.target.value))}
              />
            </div>

            {/* Sync with Footprint Checkbox */}
            <div className="pt-1">
              <Label className="flex items-center gap-2 text-label text-text-muted cursor-pointer hover:text-text-base">
                <Checkbox
                  checked={syncPathWidthWithFootprint}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSyncPathWidthWithFootprint(e.target.checked)}
                />
                <span>{t('route.syncWidth')}</span>
              </Label>
            </div>

            {/* Path Width */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-caption text-text-muted">
                  {t(syncPathWidthWithFootprint ? 'route.footprintWidth' : 'route.pathWidth')}
                </Label>
                {syncPathWidthWithFootprint && (
                  <span className="text-caption text-accent-generator font-mono">
                    {t('route.footprintValue', { width: currentFootprintWidth.toFixed(2) })}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <NumericInput
                  min={0.01}
                  step={0.01}
                  precision={2}
                  value={syncPathWidthWithFootprint ? currentFootprintWidth : pathWidth}
                  disabled={syncPathWidthWithFootprint}
                  onChange={(val) => setPathWidth(val)}
                  className="w-full h-7 text-label font-mono"
                />
                <span className="text-label text-text-muted font-mono">{'m'}</span>
              </div>
            </div>
          </div>

          {/* Properties for Active Plugin */}
          {activePlugin && (
            <div className="space-y-3 pt-2 border-t border-border-base">
              {activePlugin.manifest.description && (
                <p className="text-caption text-text-muted bg-surface-group p-2 rounded-group border border-border-group">
                  {activePlugin.manifest.description}
                </p>
              )}

              {activePlugin.manifest.properties && activePlugin.manifest.properties.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-caption font-bold text-text-base uppercase tracking-wider">
                    {t('route.parameters')}
                  </Label>
                  {activePlugin.manifest.properties.map((prop, idx) => {
                    const key = prop.name;
                    return (
                      <PluginPropertyEditor
                        key={`prop-${idx}`}
                        property={prop}
                        value={pathCalculatorParams[key]}
                        onChange={(val) => setPathCalculatorParams({ ...pathCalculatorParams, [key]: val })}
                      />
                    );
                  })}
                </div>
              )}

              {/* Auto recalculate */}
              <div className="pt-2">
                <Label className="flex items-center gap-2 text-label text-text-muted cursor-pointer hover:text-text-base">
                  <Checkbox
                    checked={autoRecalculatePath}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAutoRecalculatePath(e.target.checked)}
                  />
                  <span>{t('route.autoRecalc')}</span>
                </Label>
              </div>

              {/* Recalculate Button */}
              <Button
                variant="primary"
                onClick={() => recalculatePath()}
                disabled={isCalculatingPath}
                className="w-full h-8 text-label gap-1.5"
              >
                <RefreshCcw className={`size-icon-sm ${isCalculatingPath ? 'animate-spin' : ''}`} />
                {t(isCalculatingPath ? 'route.calculatingEllipsis' : 'route.recalc')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
