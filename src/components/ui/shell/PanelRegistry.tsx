import { ReactNode, ReactElement } from 'react';
import type { PanelTab } from '../../../types/ui';
import { CustomUiPanelTabDef } from '../../../types/customUi';
import { ObjectsPanel } from '../trees/ObjectsPanel';
import { WaypointTreePanel } from '../trees/WaypointTreePanel';
import { AnnotationTreePanel } from '../trees/AnnotationTreePanel';
import { PluginListPanel } from '../plugins/PluginListPanel';
import { LayerPanel } from '../layers/LayerPanel';
import { PropertiesPanel } from '../properties/PropertiesPanel';
import { PluginParamsPanel } from '../plugins/PluginParamsPanel';
import { CustomLayerInspector } from '../properties/CustomLayerInspector';
import { LayerSelectionInspector } from '../properties/LayerSelectionInspector';
import { AnnotationInspector } from '../properties/AnnotationInspector';
import { PipelineInspector } from '../properties/PipelineInspector';
import { PipelineMetadata } from '../../../types/pipeline';
import { WorkflowPanel } from '../workflow/WorkflowPanel';
import { CustomHtmlPanel } from './CustomHtmlPanel';
import { t as currentLanguageT, type Translate } from '../../../utils/i18n/translate';
import { Box, Puzzle, Layers, Settings2, ListOrdered, Globe, Code, Bookmark } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';

import { AppModeState } from '../../../types/mode';
import { ActiveSelection } from '../../../types/selection';

function resolveLucideIcon(name: string | undefined, defaultIcon: ReactNode): ReactNode {
  if (!name) return defaultIcon;
  const IconComponent = (LucideIcons as any)[name];
  if (IconComponent) {
    return <IconComponent className="size-icon-sm" />;
  }
  return defaultIcon;
}

export interface PipelineInspectorTarget {
  pipelineMetadata: PipelineMetadata;
  targetNodeId?: string;
  targetCustomLayerId?: string;
  targetAnnotationGroupId?: string;
}

export function resolveInspectorComponent(
  appMode?: AppModeState,
  selection?: ActiveSelection,
  activePlugin?: any,
  pipelineTarget?: PipelineInspectorTarget | null,
): ReactElement {
  // 0. Pipeline artifact selection takes highest priority to avoid intermediate inspectors mounting and executing conflicting side effects
  if (pipelineTarget?.pipelineMetadata) {
    return (
      <PipelineInspector
        pipelineMetadata={pipelineTarget.pipelineMetadata}
        targetNodeId={pipelineTarget.targetNodeId}
        targetCustomLayerId={pipelineTarget.targetCustomLayerId}
        targetAnnotationGroupId={pipelineTarget.targetAnnotationGroupId}
      />
    );
  }

  // 1. Selection-based inspector resolution takes priority when an object is actively selected
  if (selection?.type === 'layers' && selection.ids.length > 0) {
    return <LayerSelectionInspector ids={selection.ids} />;
  }

  if (selection?.type === 'annotations') {
    return <AnnotationInspector />;
  }

  if (selection?.type === 'nodes') {
    return <PropertiesPanel />;
  }

  // 2. Primary mode specific inspector requirements (matching docs/STATE_MACHINE.md §4.2)
  if (appMode?.mode === 'generator_add' || appMode?.mode === 'plugin_interaction') {
    if (activePlugin?.manifest?.category === 'map_layer_generator') {
      return <CustomLayerInspector />;
    }
    return <PluginParamsPanel />;
  }

  if (appMode?.mode === 'custom_layer_edit') {
    return <CustomLayerInspector />;
  }

  if (appMode?.mode === 'annotation_edit') {
    return <AnnotationInspector />;
  }

  // 3. Default to properties panel (selected waypoint nodes or project settings)
  return <PropertiesPanel />;
}

export function useInspectorPanelComponent() {
  const appMode = useAppStore((state) => state.appMode);
  const selection = useAppStore((state) => state.selection);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds) || [];
  const activeTool = useAppStore((state) => state.activeTool);
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const selectedAnnotationIds = useAppStore((state) => state.selectedAnnotationIds) || [];
  const plugins = useAppStore((state) => state.plugins) || {};
  const activePlugin = activePluginId ? plugins[activePluginId] : null;
  const customLayers = useAppStore((state) => state.customLayers) || [];
  const nodes = useAppStore((state) => state.nodes) || {};
  const annotationGroups = useAppStore((state) => state.annotationGroups) || {};
  const annotationObjects = useAppStore((state) => state.annotationObjects) || {};

  let effectiveSelection: ActiveSelection = selection || { type: 'none' };
  if (effectiveSelection.type === 'none') {
    if (selectedNodeIds.length > 0) {
      effectiveSelection = { type: 'nodes', ids: selectedNodeIds };
    } else if (activeCustomLayerId) {
      effectiveSelection = { type: 'layers', ids: [activeCustomLayerId], selectedObjectId: null };
    } else if (selectedAnnotationIds.length > 0) {
      effectiveSelection = { type: 'annotations', ids: selectedAnnotationIds };
    }
  }

  // Detect pipeline-bound artifact target
  let pipelineTarget: PipelineInspectorTarget | null = null;
  if (effectiveSelection.type === 'layers' && effectiveSelection.ids.length === 1) {
    const layer = customLayers.find((l) => l.id === effectiveSelection.ids[0]);
    if (layer?.pipeline_metadata) {
      pipelineTarget = {
        pipelineMetadata: layer.pipeline_metadata,
        targetCustomLayerId: layer.id,
      };
    }
  } else if (effectiveSelection.type === 'nodes' && effectiveSelection.ids.length === 1) {
    const node = nodes[effectiveSelection.ids[0]];
    if (node?.pipeline_metadata) {
      pipelineTarget = {
        pipelineMetadata: node.pipeline_metadata,
        targetNodeId: node.id,
      };
    }
  } else if (effectiveSelection.type === 'annotations' && effectiveSelection.ids.length === 1) {
    const obj = annotationObjects[effectiveSelection.ids[0]];
    const parentGroup = obj?.group_id ? annotationGroups[obj.group_id] : null;
    const targetGroup = annotationGroups[effectiveSelection.ids[0]];
    const metadata = targetGroup?.pipeline_metadata || obj?.pipeline_metadata || parentGroup?.pipeline_metadata;
    if (metadata) {
      pipelineTarget = {
        pipelineMetadata: metadata,
        targetAnnotationGroupId: targetGroup?.id || parentGroup?.id,
      };
    }
  }

  const effectiveMode: AppModeState =
    effectiveSelection.type === 'none' && activeTool === 'add_generator' && appMode?.mode !== 'generator_add'
      ? { mode: 'generator_add', pluginId: activePluginId || '' }
      : appMode || { mode: 'select' };

  return resolveInspectorComponent(effectiveMode, effectiveSelection, activePlugin, pipelineTarget);
}

