import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { PageSection } from '../common/PageSection';
import { PluginCard } from './PluginCard';
import { setPluginsEnabled } from '../../../utils/pluginRegistry';
import type { PluginInstance, PluginSetting } from '../../../types/store';

interface PluginSettingsSectionProps {
  title: string;
  icon: LucideIcon;
  emptyMessage: string;
  /** The plugins of this section, in display order. */
  settings: PluginSetting[];
  /** Every plugin setting (cards replace entries in the whole list). */
  pluginSettings: PluginSetting[];
  plugins: Record<string, PluginInstance>;
  globalPythonPath: string;
  bundledSdkVersion: string | null;
  packageCheckResults: Record<string, Record<string, boolean>>;
  isCheckingPackages: Record<string, boolean>;
  onOpenVenvSetup: (plugin: PluginInstance) => void;
  /** More buttons in the heading, after Enable All / Disable All. */
  extraActions?: React.ReactNode;
}

/** One kind of plugin (added by the user, or preinstalled) in the Plugins settings: count, bulk enable/disable, cards. */
export function PluginSettingsSection({
  title,
  icon,
  emptyMessage,
  settings,
  pluginSettings,
  plugins,
  globalPythonPath,
  bundledSdkVersion,
  packageCheckResults,
  isCheckingPackages,
  onOpenVenvSetup,
  extraActions,
}: PluginSettingsSectionProps) {
  const t = useT();
  const setPluginSettings = useAppStore((state) => state.setPluginSettings);
  const ids = settings.map((s) => s.id);
  const enabledCount = settings.filter((s) => s.enabled).length;

  const setAll = (enabled: boolean) => {
    const next = setPluginsEnabled(pluginSettings, ids, enabled);
    if (next !== pluginSettings) setPluginSettings(next);
  };

  return (
    <PageSection
      title={title}
      icon={icon}
      variant="plain"
      description={t('settings.plugins.sectionCount', { enabled: enabledCount, total: settings.length })}
      actions={
        <>
          <Button
            variant="ghost"
            size="sm"
            disabled={settings.length === 0 || enabledCount === settings.length}
            onClick={() => setAll(true)}
          >
            {t('settings.plugins.enableAll')}
          </Button>
          <Button variant="ghost" size="sm" disabled={enabledCount === 0} onClick={() => setAll(false)}>
            {t('settings.plugins.disableAll')}
          </Button>
          {extraActions}
        </>
      }
    >
      {settings.length === 0 ? (
        <EmptyState message={emptyMessage} />
      ) : (
        settings.map((setting, index) => (
          <PluginCard
            key={setting.id}
            setting={setting}
            plugin={plugins[setting.id]}
            canMoveUp={index > 0}
            canMoveDown={index < settings.length - 1}
            pluginSettings={pluginSettings}
            plugins={plugins}
            globalPythonPath={globalPythonPath}
            bundledSdkVersion={bundledSdkVersion}
            packageCheck={packageCheckResults[setting.id] || {}}
            isCheckingPackages={!!isCheckingPackages[setting.id]}
            onOpenVenvSetup={onOpenVenvSetup}
          />
        ))
      )}
    </PageSection>
  );
}
