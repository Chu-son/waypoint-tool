import { useRef, useState, useMemo } from 'react';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useAppStore } from '../../../stores/appStore';
import { AppAPI, DialogAPI, BackendAPI } from '../../../api';
import { notify, notifyError } from '../../../services/notify';
import { MousePointer2, Minus, Square, X, Check, FolderOpen } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { confirmDiscardChanges } from '../../../services/projectGuard';
import { extractProjectName } from '../../../utils/projectUtils';
import { Kbd } from '../common/Kbd';
import { DEFAULT_UI_SCALE, UI_SCALES, formatUiScale } from '../../../utils/design/uiScale';

import * as LucideIcons from 'lucide-react';

type MenuOption = {
  id?: string;
  label: string;
  action?: () => void;
  shortcut?: string;
  divider?: boolean;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
};

function DropdownMenu({
  label,
  options,
  isOpen,
  onClick,
  onClose,
  onMouseEnter,
}: {
  label: string;
  options: MenuOption[];
  isOpen: boolean;
  onClick: () => void;
  onClose: () => void;
  onMouseEnter: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  useClickOutside(menuRef, onClose, isOpen);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        className={cn(
          'px-3 py-1.5 text-body font-medium transition-colors rounded-control',
          isOpen
            ? 'bg-surface-hover text-text-base shadow-inner'
            : 'text-text-muted hover:bg-surface-hover hover:text-text-base',
        )}
      >
        {label}
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1 min-w-56 bg-surface-raised border border-border-strong shadow-modal rounded-group py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-100">
          {options.map((opt, i) =>
            opt.divider ? (
              <div key={i} className="h-px bg-border-base/50 my-1 mx-2" />
            ) : (
              <button
                key={opt.id || i}
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  opt.action?.();
                  onClose();
                }}
                className={cn(
                  'w-[calc(100%-0.5rem)] mx-1 text-left px-2.5 py-1.5 text-body flex justify-between items-center transition-colors group rounded-control',
                  opt.disabled
                    ? 'text-text-muted/40 cursor-not-allowed hover:bg-transparent hover:text-text-muted/40'
                    : opt.danger
                      ? 'text-danger-base hover:bg-danger-base/10'
                      : 'text-text-muted hover:bg-surface-hover hover:text-text-base',
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {opt.checked !== undefined ? (
                    opt.checked ? (
                      <Check className="size-icon-sm text-primary-text shrink-0" />
                    ) : (
                      <span className="w-3.5 shrink-0" />
                    )
                  ) : null}
                  <span className="truncate text-text-base">{opt.label}</span>
                </div>
                {opt.shortcut && <Kbd className="text-caption ml-3 shrink-0">{opt.shortcut}</Kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

function AppBrand() {
  const getEffectiveBrandName = useAppStore((state) => state.getEffectiveBrandName);
  const customUiConfig = useAppStore((state) => state.customUiConfig);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);

  const brandName = typeof getEffectiveBrandName === 'function' ? getEffectiveBrandName() : 'Waypoint Tool';

  // Dynamic Lucide icon resolution
  let IconComponent: any = MousePointer2;
  if (isCustomUiMode && customUiConfig?.brand?.icon) {
    const iconKey = customUiConfig.brand.icon as keyof typeof LucideIcons;
    if (LucideIcons[iconKey]) {
      IconComponent = LucideIcons[iconKey];
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-2 whitespace-nowrap text-text-base font-bold tracking-wide pointer-events-none">
      {isCustomUiMode && customUiConfig?.brand?.logoUrl ? (
        <img src={customUiConfig.brand.logoUrl} alt="Logo" className="w-4 h-4 object-contain" />
      ) : (
        <IconComponent className="size-icon-md text-primary-text rotate-45 transform fill-primary-base" />
      )}
      <span className="text-title @max-[52rem]:hidden">{brandName}</span>
    </div>
  );
}

function ProjectTitleBadge() {
  const currentProjectPath = useAppStore((state) => state.currentProjectPath);
  const isDirty = useAppStore((state) => state.isDirty);
  const projectName = extractProjectName(currentProjectPath);

  return (
    <div
      className="flex min-w-0 max-w-full items-center gap-1.5 px-2.5 py-1 rounded-row text-label font-medium text-text-muted hover:text-text-base hover:bg-surface-hover transition-colors pointer-events-auto cursor-default select-none group"
      title={
        currentProjectPath ? `${currentProjectPath}${isDirty ? ' (未保存の変更あり)' : ''}` : '未保存のプロジェクト'
      }
      data-tauri-drag-region
      data-testid="project-title-badge"
    >
      <FolderOpen className="size-icon-sm shrink-0 text-text-muted/70 group-hover:text-text-base transition-colors" />
      <span className="truncate text-text-base/90">{projectName}</span>
      {isDirty && (
        <span
          className="w-1.5 h-1.5 rounded-full bg-accent-anchor shrink-0"
          title="未保存の変更があります"
          data-testid="dirty-indicator"
        />
      )}
    </div>
  );
}

function WindowControls({ onExit }: { onExit: () => void }) {
  return (
    <div className="flex items-center ml-auto">
      <button
        onClick={() => void AppAPI.minimizeWindow()}
        className="p-1 hover:bg-surface-hover text-text-muted transition-colors rounded-row"
      >
        <Minus className="size-icon-md" />
      </button>
      <button
        onClick={() => void AppAPI.toggleMaximizeWindow()}
        className="p-1 hover:bg-surface-hover text-text-muted transition-colors rounded-row mx-1"
      >
        <Square className="size-icon-sm" />
      </button>
      <button
        onClick={onExit}
        className="p-1 hover:bg-danger-base hover:text-text-inverse text-text-muted transition-colors rounded-row"
      >
        <X className="size-icon-md" />
      </button>
    </div>
  );
}

import { PathRouterMenu } from './PathRouterMenu';

export function TopMenu() {
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const removeNodes = useAppStore((state) => state.removeNodes);
  const removeAnnotationObjects = useAppStore((state) => state.removeAnnotationObjects);

  const showPaths = useAppStore((state) => state.showPaths);
  const showGrid = useAppStore((state) => state.showGrid);
  const showFootprints = useAppStore((state) => state.showFootprints);
  const enableSnapping = useAppStore((state) => state.enableSnapping);
  const highlightExcludedWaypoints = useAppStore((state) => state.highlightExcludedWaypoints);
  const setHighlightExcludedWaypoints = useAppStore((state) => state.setHighlightExcludedWaypoints);
  const allowSelectingSuppressed = useAppStore((state) => state.allowSelectingSuppressed);
  const setAllowSelectingSuppressed = useAppStore((state) => state.setAllowSelectingSuppressed);

  const showOccupancyHighlight = useAppStore((state) => state.showOccupancyHighlight);
  const setShowOccupancyHighlight = useAppStore((state) => state.setShowOccupancyHighlight);
  const conditionalStylesEnabled = useAppStore((state) => state.conditionalStylesEnabled);
  const setConditionalStylesEnabled = useAppStore((state) => state.setConditionalStylesEnabled);

  const setShowPaths = (v: boolean) => useAppStore.setState({ showPaths: v });
  const setShowGrid = (v: boolean) => useAppStore.setState({ showGrid: v });
  const setShowFootprints = (v: boolean) => useAppStore.setState({ showFootprints: v });
  const setEnableSnapping = (v: boolean) => useAppStore.setState({ enableSnapping: v });

  const setSettingsModalOpen = useAppStore((state) => state.setSettingsModalOpen);
  const setExportModalOpen = useAppStore((state) => state.setExportModalOpen);
  const setImportModalOpen = useAppStore((state) => state.setImportModalOpen);
  const setExportMapsModalOpen = useAppStore((state) => state.setExportMapsModalOpen);
  const setShortcutsModalOpen = useAppStore((state) => state.setShortcutsModalOpen);
  const setWelcomeModalOpen = useAppStore((state) => state.setWelcomeModalOpen);
  const setIsInitialLaunch = useAppStore((state) => state.setIsInitialLaunch);
  const selectAllNodes = useAppStore((state) => state.selectAllNodes);
  const isLeftPanelOpen = useAppStore((state) => state.isLeftPanelOpen);
  const isRightPanelOpen = useAppStore((state) => state.isRightPanelOpen);
  const setLeftPanelOpen = useAppStore((state) => state.setLeftPanelOpen);
  const setRightPanelOpen = useAppStore((state) => state.setRightPanelOpen);
  const showProperties = useAppStore((state) => state.showProperties);
  const setShowProperties = useAppStore((state) => state.setShowProperties);
  const resetWindowLayout = useAppStore((state) => state.resetWindowLayout);
  const uiScale = useAppStore((state) => state.uiScale);
  const stepUiScale = useAppStore((state) => state.stepUiScale);
  const setUiScale = useAppStore((state) => state.setUiScale);
  const triggerFitToMaps = useAppStore((state) => state.triggerFitToMaps);
  const loadProject = useAppStore((state) => state.loadProject);
  const saveProject = useAppStore((state) => state.saveProject);
  const saveProjectAs = useAppStore((state) => state.saveProjectAs);
  const undo = useAppStore((state) => state.undo);
  const redo = useAppStore((state) => state.redo);
  const canUndo = useAppStore((state) => state.historyPast.length > 0);
  const canRedo = useAppStore((state) => state.historyFuture.length > 0);
  const selectedAnnotationIds = useAppStore((state) => state.selectedAnnotationIds);
  const copySelectedMapElements = useAppStore((state) => state.copySelectedMapElements);
  const cutSelectedMapElements = useAppStore((state) => state.cutSelectedMapElements);
  const pasteMapElements = useAppStore((state) => state.pasteMapElements);
  const duplicateSelectedMapElements = useAppStore((state) => state.duplicateSelectedMapElements);
  const hasSelection =
    (selectedNodeIds && selectedNodeIds.length > 0) || (selectedAnnotationIds && selectedAnnotationIds.length > 0);

  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  const toggleMenu = (menuName: string) => {
    setActiveMenu((prev) => (prev === menuName ? null : menuName));
  };

  const closeMenu = () => setActiveMenu(null);
  const handleMouseEnter = (menuName: string) => {
    if (activeMenu && activeMenu !== menuName) {
      setActiveMenu(menuName);
    }
  };

  const handleNewProject = async () => {
    const ok = await confirmDiscardChanges();
    if (!ok) return;
    useAppStore.getState().resetProject();
  };

  const handleOpenProject = async () => {
    const ok = await confirmDiscardChanges();
    if (!ok) return;
    await loadProject();
  };

  const handleExit = async () => {
    if (useAppStore.getState().isDirty) {
      const confirmed = await DialogAPI.ask('未保存の変更があります。保存せずに終了してもよろしいですか？', {
        title: '終了の確認',
        kind: 'warning',
      });
      if (!confirmed) return;
    }
    useAppStore.getState().setIsDirty(false);
    void AppAPI.forceExit();
  };

  const handleLoadCustomUiConfigFile = async () => {
    try {
      const selected = await DialogAPI.open({
        filters: [{ name: 'Custom UI Config (*.json)', extensions: ['json'] }],
      });
      if (selected && typeof selected === 'string') {
        const content = await BackendAPI.readTextFile(selected);
        const json = JSON.parse(content);
        useAppStore.getState().applyCustomUiConfig(json);
      }
    } catch (err) {
      console.error('Failed to load custom UI config file:', err);
      void notifyError('Custom UI 設定ファイルの読み込みに失敗しました。');
    }
  };

  const customUiConfig = useAppStore((state) => state.customUiConfig);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const toggleCustomUiMode = useAppStore((state) => state.toggleCustomUiMode);
  const customUiPresetType = useAppStore((state) => state.customUiPresetType);
  const switchToPresetCustomUi = useAppStore((state) => state.switchToPresetCustomUi);

  const menuSections = useMemo(() => {
    const sections: { label: string; options: MenuOption[] }[] = [
      {
        label: 'File',
        options: [
          {
            id: 'file_welcome',
            label: 'Welcome Screen...',
            action: () => {
              setIsInitialLaunch(false);
              setWelcomeModalOpen(true);
            },
          },
          { divider: true, label: '' },
          { id: 'file_new', label: 'New Project...', action: handleNewProject, shortcut: 'Ctrl+N' },
          { id: 'file_open', label: 'Open Project...', action: handleOpenProject, shortcut: 'Ctrl+O' },
          { id: 'file_save', label: 'Save Project', action: saveProject, shortcut: 'Ctrl+S' },
          { id: 'file_save_as', label: 'Save Project As...', action: saveProjectAs, shortcut: 'Ctrl+Shift+S' },
          { divider: true, label: '' },
          {
            id: 'file_import_waypoints',
            label: 'Import...',
            action: () => setImportModalOpen(true),
            shortcut: 'Ctrl+I',
          },
          {
            id: 'file_export_waypoints',
            label: 'Export Project / Waypoints...',
            action: () => setExportModalOpen(true),
            shortcut: 'Ctrl+E',
          },
          {
            id: 'file_export_maps',
            label: 'Export Maps & Custom Layers...',
            action: () => setExportMapsModalOpen(true),
          },
          { divider: true, label: '' },
          {
            id: 'file_settings',
            label: 'Settings...',
            action: () => setSettingsModalOpen(true, 'general'),
            shortcut: 'Ctrl+,',
          },
          { divider: true, label: '' },
          { id: 'file_exit', label: 'Exit', action: handleExit, danger: true, shortcut: 'Alt+F4' },
        ],
      },
      {
        label: 'Edit',
        options: [
          { id: 'edit_undo', label: 'Undo', action: undo, shortcut: 'Ctrl+Z', disabled: !canUndo },
          { id: 'edit_redo', label: 'Redo', action: redo, shortcut: 'Ctrl+Y', disabled: !canRedo },
          { divider: true, label: '' },
          {
            id: 'edit_cut',
            label: 'Cut',
            action: () => void cutSelectedMapElements(),
            shortcut: 'Ctrl+X',
            disabled: !hasSelection,
          },
          {
            id: 'edit_copy',
            label: 'Copy',
            action: () => void copySelectedMapElements(),
            shortcut: 'Ctrl+C',
            disabled: !hasSelection,
          },
          {
            id: 'edit_paste',
            label: 'Paste',
            action: () => void pasteMapElements({ asGroup: false }),
            shortcut: 'Ctrl+V',
          },
          {
            id: 'edit_paste_as_group',
            label: 'Paste as Group',
            action: () => void pasteMapElements({ asGroup: true }),
            shortcut: 'Ctrl+Shift+V',
          },
          {
            id: 'edit_duplicate',
            label: 'Duplicate',
            action: () => duplicateSelectedMapElements(),
            shortcut: 'Ctrl+D',
            disabled: !hasSelection,
          },
          { divider: true, label: '' },
          { id: 'edit_select_all', label: 'Select All', action: selectAllNodes, shortcut: 'Ctrl+A' },
          {
            id: 'edit_deselect_all',
            label: 'Deselect All',
            action: () => useAppStore.getState().setSelection({ type: 'none' }),
          },
          { divider: true, label: '' },
          {
            id: 'edit_delete_selected',
            label: 'Delete Selected',
            action: () => {
              if (selectedNodeIds.length > 0) {
                removeNodes(selectedNodeIds);
              } else if (selectedAnnotationIds.length > 0) {
                removeAnnotationObjects(selectedAnnotationIds);
              }
            },
            shortcut: 'Del / Backspace',
            disabled: !hasSelection,
          },
        ],
      },
      {
        label: 'View',
        options: [
          {
            id: 'view_show_properties',
            label: 'Show Properties',
            checked: showProperties,
            action: () => setShowProperties(!showProperties),
          },
          { divider: true, label: '' },
          { id: 'view_show_paths', label: 'Show Paths', checked: showPaths, action: () => setShowPaths(!showPaths) },
          { id: 'view_show_grid', label: 'Show Grid (Axes)', checked: showGrid, action: () => setShowGrid(!showGrid) },
          {
            id: 'view_show_footprints',
            label: 'Show Robot Footprints',
            checked: showFootprints,
            action: () => setShowFootprints(!showFootprints),
          },
          {
            id: 'view_show_occupancy',
            label: 'Show Occupancy Highlight',
            checked: showOccupancyHighlight,
            action: () => setShowOccupancyHighlight(!showOccupancyHighlight),
            shortcut: 'Ctrl+H',
          },
          {
            id: 'view_conditional_styles',
            label: 'Show Conditional Styles',
            checked: conditionalStylesEnabled,
            action: () => setConditionalStylesEnabled(!conditionalStylesEnabled),
          },
          {
            id: 'view_snap_waypoint',
            label: 'Snap to Previous Waypoint',
            checked: enableSnapping,
            action: () => setEnableSnapping(!enableSnapping),
          },
          {
            id: 'view_highlight_excluded_waypoints',
            label: 'Highlight Suppressed / Hidden Waypoints',
            checked: highlightExcludedWaypoints,
            action: () => setHighlightExcludedWaypoints(!highlightExcludedWaypoints),
          },
          {
            id: 'view_allow_selecting_suppressed',
            label: 'Allow Selecting Suppressed Waypoints',
            checked: allowSelectingSuppressed,
            action: () => setAllowSelectingSuppressed(!allowSelectingSuppressed),
          },
          { id: 'view_fit_to_map', label: 'Fit to Map', action: triggerFitToMaps, shortcut: 'Mid D-Click' },
          { divider: true, label: '' },
          {
            id: 'view_show_left_panel',
            label: 'Show Left Panel',
            checked: isLeftPanelOpen,
            action: () => setLeftPanelOpen(!isLeftPanelOpen),
          },
          {
            id: 'view_show_right_panel',
            label: 'Show Right Panel',
            checked: isRightPanelOpen,
            action: () => setRightPanelOpen(!isRightPanelOpen),
          },
          { divider: true, label: '' },
          {
            id: 'view_ui_larger',
            label: 'Larger UI Size',
            action: () => stepUiScale(1),
            shortcut: 'Ctrl+=',
            disabled: uiScale >= UI_SCALES[UI_SCALES.length - 1],
          },
          {
            id: 'view_ui_smaller',
            label: 'Smaller UI Size',
            action: () => stepUiScale(-1),
            shortcut: 'Ctrl+-',
            disabled: uiScale <= UI_SCALES[0],
          },
          {
            id: 'view_ui_reset',
            label: `Reset UI Size (now ${formatUiScale(uiScale)})`,
            action: () => setUiScale(DEFAULT_UI_SCALE),
            shortcut: 'Ctrl+0',
            disabled: uiScale === DEFAULT_UI_SCALE,
          },
          { divider: true, label: '' },
          { id: 'view_reset_layout', label: 'Reset Window Layout', action: resetWindowLayout },
        ],
      },
      {
        label: 'Help',
        options: [
          { id: 'help_shortcuts', label: 'Keyboard Shortcuts', action: () => setShortcutsModalOpen(true) },
          { id: 'help_devtools', label: 'Developer Tools', action: () => void AppAPI.openDevtools() },
          { divider: true, label: '' },
          ...(isCustomUiMode
            ? [
                {
                  id: 'help_custom_ui_toggle',
                  label: 'Custom UI Mode (Switch to Standard)',
                  checked: true,
                  action: () => toggleCustomUiMode(),
                },
                {
                  id: 'help_load_custom_ui',
                  label: 'Load Custom UI Config...',
                  action: handleLoadCustomUiConfigFile,
                },
              ]
            : [
                ...(customUiConfig
                  ? [
                      {
                        id: 'help_custom_ui_toggle',
                        label: 'Standard Mode (Switch to Custom UI)',
                        checked: false,
                        action: () => toggleCustomUiMode(),
                      },
                    ]
                  : customUiPresetType
                    ? [
                        {
                          id: 'help_custom_ui_preset',
                          label: `Switch to Custom UI (${customUiPresetType})`,
                          action: () => switchToPresetCustomUi(),
                        },
                      ]
                    : []),
                {
                  id: 'help_load_custom_ui',
                  label: 'Load Custom UI Config...',
                  action: handleLoadCustomUiConfigFile,
                },
              ]),
          { divider: true, label: '' },
          {
            id: 'help_about',
            label:
              isCustomUiMode && customUiConfig?.brand?.about?.title
                ? `About ${customUiConfig.brand.about.title}`
                : 'About Waypoint Tool',
            action: async () => {
              const version = await AppAPI.getVersion();
              if (isCustomUiMode && customUiConfig?.brand?.about) {
                const about = customUiConfig.brand.about;
                void notify(
                  `${about.title || 'Custom UI Tool'} ${about.version || `v${version}`}\n\n${about.description || ''}\n${about.company || ''}`,
                );
              } else {
                void notify(`Waypoint Tool v${version}`);
              }
            },
          },
        ],
      },
    ];

    if (!isCustomUiMode || !customUiConfig?.layout?.topMenu) {
      return sections;
    }

    const hiddenIds = customUiConfig.layout.topMenu.hiddenItemIds || [];
    const hiddenLabels = customUiConfig.layout.topMenu.hiddenMenuLabels || [];

    return sections
      .filter((section) => !hiddenLabels.includes(section.label))
      .map((section) => {
        const filteredOptions = section.options
          .filter((opt) => {
            if (!opt.id) return true;
            if (hiddenIds.includes(opt.id)) return false;
            if (hiddenLabels.includes(opt.label)) return false;
            return true;
          })
          .filter((opt, i, arr) => {
            if (!opt.divider) return true;
            if (i === 0 || i === arr.length - 1) return false;
            return !arr[i - 1]?.divider;
          });

        return {
          ...section,
          options: filteredOptions,
        };
      })
      .filter((section) => section.options.length > 0);
  }, [
    canUndo,
    canRedo,
    selectedNodeIds,
    showProperties,
    showPaths,
    showGrid,
    showFootprints,
    enableSnapping,
    isLeftPanelOpen,
    isRightPanelOpen,
    customUiConfig,
    isCustomUiMode,
    customUiPresetType,
    toggleCustomUiMode,
    switchToPresetCustomUi,
    undo,
    redo,
    selectAllNodes,
    removeNodes,
    removeAnnotationObjects,
    selectedAnnotationIds,
    setShowProperties,
    setShowPaths,
    setShowGrid,
    setShowFootprints,
    setEnableSnapping,
    triggerFitToMaps,
    setLeftPanelOpen,
    setRightPanelOpen,
    resetWindowLayout,
    setShortcutsModalOpen,
    setIsInitialLaunch,
    setWelcomeModalOpen,
    handleNewProject,
    handleOpenProject,
    saveProject,
    saveProjectAs,
    setExportModalOpen,
    setImportModalOpen,
    setExportMapsModalOpen,
    setSettingsModalOpen,
    handleExit,
    uiScale,
    stepUiScale,
    setUiScale,
  ]);

  return (
    <div
      className="@container h-9 bg-surface-base border-b border-border-base grid grid-cols-[minmax(min-content,1fr)_minmax(0,max-content)_minmax(min-content,1fr)] items-center px-4 shrink-0 text-text-muted z-50 relative select-none shadow-sm gap-2"
      data-tauri-drag-region
    >
      {/* Three columns: the sides never get narrower than their content and share the rest equally, so the project
          name sits in the middle while there is room, moves aside when the menus need more than half the bar, and
          shrinks first when the bar is tight — the window controls always stay on screen. In a narrow bar (the
          threshold is in rem, so it follows the UI size) the brand name and the route label give way to their icons. */}
      <div className="flex items-center gap-3 sm:gap-6" data-tauri-drag-region>
        <AppBrand />

        <div className="flex gap-0.5 sm:gap-1 items-center shrink-0">
          {menuSections.map((section) => (
            <DropdownMenu
              key={section.label}
              label={section.label}
              options={section.options}
              isOpen={activeMenu === section.label}
              onClick={() => toggleMenu(section.label)}
              onClose={closeMenu}
              onMouseEnter={() => handleMouseEnter(section.label)}
            />
          ))}
        </div>

        <div className="h-4 w-px bg-border-base/50 shrink-0 hidden sm:block" />

        <div className="shrink-0">
          <PathRouterMenu />
        </div>
      </div>

      <ProjectTitleBadge />

      <div className="flex justify-end ml-2" data-tauri-drag-region>
        <WindowControls onExit={handleExit} />
      </div>
    </div>
  );
}
