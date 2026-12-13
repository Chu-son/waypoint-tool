import { useState } from 'react';
import {
  Trash2,
  RefreshCw,
  Sparkles,
  Map,
  PenTool,
  Wand2,
  Puzzle,
  Image as ImageIcon,
  Check,
  AlertCircle,
  ChevronUp,
  ChevronDown,
  Workflow,
  Terminal,
  Package,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Button } from '../common/Button';
import { Select } from '../common/Select';
import { cn } from '../../../utils/cn';
import { BrowseInput } from '../common/BrowseInput';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { FieldLabel } from '../common/FieldLabel';
import { AlertBox } from '../common/AlertBox';
import { resolvePluginDependencies } from '../../../utils/dependencyResolver';
import { PluginInstance } from '../../../types/store';
import { notify } from '../../../services/notify';
import { useT } from '../../../hooks/useT';

import type { PluginSetting } from '../../../types/store';

interface PluginCardProps {
  setting: PluginSetting;
  plugin: PluginInstance | undefined;
  index: number;
  pluginSettings: PluginSetting[];
  plugins: Record<string, PluginInstance>;
  globalPythonPath: string;
  bundledSdkVersion: string | null;
  packageCheck: Record<string, boolean>;
  isCheckingPackages: boolean;
  onOpenVenvSetup: (plugin: PluginInstance) => void;
}

