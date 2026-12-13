import { useRef, useState, useMemo } from 'react';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useAppStore } from '../../../stores/appStore';
import { selectCanRedo, selectCanUndo } from '../../../stores/slices/historySlice';
import { AppAPI, DialogAPI, BackendAPI } from '../../../api';
import { notify, notifyError } from '../../../services/notify';
import { MousePointer2, Minus, Square, X, Check, FolderOpen } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { confirmDiscardChanges } from '../../../services/projectGuard';
import { extractProjectName } from '../../../utils/projectUtils';
import { Kbd } from '../common/Kbd';
import { DEFAULT_UI_SCALE, UI_SCALES, formatUiScale } from '../../../utils/design/uiScale';
import { useT } from '../../../hooks/useT';
import { translate, type MessageKey, type MessageParams } from '../../../utils/i18n/translate';
import {
  ATTRIBUTE_CARD_DENSITIES,
  ATTRIBUTE_CARD_TARGETS,
  type AttributeCardDensity,
  type AttributeCardTarget,
} from '../../../stores/slices/attributeCardSlice';

const ATTRIBUTE_CARD_TARGET_KEYS: Record<AttributeCardTarget, MessageKey> = {
  all: 'menu.view.cards.all',
  selected: 'menu.view.cards.selected',
  selected_hover: 'menu.view.cards.selectedHover',
};

const ATTRIBUTE_CARD_DENSITY_KEYS: Record<AttributeCardDensity, MessageKey> = {
  full: 'menu.view.cardDetail.full',
  minimized: 'menu.view.cardDetail.minimized',
  auto: 'menu.view.cardDetail.auto',
};

import * as LucideIcons from 'lucide-react';

type MenuOption = {
  id?: string;
  label: string;
  /**
   * The English label. A Custom UI hides items by label (`layout.topMenu.hiddenMenuLabels`), written in English
   * whatever the language shown.
   */
  englishLabel?: string;
  action?: () => void;
  shortcut?: string;
  divider?: boolean;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
};

/** A top-level menu. `id` is its English name, which `hiddenMenuLabels` matches. */
type MenuSection = { id: string; label: string; options: MenuOption[] };

const DIVIDER: MenuOption = { divider: true, label: '' };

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
  const t = useT();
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
        <img src={customUiConfig.brand.logoUrl} alt={t('common.logo')} className="w-4 h-4 object-contain" />
      ) : (
        <IconComponent className="size-icon-md text-primary-text rotate-45 transform fill-primary-base" />
      )}
      <span className="text-title @max-[52rem]:hidden">{brandName}</span>
    </div>
  );
}

function ProjectTitleBadge() {
  const t = useT();
  const currentProjectPath = useAppStore((state) => state.currentProjectPath);
  const isDirty = useAppStore((state) => state.isDirty);
  const projectName = extractProjectName(currentProjectPath, t('project.untitled'));

  return (
    <div
      className="flex min-w-0 max-w-full items-center gap-1.5 px-2.5 py-1 rounded-row text-label font-medium text-text-muted hover:text-text-base hover:bg-surface-hover transition-colors pointer-events-auto cursor-default select-none group"
      title={
        currentProjectPath
          ? isDirty
            ? t('project.pathDirty', { path: currentProjectPath })
            : currentProjectPath
          : t('project.unsaved')
      }
      data-tauri-drag-region
      data-testid="project-title-badge"
    >
      <FolderOpen className="size-icon-sm shrink-0 text-text-muted/70 group-hover:text-text-base transition-colors" />
      <span className="truncate text-text-base/90">{projectName}</span>
      {isDirty && (
        <span
          className="w-1.5 h-1.5 rounded-full bg-accent-anchor shrink-0"
          title={t('project.hasUnsavedChanges')}
          data-testid="dirty-indicator"
        />
      )}
    </div>
  );
}

function WindowControls({ onExit }: { onExit: () => void }) {
  const t = useT();
  return (
    <div className="flex items-center ml-auto">
      <button
        onClick={() => void AppAPI.minimizeWindow()}
        aria-label={t('window.minimize')}
        title={t('window.minimize')}
        className="p-1 hover:bg-surface-hover text-text-muted transition-colors rounded-row"
      >
        <Minus className="size-icon-md" />
      </button>
      <button
        onClick={() => void AppAPI.toggleMaximizeWindow()}
        aria-label={t('window.maximize')}
        title={t('window.maximize')}
        className="p-1 hover:bg-surface-hover text-text-muted transition-colors rounded-row mx-1"
      >
        <Square className="size-icon-sm" />
      </button>
      <button
        onClick={onExit}
        aria-label={t('window.close')}
        title={t('window.close')}
        className="p-1 hover:bg-danger-base hover:text-text-inverse text-text-muted transition-colors rounded-row"
      >
        <X className="size-icon-md" />
      </button>
    </div>
  );
}

