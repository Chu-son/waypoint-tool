import { MousePointer2, Hand, FileInput, FileOutput, Settings, Crop, Ruler } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Panel } from '../common/Panel';
import { Button } from '../common/Button';
import { FieldLabel } from '../common/FieldLabel';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';

function ToolIconButton({
  isActive,
  title,
  onClick,
  children,
}: {
  isActive?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      onClick={onClick}
      title={title}
      variant={isActive ? 'primary' : 'icon'}
      size="icon"
      className={cn(
        'rounded-control transition-colors flex-shrink-0',
        isActive ? 'bg-primary-base text-text-inverse border-primary-base shadow-xs' : 'hover:border-border-focus/60',
      )}
    >
      {children}
    </Button>
  );
}

export function ToolPanel() {
  const setSettingsModalOpen = useAppStore((state) => state.setSettingsModalOpen);
  const setExportModalOpen = useAppStore((state) => state.setExportModalOpen);
  const setImportModalOpen = useAppStore((state) => state.setImportModalOpen);

  const activeTool = useAppStore((state) => state.activeTool);
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const setActivePlugin = useAppStore((state) => state.setActivePlugin);

  const customUiConfig = useAppStore((state) => state.customUiConfig);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);

  const handleExportWaypointsClick = () => {
    setExportModalOpen(true);
  };

  const handleImportClick = () => {
    setImportModalOpen(true);
  };

  const t = useT();
  const importTitle = t('tools.import');
  const exportTitle = t('menu.file.export');

  const allTools = [
    { id: 'select', icon: Hand, label: t('tools.select') },
    { id: 'add_point', icon: MousePointer2, label: t('tools.addWaypoint') },
    { id: 'measure', icon: Ruler, label: t('tools.measure') },
    { id: 'add_export_region', icon: Crop, label: t('tools.addExportRegion') },
  ] as const;

  const toolPanelConfig = isCustomUiMode ? customUiConfig?.layout?.toolPanel : undefined;
  const visibleTools = toolPanelConfig?.visibleTools
    ? allTools.filter((t) => toolPanelConfig.visibleTools!.includes(t.id as any))
    : allTools;

  const allowImport = toolPanelConfig?.allowImport !== false;
  const allowExport = toolPanelConfig?.allowExport !== false;
  const allowSettings = toolPanelConfig?.allowSettings !== false;
  const hasBottomActions = allowImport || allowExport || allowSettings;

  return (
    // Scrolls when the tools are taller than the window (large UI size, short window), so Settings stays reachable.
    <Panel className="w-12 flex flex-col items-center py-3 px-1 gap-2 z-10 transition-all duration-200 relative border-r border-border-base shrink-0 select-none min-h-0 overflow-y-auto no-scrollbar">
      <FieldLabel className="mb-0.5 text-caption tracking-wider uppercase">{t('tools.heading')}</FieldLabel>

      {visibleTools.map((tool) => {
        const Icon = tool.icon;
        const isActive = activeTool === tool.id && !activePluginId;

        return (
          <ToolIconButton
            key={tool.id}
            title={tool.label}
            isActive={isActive}
            onClick={() => {
              setActiveTool(tool.id as any);
              setActivePlugin(null);
            }}
          >
            <Icon className="size-icon-md" />
          </ToolIconButton>
        );
      })}

      {hasBottomActions && (
        <div className="mt-auto mb-2 border-t border-border-base pt-2 flex flex-col items-center w-full gap-2 shrink-0">
          {allowImport && (
            <Button
              onClick={handleImportClick}
              title={importTitle}
              aria-label={importTitle}
              variant="icon"
              size="icon"
              className="rounded-control"
            >
              <FileInput className="size-icon-md text-text-muted hover:text-text-base transition-colors" />
            </Button>
          )}

          {allowExport && (
            <Button
              onClick={handleExportWaypointsClick}
              title={exportTitle}
              aria-label={exportTitle}
              variant="icon"
              size="icon"
              className="rounded-control"
            >
              <FileOutput className="size-icon-md text-text-muted hover:text-text-base transition-colors" />
            </Button>
          )}

          {allowSettings && (
            <Button
              onClick={() => setSettingsModalOpen(true, 'general')}
              title={t('tools.settings')}
              variant="icon"
              size="icon"
              className="rounded-control mt-1"
            >
              <Settings className="size-icon-md text-text-muted hover:text-text-base transition-colors" />
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}
