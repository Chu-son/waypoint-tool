import { useState } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import {
  Settings,
  Puzzle,
  Sparkles,
  Map,
  PenTool,
  Wand2,
  Image as ImageIcon,
  ExternalLink,
  Route,
  Tag,
  Workflow,
  AlertTriangle,
} from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { cn } from '../../../utils/cn';
import { resolvePluginDependencies } from '../../../utils/dependencyResolver';

type FilterCategory = 'all' | 'waypoints' | 'custom_layer' | 'annotations' | 'path_calculator' | 'pipelines';

function PluginIcon({ iconStr, className }: { iconStr: string; className?: string }) {
  const t = useT();
  if (iconStr.startsWith('data:image/')) {
    return <img src={iconStr} alt={t('plugin.list.iconAlt')} className={cn('object-contain', className)} />;
  }

  switch (iconStr) {
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Map':
      return <Map className={className} />;
    case 'PenTool':
      return <PenTool className={className} />;
    case 'Wand2':
      return <Wand2 className={className} />;
    case 'ImageIcon':
      return <ImageIcon className={className} />;
    case 'Route':
      return <Route className={className} />;
    case 'Tag':
      return <Tag className={className} />;
    case 'Workflow':
      return <Workflow className={className} />;
    default:
      return <Puzzle className={className} />;
  }
}

function PluginCard({
  plugin,
  iconStr,
  isActive,
  allPlugins,
  onSelect,
  onOpenDetails,
}: {
  plugin: any;
  iconStr: string;
  isActive: boolean;
  allPlugins: Record<string, any>;
  onSelect: () => void;
  onOpenDetails: () => void;
}) {
  const t = useT();
  const isPipeline = plugin.manifest.type === 'pipeline';
  const primaryOutput = isPipeline
    ? 'pipeline'
    : plugin.manifest.primary_output ||
      (plugin.manifest.category === 'map_layer_generator'
        ? 'custom_layer'
        : plugin.manifest.category === 'path_calculator'
          ? 'path_calculator'
          : 'waypoints');

  const hasDependencies = Boolean(
    (plugin.manifest?.plugin_dependencies && plugin.manifest.plugin_dependencies.length > 0) ||
    (isPipeline && plugin.manifest?.pipeline?.steps && plugin.manifest.pipeline.steps.length > 0),
  );
  const depReport = hasDependencies ? resolvePluginDependencies(plugin, allPlugins) : null;
  const hasDepIssues = depReport ? !depReport.isValid : false;

  return (
    <div
      className={cn(
        'group flex items-center gap-3 p-2 rounded-group border transition-all cursor-pointer',
        isActive
          ? 'bg-primary-base/20 border-primary-base shadow-lg shadow-primary-base/10'
          : 'bg-surface-group border-border-group hover:border-border-base hover:bg-surface-hover',
      )}
      onClick={onSelect}
    >
      <div
        className={cn(
          'p-2 rounded-group shrink-0',
          isActive ? 'bg-primary-base text-text-inverse' : 'bg-surface-hover text-text-muted',
        )}
      >
        <PluginIcon iconStr={iconStr} className="size-icon-lg" />
      </div>

      <div className="flex-1 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <span className={cn('text-label font-bold truncate', isActive ? 'text-primary-text' : 'text-text-base')}>
            {plugin.manifest.name}
          </span>
          <div className="flex items-center gap-1">
            {hasDepIssues && (
              <span
                className="flex items-center gap-0.5 text-caption px-1 py-0.2 rounded-control bg-status-warning/15 text-status-warning border border-status-warning/30 font-medium"
                title={depReport?.issues.map((i) => i.message).join('\n')}
              >
                <AlertTriangle className="size-icon-sm" />
                <span>{t('plugin.list.issue')}</span>
              </span>
            )}
            <span
              className={cn(
                'text-caption px-1.5 py-0.2 rounded-control font-mono border',
                isPipeline
                  ? 'bg-primary-base/15 text-primary-text border-primary-base/30 font-semibold'
                  : 'bg-surface-hover text-text-muted border-border-base',
              )}
            >
              {primaryOutput}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails();
              }}
              className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-text-base transition-all p-0.5"
              title={t('plugin.list.details')}
            >
              <ExternalLink className="size-icon-sm" />
            </button>
          </div>
        </div>
        {plugin.manifest.description && (
          <p className="text-caption text-text-muted/70 truncate mt-0.5">{plugin.manifest.description}</p>
        )}
      </div>
    </div>
  );
}