import { PathRouterMenu } from './PathRouterMenu';

export function TopMenu() {
  const t = useT();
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
  const attributeCardTarget = useAppStore((state) => state.attributeCardTarget);
  const setAttributeCardTarget = useAppStore((state) => state.setAttributeCardTarget);
  const attributeCardDensity = useAppStore((state) => state.attributeCardDensity);
  const setAttributeCardDensity = useAppStore((state) => state.setAttributeCardDensity);
  const movedCardCount = useAppStore((state) => Object.keys(state.attributeCardOffsets).length);
  const resetAllAttributeCards = useAppStore((state) => state.resetAllAttributeCards);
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
  const canUndo = useAppStore(selectCanUndo);
  const canRedo = useAppStore(selectCanRedo);
  const selectedAnnotationIds = useAppStore((state) => state.selectedAnnotationIds);
  const copySelectedMapElements = useAppStore((state) => state.copySelectedMapElements);
  const cutSelectedMapElements = useAppStore((state) => state.cutSelectedMapElements);
  const pasteMapElements = useAppStore((state) => state.pasteMapElements);
  const duplicateSelectedMapElements = useAppStore((state) => state.duplicateSelectedMapElements);
  const hasSelection =
    (selectedNodeIds && selectedNodeIds.length > 0) || (selectedAnnotationIds && selectedAnnotationIds.length > 0);
  // The generator whose inputs are edited stays selected as what is edited: it is not cut, duplicated, deleted
  // or pasted over meanwhile (as with the keyboard shortcuts).
  const editsGeneratorInputs = useAppStore((state) => state.appMode.mode === 'generator_input_edit');
  const canChangeSelection = hasSelection && !editsGeneratorInputs;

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
      const confirmed = await DialogAPI.ask(t('exit.message'), {
        title: t('exit.title'),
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
        filters: [{ name: t('customUi.fileFilter'), extensions: ['json'] }],
      });
      if (selected && typeof selected === 'string') {
        const content = await BackendAPI.readTextFile(selected);
        const json = JSON.parse(content);
        useAppStore.getState().applyCustomUiConfig(json);
      }
    } catch (err) {
      console.error('Failed to load custom UI config file:', err);
      void notifyError(t('customUi.loadFailed'));
    }
  };

  const customUiConfig = useAppStore((state) => state.customUiConfig);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const toggleCustomUiMode = useAppStore((state) => state.toggleCustomUiMode);
  const customUiPresetType = useAppStore((state) => state.customUiPresetType);
  const switchToPresetCustomUi = useAppStore((state) => state.switchToPresetCustomUi);

  const menuSections = useMemo(() => {
    /** A menu item labelled by `key`, keeping its English label for Custom UI's `hiddenMenuLabels`. */
    const item = (
      key: MessageKey,
      rest: Omit<MenuOption, 'label' | 'englishLabel'>,
      params?: MessageParams,
    ): MenuOption => ({ ...rest, label: t(key, params), englishLabel: translate('en', key, params) });
    const section = (id: string, key: MessageKey, options: MenuOption[]): MenuSection => ({
      id,
      label: t(key),
      options,
    });
    const aboutName =
      isCustomUiMode && customUiConfig?.brand?.about?.title ? customUiConfig.brand.about.title : 'Waypoint Tool';

    const sections: MenuSection[] = [
      section('File', 'menu.file', [
        item('menu.file.welcome', {
          id: 'file_welcome',
          action: () => {
            setIsInitialLaunch(false);
            setWelcomeModalOpen(true);
          },
        }),
        DIVIDER,
        item('menu.file.new', { id: 'file_new', action: handleNewProject, shortcut: 'Ctrl+N' }),
        item('menu.file.open', { id: 'file_open', action: handleOpenProject, shortcut: 'Ctrl+O' }),
        item('menu.file.save', { id: 'file_save', action: saveProject, shortcut: 'Ctrl+S' }),
        item('menu.file.saveAs', { id: 'file_save_as', action: saveProjectAs, shortcut: 'Ctrl+Shift+S' }),
        DIVIDER,
        item('menu.file.import', {
          id: 'file_import_waypoints',
          action: () => setImportModalOpen(true),
          shortcut: 'Ctrl+I',
        }),
        item('menu.file.export', {
          id: 'file_export_waypoints',
          action: () => setExportModalOpen(true),
          shortcut: 'Ctrl+E',
        }),
        item('menu.file.exportMaps', { id: 'file_export_maps', action: () => setExportMapsModalOpen(true) }),
        DIVIDER,
        item('menu.file.settings', {
          id: 'file_settings',
          action: () => setSettingsModalOpen(true, 'general'),
          shortcut: 'Ctrl+,',
        }),
        DIVIDER,
        item('menu.file.exit', { id: 'file_exit', action: handleExit, danger: true, shortcut: 'Alt+F4' }),
      ]),
      section('Edit', 'menu.edit', [
        item('menu.edit.undo', { id: 'edit_undo', action: undo, shortcut: 'Ctrl+Z', disabled: !canUndo }),
        item('menu.edit.redo', { id: 'edit_redo', action: redo, shortcut: 'Ctrl+Y', disabled: !canRedo }),
        DIVIDER,
        item('menu.edit.cut', {
          id: 'edit_cut',
          action: () => void cutSelectedMapElements(),
          shortcut: 'Ctrl+X',
          disabled: !canChangeSelection,
        }),
        item('menu.edit.copy', {
          id: 'edit_copy',
          action: () => void copySelectedMapElements(),
          shortcut: 'Ctrl+C',
          disabled: !hasSelection,
        }),
        item('menu.edit.paste', {
          id: 'edit_paste',
          action: () => void pasteMapElements({ asGroup: false }),
          shortcut: 'Ctrl+V',
          disabled: editsGeneratorInputs,
        }),
        item('menu.edit.pasteAsGroup', {
          id: 'edit_paste_as_group',
          action: () => void pasteMapElements({ asGroup: true }),
          shortcut: 'Ctrl+Shift+V',
          disabled: editsGeneratorInputs,
        }),
        item('menu.edit.duplicate', {
          id: 'edit_duplicate',
          action: () => duplicateSelectedMapElements(),
          shortcut: 'Ctrl+D',
          disabled: !canChangeSelection,
        }),
        DIVIDER,
        item('menu.edit.selectAll', { id: 'edit_select_all', action: selectAllNodes, shortcut: 'Ctrl+A' }),
        item('menu.edit.deselectAll', {
          id: 'edit_deselect_all',
          action: () => useAppStore.getState().setSelection({ type: 'none' }),
        }),
        DIVIDER,
        item('menu.edit.deleteSelected', {
          id: 'edit_delete_selected',
          action: () => {
            if (selectedNodeIds.length > 0) {
              removeNodes(selectedNodeIds);
            } else if (selectedAnnotationIds.length > 0) {
              removeAnnotationObjects(selectedAnnotationIds);
            }
          },
          shortcut: 'Del / Backspace',
          disabled: !canChangeSelection,
        }),
      ]),
      section('View', 'menu.view', [
        item('menu.view.properties', {
          id: 'view_show_properties',
          checked: showProperties,
          action: () => setShowProperties(!showProperties),
        }),
        ...ATTRIBUTE_CARD_TARGETS.map((target) =>
          item(ATTRIBUTE_CARD_TARGET_KEYS[target], {
            id: `view_attribute_cards_${target}`,
            checked: attributeCardTarget === target,
            disabled: !showProperties,
            action: () => setAttributeCardTarget(target),
          }),
        ),
        ...ATTRIBUTE_CARD_DENSITIES.map((density) =>
          item(ATTRIBUTE_CARD_DENSITY_KEYS[density], {
            id: `view_attribute_card_density_${density}`,
            checked: attributeCardDensity === density,
            disabled: !showProperties,
            action: () => setAttributeCardDensity(density),
          }),
        ),
        movedCardCount > 0
          ? item(
              'menu.view.resetCardPositionsCount',
              { id: 'view_reset_attribute_cards', action: resetAllAttributeCards },
              { count: movedCardCount },
            )
          : item('menu.view.resetCardPositions', { id: 'view_reset_attribute_cards', disabled: true }),
        DIVIDER,
        item('menu.view.paths', { id: 'view_show_paths', checked: showPaths, action: () => setShowPaths(!showPaths) }),
        item('menu.view.grid', { id: 'view_show_grid', checked: showGrid, action: () => setShowGrid(!showGrid) }),
        item('menu.view.footprints', {
          id: 'view_show_footprints',
          checked: showFootprints,
          action: () => setShowFootprints(!showFootprints),
        }),
        item('menu.view.occupancy', {
          id: 'view_show_occupancy',
          checked: showOccupancyHighlight,
          action: () => setShowOccupancyHighlight(!showOccupancyHighlight),
          shortcut: 'Ctrl+H',
        }),
        item('menu.view.conditionalStyles', {
          id: 'view_conditional_styles',
          checked: conditionalStylesEnabled,
          action: () => setConditionalStylesEnabled(!conditionalStylesEnabled),
        }),
        item('menu.view.snap', {
          id: 'view_snap_waypoint',
          checked: enableSnapping,
          action: () => setEnableSnapping(!enableSnapping),
        }),
        item('menu.view.highlightExcluded', {
          id: 'view_highlight_excluded_waypoints',
          checked: highlightExcludedWaypoints,
          action: () => setHighlightExcludedWaypoints(!highlightExcludedWaypoints),
        }),
        item('menu.view.allowSelectingSuppressed', {
          id: 'view_allow_selecting_suppressed',
          checked: allowSelectingSuppressed,
          action: () => setAllowSelectingSuppressed(!allowSelectingSuppressed),
        }),
        item('menu.view.fit', {
          id: 'view_fit_to_map',
          action: triggerFitToMaps,
          shortcut: t('menu.view.fitShortcut'),
        }),
        DIVIDER,
        item('menu.view.leftPanel', {
          id: 'view_show_left_panel',
          checked: isLeftPanelOpen,
          action: () => setLeftPanelOpen(!isLeftPanelOpen),
        }),
        item('menu.view.rightPanel', {
          id: 'view_show_right_panel',
          checked: isRightPanelOpen,
          action: () => setRightPanelOpen(!isRightPanelOpen),
        }),
        DIVIDER,
        item('menu.view.uiLarger', {
          id: 'view_ui_larger',
          action: () => stepUiScale(1),
          shortcut: 'Ctrl+=',
          disabled: uiScale >= UI_SCALES[UI_SCALES.length - 1],
        }),
        item('menu.view.uiSmaller', {
          id: 'view_ui_smaller',
          action: () => stepUiScale(-1),
          shortcut: 'Ctrl+-',
          disabled: uiScale <= UI_SCALES[0],
        }),
        item(
          'menu.view.uiReset',
          {
            id: 'view_ui_reset',
            action: () => setUiScale(DEFAULT_UI_SCALE),
            shortcut: 'Ctrl+0',
            disabled: uiScale === DEFAULT_UI_SCALE,
          },
          { scale: formatUiScale(uiScale) },
        ),
        DIVIDER,
        item('menu.view.resetLayout', { id: 'view_reset_layout', action: resetWindowLayout }),
      ]),
      section('Help', 'menu.help', [
        item('menu.help.shortcuts', { id: 'help_shortcuts', action: () => setShortcutsModalOpen(true) }),
        item('menu.help.devtools', { id: 'help_devtools', action: () => void AppAPI.openDevtools() }),
        DIVIDER,
        ...(isCustomUiMode
          ? [
              item('menu.help.customUiOn', {
                id: 'help_custom_ui_toggle',
                checked: true,
                action: () => toggleCustomUiMode(),
              }),
              item('menu.help.loadCustomUi', { id: 'help_load_custom_ui', action: handleLoadCustomUiConfigFile }),
            ]
          : [
              ...(customUiConfig
                ? [
                    item('menu.help.customUiOff', {
                      id: 'help_custom_ui_toggle',
                      checked: false,
                      action: () => toggleCustomUiMode(),
                    }),
                  ]
                : customUiPresetType
                  ? [
                      item(
                        'menu.help.customUiPreset',
                        { id: 'help_custom_ui_preset', action: () => switchToPresetCustomUi() },
                        { preset: customUiPresetType },
                      ),
                    ]
                  : []),
              item('menu.help.loadCustomUi', { id: 'help_load_custom_ui', action: handleLoadCustomUiConfigFile }),
            ]),
        DIVIDER,
        item(
          'menu.help.about',
          {
            id: 'help_about',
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
          { name: aboutName },
        ),
      ]),
    ];

    if (!isCustomUiMode || !customUiConfig?.layout?.topMenu) {
      return sections;
    }

    const hiddenIds = customUiConfig.layout.topMenu.hiddenItemIds || [];
    const hiddenLabels = customUiConfig.layout.topMenu.hiddenMenuLabels || [];

    return sections
      .filter((section) => !hiddenLabels.includes(section.id))
      .map((section) => {
        const filteredOptions = section.options
          .filter((opt) => {
            if (!opt.id) return true;
            if (hiddenIds.includes(opt.id)) return false;
            if (opt.englishLabel && hiddenLabels.includes(opt.englishLabel)) return false;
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
    t,
    canUndo,
    canRedo,
    editsGeneratorInputs,
    selectedNodeIds,
    showProperties,
    attributeCardTarget,
    setAttributeCardTarget,
    attributeCardDensity,
    setAttributeCardDensity,
    movedCardCount,
    resetAllAttributeCards,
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
              key={section.id}
              label={section.label}
              options={section.options}
              isOpen={activeMenu === section.id}
              onClick={() => toggleMenu(section.id)}
              onClose={closeMenu}
              onMouseEnter={() => handleMouseEnter(section.id)}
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