/** Built-in titles come from `t` (a component passes `useT()`'s, so the tabs are re-resolved in a new language). */
export function resolveBuiltinPanelTab(
  id: string,
  customTitle?: string,
  customIcon?: string,
  inspectorComponent?: ReactNode,
  t: Translate = currentLanguageT,
): PanelTab | null {
  switch (id) {
    case 'waypoints':
      return {
        id: 'waypoints',
        title: customTitle || t('panel.waypoints'),
        icon: resolveLucideIcon(customIcon, <ListOrdered className="size-icon-sm" />),
        component: <WaypointTreePanel />,
      };
    case 'annotations':
      return {
        id: 'annotations',
        title: customTitle || t('panel.annotations'),
        icon: resolveLucideIcon(customIcon, <Bookmark className="size-icon-sm" />),
        component: <AnnotationTreePanel />,
      };
    case 'project':
      return {
        id: 'project',
        title: customTitle || t('panel.objects'),
        icon: resolveLucideIcon(customIcon, <Box className="size-icon-sm" />),
        component: <ObjectsPanel />,
      };
    case 'plugins':
      return {
        id: 'plugins',
        title: customTitle || t('panel.plugins'),
        icon: resolveLucideIcon(customIcon, <Puzzle className="size-icon-sm" />),
        component: <PluginListPanel />,
      };
    case 'layers':
      return {
        id: 'layers',
        title: customTitle || t('panel.layers'),
        icon: resolveLucideIcon(customIcon, <Layers className="size-icon-sm" />),
        component: <LayerPanel />,
      };
    case 'inspector':
      return {
        id: 'inspector',
        title: customTitle || t('panel.inspector'),
        icon: resolveLucideIcon(customIcon, <Settings2 className="size-icon-sm" />),
        component: inspectorComponent || <PropertiesPanel />,
      };
    default:
      return null;
  }
}

export function resolvePanelTabs(
  tabsDef: CustomUiPanelTabDef[] | undefined,
  fallbackTabs: PanelTab[],
  inspectorComponent?: ReactNode,
  t: Translate = currentLanguageT,
): PanelTab[] {
  if (!tabsDef || tabsDef.length === 0) {
    return fallbackTabs;
  }

  return tabsDef.map((tab) => {
    if (tab.type === 'builtin') {
      const builtinTab = resolveBuiltinPanelTab(tab.id, tab.title, tab.icon, inspectorComponent, t);
      if (builtinTab) {
        return builtinTab;
      }
      return {
        id: tab.id,
        title: tab.title || tab.id,
        icon: resolveLucideIcon(tab.icon, <Box className="size-icon-sm" />),
        component: <div className="p-4 text-label text-text-muted">{t('panel.unknown', { id: tab.id })}</div>,
      };
    }

    if (tab.type === 'workflow') {
      return {
        id: tab.id || 'workflow',
        title: tab.title || t('panel.workflow'),
        icon: resolveLucideIcon(tab.icon, <ListOrdered className="size-icon-sm" />),
        component: <WorkflowPanel />,
      };
    }

    if (tab.type === 'html_file' || tab.type === 'html_inline') {
      return {
        id: tab.id,
        title: tab.title || t('panel.custom'),
        icon: resolveLucideIcon(tab.icon, <Code className="size-icon-sm" />),
        component: <CustomHtmlPanel tabDef={tab} />,
      };
    }

    if (tab.type === 'url') {
      return {
        id: tab.id,
        title: tab.title || t('panel.web'),
        icon: resolveLucideIcon(tab.icon, <Globe className="size-icon-sm" />),
        component: <CustomHtmlPanel tabDef={tab} />,
      };
    }

    return {
      id: tab.id,
      title: tab.title || tab.id,
      icon: resolveLucideIcon(tab.icon, <Box className="size-icon-sm" />),
      component: <div className="p-4 text-label text-text-muted">{t('panel.unknownType', { type: tab.type })}</div>,
    };
  });
}
