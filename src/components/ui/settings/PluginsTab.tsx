import { useState, useEffect } from 'react';
import { Plus, RefreshCw, Puzzle, FolderOpen, PackageCheck, RotateCcw } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { Button } from '../common/Button';
import { TabSectionHeader } from './TabSectionHeader';
import { SettingsPage } from './SettingsPage';
import { AlertBox } from '../common/AlertBox';
import { PluginSettingsSection } from './PluginSettingsSection';
import { VenvSetupModal } from './VenvSetupModal';
import { BackendAPI, DialogAPI } from '../../../api';
import { resetPreinstalledEnabled } from '../../../utils/pluginRegistry';
import { PluginInstance } from '../../../types/store';
import { notify } from '../../../services/notify';
import { resolvePythonPath } from '../../../utils/pythonPath';
import { importPluginFolders, scaffoldNewPlugin } from '../../../services/pluginImport';

interface PluginsTabProps {
  bundledSdkVersion: string | null;
  globalPythonPath: string;
}

export function PluginsTab({ bundledSdkVersion, globalPythonPath }: PluginsTabProps) {
  const t = useT();
  const plugins = useAppStore((state) => state.plugins) || {};
  const rawPluginSettings = useAppStore((state) => state.pluginSettings);
  const pluginSettings = Array.isArray(rawPluginSettings) ? rawPluginSettings : [];
  const setPluginSettings = useAppStore((state) => state.setPluginSettings);
  const lastDirectory = useAppStore((state) => state.lastDirectory);

  const [venvModalPlugin, setVenvModalPlugin] = useState<PluginInstance | null>(null);
  const [packageCheckResults, setPackageCheckResults] = useState<Record<string, Record<string, boolean>>>({});
  const [isCheckingPackages, setIsCheckingPackages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    Object.values(plugins).forEach(async (p) => {
      if (
        (p?.manifest?.type === 'python' || p?.manifest?.type === 'python_library') &&
        p.manifest.python_dependencies &&
        p.manifest.python_dependencies.length > 0
      ) {
        const pkgNames = p.manifest.python_dependencies.map((d: any) => (typeof d === 'string' ? d : d.name));
        const pythonPath = resolvePythonPath(p, pluginSettings, globalPythonPath);

        setIsCheckingPackages((prev) => ({ ...prev, [p.id]: true }));
        try {
          const res = await BackendAPI.checkPythonPackages(pythonPath, pkgNames);
          setPackageCheckResults((prev) => ({ ...prev, [p.id]: res }));
        } catch (err) {
          console.warn(`checkPythonPackages error for ${p.id}:`, err);
        } finally {
          setIsCheckingPackages((prev) => ({ ...prev, [p.id]: false }));
        }
      }
    });
  }, [plugins, pluginSettings, globalPythonPath]);

  const sortedSettings = [...pluginSettings].sort((a, b) => a.order - b.order);
  const sectionProps = {
    pluginSettings,
    plugins,
    globalPythonPath,
    bundledSdkVersion,
    packageCheckResults,
    isCheckingPackages,
    onOpenVenvSetup: setVenvModalPlugin,
  };

  return (
    <SettingsPage
      header={
        <TabSectionHeader
          title={t('settings.plugins.title')}
          subtitle={t('settings.plugins.subtitle')}
          icon={Puzzle}
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  try {
                    const reloadPlugins = useAppStore.getState().reloadPlugins;
                    await reloadPlugins();
                  } catch (err) {
                    void notify(t('settings.plugins.reloadFailed', { error: String(err) }));
                  }
                }}
                className="text-text-muted hover:text-text-base border-border-base"
              >
                <RefreshCw className="size-icon-sm mr-1" /> {t('settings.plugins.reloadAll')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => importPluginFolders(lastDirectory)}>
                <Plus className="size-icon-sm mr-1" /> {t('settings.plugins.addFolder')}
              </Button>
              <Button variant="primary" size="sm" onClick={() => scaffoldNewPlugin(lastDirectory)}>
                <Plus className="size-icon-sm mr-1" /> {t('settings.plugins.createNew')}
              </Button>
            </>
          }
        />
      }
    >
      {/* Missing Plugins Cleanup Banner */}
      {(() => {
        const missingCount = pluginSettings.filter((s) => !plugins[s.id]).length;
        if (missingCount > 0) {
          return (
            <AlertBox
              variant="danger"
              title={t('settings.plugins.missingTitle')}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const confirmed = await DialogAPI.ask(
                      t('settings.plugins.missingConfirm', { count: missingCount }),
                      { title: t('settings.plugins.missingConfirmTitle'), kind: 'warning' },
                    );
                    if (confirmed) {
                      const nextSettings = pluginSettings.filter((s) => !!plugins[s.id]);
                      setPluginSettings(nextSettings);
                    }
                  }}
                  className="bg-danger-base/10 hover:bg-danger-base/20 border-danger-base/20 text-danger-base hover:text-danger-base"
                >
                  {t('settings.plugins.missingCleanup')}
                </Button>
              }
            >
              {t(missingCount === 1 ? 'settings.plugins.missingOne' : 'settings.plugins.missingMany', {
                count: missingCount,
              })}
            </AlertBox>
          );
        }
        return null;
      })()}

      <div className="space-y-6">
        <PluginSettingsSection
          {...sectionProps}
          title={t('settings.plugins.sectionUser')}
          icon={FolderOpen}
          emptyMessage={t('settings.plugins.emptyUser')}
          settings={sortedSettings.filter((s) => !s.isBuiltin)}
        />
        <PluginSettingsSection
          {...sectionProps}
          title={t('settings.plugins.sectionPreinstalled')}
          icon={PackageCheck}
          emptyMessage={t('settings.plugins.emptyPreinstalled')}
          settings={sortedSettings.filter((s) => s.isBuiltin)}
          extraActions={
            <Button
              variant="ghost"
              size="sm"
              title={t('settings.plugins.resetDefaultsHint')}
              disabled={resetPreinstalledEnabled(pluginSettings, plugins) === pluginSettings}
              onClick={async () => {
                const confirmed = await DialogAPI.ask(t('settings.plugins.resetDefaultsConfirm'), {
                  title: t('settings.plugins.resetDefaults'),
                  kind: 'warning',
                });
                if (!confirmed) return;
                // Read again: the settings may have changed while the dialog was open.
                const { pluginSettings: current, plugins: currentPlugins } = useAppStore.getState();
                const next = resetPreinstalledEnabled(current, currentPlugins);
                if (next !== current) setPluginSettings(next);
              }}
            >
              <RotateCcw className="size-icon-sm mr-1" /> {t('settings.plugins.resetDefaults')}
            </Button>
          }
        />
      </div>

      {venvModalPlugin && (
        <VenvSetupModal
          isOpen={true}
          onClose={() => setVenvModalPlugin(null)}
          plugin={venvModalPlugin}
          globalPythonPath={globalPythonPath}
          onComplete={async (venvPythonPath) => {
            const p = venvModalPlugin;
            const names = (p.manifest.python_dependencies || []).map((d: any) => (typeof d === 'string' ? d : d.name));
            try {
              const res = await BackendAPI.checkPythonPackages(venvPythonPath, names);
              setPackageCheckResults((prev) => ({ ...prev, [p.id]: res }));
            } catch (err) {
              console.warn(err);
            }
          }}
        />
      )}
    </SettingsPage>
  );
}