/** One installed plugin: enable toggle, ordering, icon, interpreter override, SDK and dependency status. */
export function PluginCard({
  setting,
  plugin,
  index,
  pluginSettings,
  plugins,
  globalPythonPath,
  bundledSdkVersion,
  packageCheck,
  isCheckingPackages,
  onOpenVenvSetup,
}: PluginCardProps) {
  const setPluginSettings = useAppStore((state) => state.setPluginSettings);
  const updatePluginSetting = useAppStore((state) => state.updatePluginSetting);
  const setPlugins = useAppStore((state) => state.setPlugins);
  const [expandedDepIssues, setExpandedDepIssues] = useState<Record<string, boolean>>({});
  const isEnabled = setting.enabled;
  const t = useT();

  return (
    <div
      className={cn(
        'bg-surface-group border border-border-group rounded-group overflow-hidden shadow-subtle hover:border-border-base transition-all',
        !isEnabled && 'opacity-75 grayscale-[0.5]',
      )}
    >
      <div className="p-4 flex flex-col gap-4">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-4">
            <ToggleSwitch
              checked={isEnabled}
              onChange={(checked) => {
                const newSettings = pluginSettings.map((s) => (s.id === setting.id ? { ...s, enabled: checked } : s));
                setPluginSettings(newSettings);
              }}
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-text-base text-title">
                  {plugin ? plugin.manifest.name : t('settings.plugins.unknown')}
                </span>
                <span className="text-caption px-2 py-0.5 rounded-full bg-surface-field text-text-muted border border-border-base uppercase font-bold tracking-widest shadow-sm">
                  {plugin ? plugin.manifest.type : t('settings.plugins.typeMissing')}{' '}
                  {setting.isBuiltin ? '' : t('settings.plugins.custom')}
                </span>
                {setting.isBuiltin && (
                  <span className="text-caption px-2 py-0.5 rounded-full bg-surface-field text-text-base border border-border-base uppercase font-bold tracking-wider shadow-sm">
                    {t('settings.plugins.preinstalled')}
                  </span>
                )}
                {plugin?.manifest.type === 'python_library' && (
                  <span className="text-caption px-2 py-0.5 rounded-full bg-accent-automation/15 text-accent-automation border border-accent-automation/30 uppercase font-bold tracking-wider shadow-sm">
                    {t('settings.plugins.sharedLibrary')}
                  </span>
                )}
                {plugin?.manifest.type === 'pipeline' && (
                  <span className="text-caption px-2 py-0.5 rounded-full bg-primary-base/20 text-primary-text border border-primary-base/40 uppercase font-bold tracking-wider shadow-sm flex items-center gap-1">
                    <Workflow className="size-icon-sm" />
                    {t('settings.plugins.pipeline')}
                  </span>
                )}
                {plugin?.manifest.category && (
                  <span className="text-caption px-2 py-0.5 rounded-full bg-primary-base/10 text-primary-text border border-primary-base/30 uppercase font-bold tracking-wider shadow-sm">
                    {plugin.manifest.category.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <p className="text-caption text-text-muted font-mono mt-1 opacity-80 break-all line-clamp-1">
                {plugin?.folder_path || setting.path}
              </p>
            </div>
          </div>

          <div className="flex gap-1 items-center bg-surface-group p-1 rounded-group border border-border-group">
            <Button
              variant="ghost"
              size="icon"
              disabled={index === 0}
              onClick={() => {
                let updated = [...pluginSettings];
                const idx = updated.findIndex((u) => u.id === setting.id);
                if (idx > 0) {
                  const swapIdx = idx - 1;
                  const temp = updated[idx].order;
                  updated[idx].order = updated[swapIdx].order;
                  updated[swapIdx].order = temp;
                  updated.sort((a, b) => a.order - b.order);
                  setPluginSettings(updated);
                }
              }}
              className="h-7 w-7 text-text-muted disabled:opacity-30"
              aria-label={t('common.moveUp')}
              title={t('common.moveUp')}
            >
              <ChevronUp className="size-icon-md" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={index === pluginSettings.length - 1}
              onClick={() => {
                let updated = [...pluginSettings];
                const idx = updated.findIndex((u) => u.id === setting.id);
                if (idx < updated.length - 1) {
                  const swapIdx = idx + 1;
                  const temp = updated[idx].order;
                  updated[idx].order = updated[swapIdx].order;
                  updated[swapIdx].order = temp;
                  updated.sort((a, b) => a.order - b.order);
                  setPluginSettings(updated);
                }
              }}
              className="h-7 w-7 text-text-muted disabled:opacity-30"
              aria-label={t('common.moveDown')}
              title={t('common.moveDown')}
            >
              <ChevronDown className="size-icon-md" />
            </Button>

            {(!setting.isBuiltin || !plugin) && <div className="w-px h-4 bg-border-base/20 mx-1" />}
            {(!setting.isBuiltin || !plugin) && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  const newSettings = pluginSettings.filter((s) => s.id !== setting.id);
                  setPluginSettings(newSettings);
                }}
                className="h-7 w-7 text-text-muted hover:text-danger-base hover:bg-danger-base/10"
                aria-label={t('settings.plugins.remove')}
                title={t('settings.plugins.remove')}
              >
                <Trash2 className="size-icon-md" />
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-6 pt-1">
          {/* Icon Config */}
          <div className="col-span-12 md:col-span-5 space-y-2.5">
            <FieldLabel>{t('settings.plugins.icon')}</FieldLabel>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-group bg-surface-group border border-border-group flex items-center justify-center shrink-0 overflow-hidden shadow-subtle group/icon">
                {setting.icon?.startsWith('data:image/') ? (
                  <img
                    src={setting.icon}
                    alt={t('settings.plugins.iconAlt')}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  (() => {
                    const iconName = setting.icon || plugin?.manifest?.icon || 'Puzzle';
                    switch (iconName) {
                      case 'Sparkles':
                        return <Sparkles className="size-icon-lg text-primary-text" />;
                      case 'Map':
                        return <Map className="size-icon-lg text-primary-text" />;
                      case 'PenTool':
                        return <PenTool className="size-icon-lg text-primary-text" />;
                      case 'Wand2':
                        return <Wand2 className="size-icon-lg text-primary-text" />;
                      case 'ImageIcon':
                        return <ImageIcon className="size-icon-lg text-primary-text" />;
                      default:
                        return <Puzzle className="size-icon-lg text-primary-text" />;
                    }
                  })()
                )}
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex gap-2">
                  <Select
                    className="h-8 text-caption py-0"
                    value={setting.icon?.startsWith('data:image/') ? 'custom' : setting.icon || 'default'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'custom') return;
                      const newFallback = val === 'default' ? undefined : val;
                      const newSettings = pluginSettings.map((s) =>
                        s.id === setting.id ? { ...s, icon: newFallback } : s,
                      );
                      setPluginSettings(newSettings);
                    }}
                  >
                    <option value="default">{t('settings.plugins.iconDefault')}</option>
                    {/* Icon names, the same in every language. */}
                    <option value="Puzzle">{'Puzzle'}</option>
                    <option value="Sparkles">{'Sparkles'}</option>
                    <option value="Map">{'Map'}</option>
                    <option value="PenTool">{'PenTool'}</option>
                    <option value="Wand2">{'Wand'}</option>
                    <option value="ImageIcon">{'Image'}</option>
                    {setting.icon?.startsWith('data:image/') && (
                      <option value="custom">{t('settings.plugins.iconCustom')}</option>
                    )}
                  </Select>
                  <Button
                    variant="secondary"
                    className="h-8 px-3 shrink-0 text-caption"
                    onClick={async () => {
                      const { DialogAPI, BackendAPI } = await import('../../../api');
                      const selectedPath = await DialogAPI.open({
                        multiple: false,
                        filters: [
                          { name: t('settings.plugins.images'), extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp'] },
                        ],
                      });
                      if (selectedPath) {
                        const pathStr = typeof selectedPath === 'string' ? selectedPath : (selectedPath as any).path;
                        try {
                          const base64Data = await BackendAPI.readImageBase64(pathStr);
                          const newSettings = pluginSettings.map((s) =>
                            s.id === setting.id ? { ...s, icon: base64Data } : s,
                          );
                          setPluginSettings(newSettings);
                        } catch (err) {
                          console.error('Failed to read image', err);
                          void notify(t('settings.plugins.imageFailed'));
                        }
                      }
                    }}
                  >
                    {t('common.browse')}
                  </Button>
                  {setting.icon && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const newSettings = pluginSettings.map((s) =>
                          s.id === setting.id ? { ...s, icon: undefined } : s,
                        );
                        setPluginSettings(newSettings);
                      }}
                      className="h-8 w-8 text-danger-base/60 hover:text-danger-base hover:bg-danger-base/10"
                      aria-label={t('settings.plugins.iconRemove')}
                      title={t('settings.plugins.iconRemove')}
                    >
                      <Trash2 className="size-icon-sm" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Interpreter Override */}
          {plugin && (plugin.manifest.type === 'python' || plugin.manifest.type === 'python_library') && (
            <div className="col-span-12 md:col-span-7 space-y-2.5">
              <FieldLabel>{t('settings.plugins.pythonOverride')}</FieldLabel>
              <BrowseInput
                value={setting.pythonOverridePath || ''}
                onChange={(val) => {
                  const newSettings = pluginSettings.map((s) =>
                    s.id === setting.id ? { ...s, pythonOverridePath: val } : s,
                  );
                  setPluginSettings(newSettings);
                  if (updatePluginSetting) {
                    updatePluginSetting(setting.id, { pythonOverridePath: val });
                  }
                }}
                placeholder={t('settings.plugins.pythonGlobal', { path: globalPythonPath })}
                list="python-envs"
                size="sm"
                inputClassName="font-mono"
              />
            </div>
          )}
        </div>

        {/* Status Info */}
        {plugin && (plugin.manifest.type === 'python' || plugin.manifest.type === 'python_library') && (
          <div className="mt-1 flex items-center gap-3">
            <div className="flex items-center gap-2">
              {plugin.is_builtin ? (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-control bg-accent-automation/10 text-accent-automation border border-accent-automation/20 text-caption font-bold">
                  <Check className="size-icon-sm" />
                  <span>
                    {t('settings.plugins.sdkBundled', {
                      version: bundledSdkVersion ? `v${bundledSdkVersion}` : '',
                    }).trim()}
                  </span>
                </div>
              ) : plugin.sdk_version ? (
                plugin.sdk_version === bundledSdkVersion ? (
                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-control bg-status-success/10 text-status-success border border-status-success/20 text-caption font-bold">
                    <Check className="size-icon-sm" />
                    <span>{t('settings.plugins.sdkUpToDate', { version: plugin.sdk_version })}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-control bg-status-warning/10 text-status-warning border border-status-warning/20 text-caption font-bold">
                      <AlertCircle className="size-icon-sm" />
                      <span>
                        {t('settings.plugins.sdkOutdated', {
                          version: plugin.sdk_version,
                          latest: bundledSdkVersion ?? '',
                        })}
                      </span>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const { BackendAPI } = await import('../../../api');
                          const newVersion = await BackendAPI.updatePluginSdk(plugin.folder_path);
                          const refreshed = await BackendAPI.fetchInstalledPlugins();
                          const newMap: Record<string, any> = {};
                          refreshed.forEach((p: any) => {
                            newMap[p.id] = p;
                          });
                          pluginSettings
                            .filter((s) => !s.isBuiltin)
                            .forEach((s) => {
                              if (!newMap[s.id] && plugins[s.id]) newMap[s.id] = plugins[s.id];
                            });
                          setPlugins(newMap);
                          void notify(t('settings.plugins.sdkUpdated', { version: newVersion }));
                        } catch (err) {
                          void notify(t('settings.plugins.sdkUpdateFailed', { error: String(err) }));
                        }
                      }}
                      className="text-caption font-bold text-status-warning hover:text-status-warning/80 flex items-center gap-1 bg-status-warning/5 hover:bg-status-warning/10 px-2 py-0.5 rounded-row transition-colors"
                    >
                      <RefreshCw className="size-icon-sm" /> {t('settings.plugins.updateSdk')}
                    </button>
                  </div>
                )
              ) : (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-control bg-danger-base/10 text-danger-base border border-danger-base/20 text-caption font-bold">
                  <AlertCircle className="size-icon-sm" />
                  <span>{t('settings.plugins.sdkMissing')}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Plugin Dependencies Status */}
        {plugin &&
          (() => {
            const hasPluginDeps = Boolean(
              (plugin.manifest?.plugin_dependencies && plugin.manifest.plugin_dependencies.length > 0) ||
              (plugin.manifest?.type === 'pipeline' &&
                plugin.manifest?.pipeline?.steps &&
                plugin.manifest.pipeline.steps.length > 0),
            );
            if (!hasPluginDeps) return null;

            const depReport = resolvePluginDependencies(plugin, plugins);
            const isExpanded = Boolean(expandedDepIssues[setting.id]);

            return (
              <div className="mt-2 flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  {depReport.isValid ? (
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-control bg-status-success/10 text-status-success border border-status-success/20 text-caption font-bold">
                      <Check className="size-icon-sm" />
                      <span>{t('settings.plugins.depsOk')}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDepIssues((prev) => ({
                          ...prev,
                          [setting.id]: !prev[setting.id],
                        }))
                      }
                      className="flex items-center gap-1.5 px-2 py-0.5 rounded-row bg-status-warning/15 text-status-warning border border-status-warning/30 text-caption font-bold hover:bg-status-warning/20 transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="size-icon-sm" />
                      <span>{t('settings.plugins.depsIssues', { count: depReport.issues.length })}</span>
                      {isExpanded ? <ChevronUp className="size-icon-sm" /> : <ChevronDown className="size-icon-sm" />}
                    </button>
                  )}
                </div>

                {!depReport.isValid && isExpanded && (
                  <div className="p-2 rounded-control bg-surface-field border border-border-base text-caption space-y-1">
                    {depReport.issues.map((iss, i) => (
                      <div key={i} className="text-status-warning flex items-start gap-1">
                        <span className="text-caption leading-tight">•</span>
                        <span>{iss.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

        {/* Python Dependencies & Venv Setup */}
        {plugin &&
          (plugin.manifest?.type === 'python' || plugin.manifest?.type === 'python_library') &&
          (() => {
            const pythonDeps = plugin.manifest?.python_dependencies || [];
            if (pythonDeps.length === 0) return null;

            const pkgResults = packageCheck;
            const isChecking = isCheckingPackages;
            const missingPackages = pythonDeps.filter((d: any) => {
              const name = typeof d === 'string' ? d : d.name;
              return pkgResults[name] === false;
            });
            const hasMissing = missingPackages.length > 0;

            return (
              <div className="mt-2.5 pt-2.5 border-t border-border-base space-y-2">
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <span className="text-caption font-semibold text-text-muted flex items-center gap-1.5">
                    <Package className="size-icon-sm text-primary-text" />
                    {t('settings.plugins.pythonPackages', { count: pythonDeps.length })}
                  </span>
                  {hasMissing && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenVenvSetup(plugin)}
                      className="h-6 text-caption gap-1 text-primary-text border-primary-base/30 hover:bg-primary-base/10"
                    >
                      <Terminal className="size-icon-sm" />
                      {t('settings.plugins.setupVenv')}
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {pythonDeps.map((dep: any) => {
                    const name = typeof dep === 'string' ? dep : dep.name;
                    const ver = typeof dep === 'string' ? '' : dep.version;
                    const isInstalled = pkgResults[name];

                    return (
                      <span
                        key={name}
                        className={cn(
                          'flex items-center gap-1 px-2 py-0.5 rounded-control text-caption font-mono border',
                          isChecking
                            ? 'bg-surface-group text-text-muted border-border-group'
                            : isInstalled
                              ? 'bg-status-success/10 text-status-success border-status-success/20'
                              : 'bg-danger-base/10 text-danger-base border-danger-base/20 font-semibold',
                        )}
                      >
                        {isChecking ? (
                          <Loader2 className="size-icon-sm animate-spin text-text-muted" />
                        ) : isInstalled ? (
                          <Check className="size-icon-sm text-status-success" />
                        ) : (
                          <AlertTriangle className="size-icon-sm text-danger-base" />
                        )}
                        <span>
                          {name}
                          {ver ? `@${ver}` : ''}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })()}

        {!plugin && (
          <AlertBox variant="danger" title={t('settings.plugins.sourceNotFound')}>
            {t('settings.plugins.sourceNotFoundBody')}
          </AlertBox>
        )}
      </div>
    </div>
  );
}