export function PluginListPanel() {
  const t = useT();
  const plugins = useAppStore((state) => state.plugins) || {};
  const rawPluginSettings = useAppStore((state) => state.pluginSettings);
  const pluginSettings = Array.isArray(rawPluginSettings) ? rawPluginSettings : [];
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const setActivePlugin = useAppStore((state) => state.setActivePlugin);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const activeTool = useAppStore((state) => state.activeTool);
  const setSettingsModalOpen = useAppStore((state) => state.setSettingsModalOpen);
  const selectNodes = useAppStore((state) => state.selectNodes);
  const activateTab = useAppStore((state) => state.activateTab);
  const setActivePathCalculatorPluginId = useAppStore((state) => state.setActivePathCalculatorPluginId);

  const [filterCategory, setFilterCategory] = useState<FilterCategory>('all');

  const allEnabledPlugins = (pluginSettings || [])
    .filter((s) => s.enabled)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((s) => (plugins || {})[s.id])
    .filter((p) => p && p.manifest);

  const filteredPlugins = allEnabledPlugins.filter((p) => {
    const isPipeline = p.manifest.type === 'pipeline';
    if (filterCategory === 'all') return true;
    if (filterCategory === 'pipelines') return isPipeline;
    if (isPipeline) return false;
    const po =
      p.manifest.primary_output ||
      (p.manifest.category === 'map_layer_generator'
        ? 'custom_layer'
        : p.manifest.category === 'path_calculator'
          ? 'path_calculator'
          : 'waypoints');
    return po === filterCategory;
  });

  const getPluginIconStr = (pluginId: string) => {
    const setting = pluginSettings.find((s) => s.id === pluginId);
    const p = plugins[pluginId];
    const manifestIcon = p?.manifest?.icon;
    if (setting?.icon) return setting.icon;
    if (manifestIcon) return manifestIcon;
    if (p?.manifest?.type === 'pipeline') return 'Workflow';
    return 'Puzzle';
  };

  const handleSelectPlugin = (plugin: any) => {
    const po =
      plugin.manifest.primary_output ||
      (plugin.manifest.category === 'map_layer_generator'
        ? 'custom_layer'
        : plugin.manifest.category === 'path_calculator'
          ? 'path_calculator'
          : 'waypoints');

    if (po === 'path_calculator') {
      setActivePathCalculatorPluginId(plugin.id);
    } else {
      selectNodes([]);
      setActivePlugin(plugin.id);
      setActiveTool('add_generator');
      activateTab('inspector');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto w-full flex flex-col">
      <div className="p-3 shrink-0 border-b border-border-base flex justify-between items-center bg-surface-group-head">
        <span className="text-label font-semibold text-text-muted">{t('plugin.list.available')}</span>
        <button
          onClick={() => setSettingsModalOpen(true, 'plugins')}
          className="text-text-muted hover:text-text-base transition-colors"
          title={t('plugin.list.openSettings')}
        >
          <Settings className="size-icon-sm" />
        </button>
      </div>

      {/* Category Tabs */}
      <div className="p-2 border-b border-border-base flex items-center gap-1 overflow-x-auto">
        {(
          [
            { id: 'all', label: t('plugin.list.tab.all') },
            { id: 'waypoints', label: t('plugin.list.tab.waypoints') },
            { id: 'custom_layer', label: t('plugin.list.tab.layers') },
            { id: 'annotations', label: t('plugin.list.tab.annotations') },
            { id: 'path_calculator', label: t('plugin.list.tab.path') },
            { id: 'pipelines', label: t('plugin.list.tab.pipelines'), icon: Workflow },
          ] as const
        ).map((tab) => {
          const Icon = 'icon' in tab ? tab.icon : undefined;
          return (
            <button
              key={tab.id}
              onClick={() => setFilterCategory(tab.id)}
              className={cn(
                'px-2 py-1 rounded-control text-caption font-semibold whitespace-nowrap transition-colors flex items-center gap-1',
                filterCategory === tab.id
                  ? 'bg-primary-base text-text-inverse shadow-xs'
                  : 'bg-surface-group text-text-muted hover:text-text-base hover:bg-surface-hover',
              )}
            >
              {Icon && <Icon className="size-icon-sm shrink-0" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 p-2 space-y-1">
        {filteredPlugins.length === 0 ? (
          <EmptyState message={t('plugin.list.empty')} />
        ) : (
          filteredPlugins.map((plugin) => {
            const isActive = activePluginId === plugin.id && activeTool === 'add_generator';
            return (
              <PluginCard
                key={plugin.id}
                plugin={plugin}
                iconStr={getPluginIconStr(plugin.id)}
                isActive={isActive}
                allPlugins={plugins}
                onSelect={() => handleSelectPlugin(plugin)}
                onOpenDetails={() => setSettingsModalOpen(true, 'plugins')}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
