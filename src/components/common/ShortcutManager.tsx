import { useEffect } from 'react';
import { useAppStore } from '../../stores/appStore';
import { confirmDiscardChanges } from '../../services/projectGuard';
import {
  confirmRemoveLayerItems,
  groupLayerItems,
  selectedLayerItemIds,
  ungroupLayerItems,
} from '../../services/layerCommands';
import {
  groupAnnotationItems,
  selectedAnnotationItemIds,
  ungroupAnnotationItems,
} from '../../services/annotationCommands';

import { copyAttributes, pasteAttributes } from '../../services/attributeCommands';
import { DEFAULT_UI_SCALE } from '../../utils/design/uiScale';
import { isBrowserCommandKey } from '../../utils/browserKeys';

/** `e.key` of the UI size shortcuts. `+` covers the numeric keypad and layouts where it needs Shift; `0` resets. */
const UI_SCALE_KEYS: Record<string, 1 | -1 | 0> = { '=': 1, '+': 1, '-': -1, '0': 0 };

/**
 * Global keyboard shortcuts. Reads the store when a key is pressed instead of subscribing to it,
 * so it never re-renders, and registers its listener once.
 */
export function ShortcutManager() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Keys the WebView would act on itself (reload, print, find, back, ...): never let it, wherever the focus is.
      // Not returned from: none of them is an app shortcut, but checking them first keeps that true if one becomes one.
      if (isBrowserCommandKey(e)) e.preventDefault();

      // UI size (Ctrl + = / - / 0). Checked first: resizing is harmless in a text field or a modal, and it also
      // keeps the WebView from zooming itself, which would scale the canvas too.
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const step = UI_SCALE_KEYS[e.key];
        if (step !== undefined) {
          e.preventDefault();
          const { stepUiScale, setUiScale } = useAppStore.getState();
          if (step === 0) setUiScale(DEFAULT_UI_SCALE);
          else stepUiScale(step);
          return;
        }
      }

      // Ignore shortcuts when user is typing in input fields (except Escape)
      if (
        (document.activeElement?.tagName === 'INPUT' ||
          document.activeElement?.tagName === 'TEXTAREA' ||
          (document.activeElement as HTMLElement)?.isContentEditable) &&
        e.key !== 'Escape'
      ) {
        return;
      }

      // Axis 1: モーダル表示中は Escape 以外のショートカットを遮断（裏の要素の誤操作・誤ペースト等を防止）
      const currentState = (useAppStore as any).getState?.() || {};
      const isModalActuallyOpen = (modal: string): boolean => {
        switch (modal) {
          case 'settings':
            return !!currentState.isSettingsModalOpen;
          case 'export':
            return !!currentState.isExportModalOpen;
          case 'import':
            return !!currentState.isImportModalOpen;
          case 'export_maps':
            return !!currentState.isExportMapsModalOpen;
          case 'shortcuts':
            return !!currentState.isShortcutsModalOpen;
          case 'welcome':
            return !!currentState.isWelcomeModalOpen;
          case 'plugin_data':
            return !!currentState.pluginDataModalState?.isOpen;
          case 'paste_attributes':
            return !!currentState.attributePasteDialog;
          default:
            return false;
        }
      };

      const isAnyModalOpen =
        (currentState.modalStack || []).some(isModalActuallyOpen) ||
        !!currentState.isSettingsModalOpen ||
        !!currentState.isExportModalOpen ||
        !!currentState.isImportModalOpen ||
        !!currentState.isExportMapsModalOpen ||
        !!currentState.isShortcutsModalOpen ||
        !!currentState.isWelcomeModalOpen ||
        !!currentState.pluginDataModalState?.isOpen ||
        !!currentState.attributePasteDialog;

      if (isAnyModalOpen && e.key !== 'Escape') {
        return;
      }

      // A blocking task (export, map load…) covers the app with its overlay until it ends. Its backend
      // work no longer freezes the main thread, so keys would otherwise act mid-task. Escape is ignored
      // too: it would close the dialog that started the task (as `Modal` itself refuses to).
      const hasBlockingTask = Object.values(currentState.activeLoadingTasks ?? {}).some(
        (task: any) => task.blocking !== false,
      );
      if (hasBlockingTask) {
        return;
      }

      const {
        selectedNodeIds = [],
        activeTool,
        removeNodes,
        selectAllNodes,
        setExportModalOpen,
        loadProject,
        saveProject,
        saveProjectAs,
        resetProject,
        undo,
        redo,
        selectedEditObjectId,
        activeCustomLayerId,
        removeEditObject,
        setSelectedEditObjectId,
        selectedAnnotationIds = [],
        removeAnnotationObjects,
        setActiveTool,
        showOccupancyHighlight,
        setShowOccupancyHighlight,
        handleGlobalEscape,
        copySelectedMapElements,
        cutSelectedMapElements,
        pasteMapElements,
        duplicateSelectedMapElements,
      } = useAppStore.getState();

      // While the inputs of a generator are edited, the generator stays selected as what is edited: the keys
      // that would delete, cut, duplicate or paste over the selection do nothing (STATE_MACHINE §3.1).
      const editsGeneratorInputs = currentState.appMode?.mode === 'generator_input_edit';

      // Basic Actions
      if ((e.key === 'Delete' || e.key === 'Backspace') && !editsGeneratorInputs) {
        if (selectedEditObjectId && activeCustomLayerId) {
          removeEditObject?.(activeCustomLayerId, selectedEditObjectId);
          if (setSelectedEditObjectId) setSelectedEditObjectId(null);
        } else if (selectedAnnotationIds.length > 0) {
          removeAnnotationObjects?.(selectedAnnotationIds);
        } else if (selectedNodeIds.length > 0) {
          removeNodes?.(selectedNodeIds);
        } else if (selectedLayerItemIds().length > 0) {
          void confirmRemoveLayerItems(selectedLayerItemIds());
        }
      }

      if (e.key === 'Escape') {
        handleGlobalEscape();
        return;
      }

      // Tool Selection
      if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) {
        setActiveTool('select');
      }
      if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey) {
        setActiveTool('add_point');
      }
      if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) {
        setActiveTool(activeTool === 'measure' ? 'select' : 'measure');
      }

      // Modifier-based Shortcuts
      // Ctrl+Alt+C / V: copy / paste attributes. Matched by the physical key, since Alt changes `e.key` on macOS.
      if ((e.ctrlKey || e.metaKey) && e.altKey && (e.code === 'KeyC' || e.code === 'KeyV')) {
        e.preventDefault();
        if (e.code === 'KeyC') copyAttributes();
        else if (!editsGeneratorInputs) void pasteAttributes();
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        switch (e.key.toLowerCase()) {
          case 'a':
            e.preventDefault();
            selectAllNodes();
            break;
          case 'e':
            e.preventDefault();
            setExportModalOpen(true);
            break;
          case 's':
            e.preventDefault();
            if (e.shiftKey) {
              saveProjectAs();
            } else {
              saveProject();
            }
            break;
          case 'o':
            e.preventDefault();
            void (async () => {
              const ok = await confirmDiscardChanges();
              if (ok) {
                await loadProject();
              }
            })();
            break;
          case 'n':
            e.preventDefault();
            void (async () => {
              const ok = await confirmDiscardChanges();
              if (ok) {
                resetProject();
              }
            })();
            break;
          case 'z':
            e.preventDefault();
            undo();
            break;
          case 'y':
            e.preventDefault();
            redo();
            break;
          case 'c':
            e.preventDefault();
            void copySelectedMapElements?.();
            break;
          case 'x':
            e.preventDefault();
            if (!editsGeneratorInputs) void cutSelectedMapElements?.();
            break;
          case 'v':
            e.preventDefault();
            if (!editsGeneratorInputs) void pasteMapElements?.({ asGroup: e.shiftKey });
            break;
          case 'd':
            e.preventDefault();
            if (!editsGeneratorInputs) duplicateSelectedMapElements?.();
            break;
          case 'g': {
            // Grouping follows what is selected: layers or annotations.
            const layerIds = selectedLayerItemIds();
            const annotationIds = selectedAnnotationItemIds();
            if (layerIds.length === 0 && annotationIds.length === 0) break;
            e.preventDefault();
            if (layerIds.length > 0) {
              if (e.shiftKey) ungroupLayerItems(layerIds);
              else groupLayerItems(layerIds);
            } else if (e.shiftKey) ungroupAnnotationItems(annotationIds);
            else groupAnnotationItems(annotationIds);
            break;
          }
          case 'h':
            e.preventDefault();
            setShowOccupancyHighlight(!showOccupancyHighlight);
            break;
        }
      }
    };

    // Ctrl + wheel (and the touchpad pinch, which arrives as one) would zoom the whole WebView, canvas included.
    // The canvas zooms on the wheel itself; the UI size has its own keys.
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };

    // Alt pressed and released alone opens the window menu on Windows, which then takes the next key. The app uses
    // Alt as a modifier (Alt+click snaps the measure tool), so keep the release to the page.
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('wheel', handleWheel);
    };
  }, []);

  return null;
}
