import { ManualLayerTools } from './ManualLayerTools';
import { useState, useEffect, useRef } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { DialogAPI } from '../../../api';
import { PluginInstance } from '../../../types/store';
import { Button } from '../common/Button';
import { Label } from '../common/Label';
import { Select } from '../common/Select';
import { Input } from '../common/Input';
import { Slider } from '../common/Slider';
import { Checkbox } from '../common/Checkbox';
import { AlertBox } from '../common/AlertBox';
import { PluginPropertyEditor } from '../plugins/PluginPropertyEditor';
import { PluginInputEditor } from '../plugins/PluginInputEditor';
import { PipelineInspector } from './PipelineInspector';
import { Play, RefreshCcw, Sparkles, X, Trash2, Pencil, Bookmark } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { BLEND_MODE_OPTIONS } from '../../../utils/blendModes';
import type { MapBlendMode } from '../../../types/store';
import { InternalPropertiesSection } from './InternalPropertiesSection';
import { InspectorGroup } from './InspectorGroup';
import { useT } from '../../../hooks/useT';
import { isPluginRunCancelled } from '../../../services/pluginRunCancelled';
import { notify } from '../../../services/notify';

export function CustomLayerInspector() {
  const t = useT();
  const customLayers = useAppStore((state) => state.customLayers) || [];
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const setActiveCustomLayerId = useAppStore((state) => state.setActiveCustomLayerId);
  const updateCustomLayer = useAppStore((state) => state.updateCustomLayer);
  const removeCustomLayer = useAppStore((state) => state.removeCustomLayer);

  const plugins = useAppStore((state) => state.plugins) || {};
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData) || {};
  const updatePluginInteractionData = useAppStore((state) => state.updatePluginInteractionData);
  const clearPluginInteractionData = useAppStore((state) => state.clearPluginInteractionData);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const setActivePlugin = useAppStore((state) => state.setActivePlugin);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const setPluginActiveProperties = useAppStore((state) => state.setPluginActiveProperties);
  const runWithLoading = useAppStore((state) => state.runWithLoading);

  // Map Edit States
  const isMapEditMode = useAppStore((state) => state.isMapEditMode);
  const setMapEditMode = useAppStore((state) => state.setMapEditMode);

  const existingLayer = customLayers.find((l) => l.id === activeCustomLayerId);
  const isNewPluginLayer = !existingLayer || activeCustomLayerId === 'new';

  const layerPlugins = Object.values(plugins).filter(
    (p) => p && p.manifest && p.manifest.category === 'map_layer_generator',
  );

  const [selectedPluginId, setSelectedPluginId] = useState<string>(() => {
    if (existingLayer && existingLayer.type === 'plugin') return existingLayer.plugin_id;
    if (activePluginId && plugins[activePluginId]?.manifest.category === 'map_layer_generator') {
      return activePluginId;
    }
    return layerPlugins[0]?.id || '';
  });

  const [params, setParams] = useState<Record<string, any>>({});
  // The appearance chosen for a layer that does not exist yet; an existing layer shows the store's values,
  // so that undo is reflected here.
  const [draftName, setDraftName] = useState<string>('');
  const [draftOpacity, setDraftOpacity] = useState<number>(1.0);
  const [draftBlendMode, setDraftBlendMode] = useState<MapBlendMode>('overwrite');
  const [draftIsReference, setDraftIsReference] = useState<boolean>(false);
  const layerName = existingLayer ? existingLayer.name : draftName;
  const layerOpacity = existingLayer ? (existingLayer.opacity ?? 1.0) : draftOpacity;
  const blendMode = existingLayer ? existingLayer.blend_mode || 'overwrite' : draftBlendMode;
  const isReference = existingLayer ? !!existingLayer.is_reference : draftIsReference;
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const activePlugin: PluginInstance | undefined = plugins[selectedPluginId];

  // Initialize state on active layer change
  useEffect(() => {
    if (existingLayer?.pipeline_metadata) {
      return; // Skip side effects for pipeline-bound layers; PipelineInspector handles its own lifecycle
    }

    if (existingLayer) {
      if (existingLayer.type === 'plugin') {
        setSelectedPluginId(existingLayer.plugin_id);
        setActivePlugin(existingLayer.plugin_id);
        setParams({ ...existingLayer.params });

        clearPluginInteractionData();
        if (existingLayer.interaction_data) {
          Object.entries(existingLayer.interaction_data).forEach(([key, val]) => {
            updatePluginInteractionData(key, val);
          });
        }
      } else {
        // Manual layer: マップ編集モード開始直後の呼び出しで isMapEditMode/activeCustomLayerId をリセットしないよう回避
        if (!isMapEditMode) {
          setActiveTool('select');
        }
      }
    } else {
      // New plugin layer creation
      const pluginIdToUse =
        activePluginId && plugins[activePluginId]?.manifest.category === 'map_layer_generator'
          ? activePluginId
          : layerPlugins[0]?.id || '';

      setSelectedPluginId(pluginIdToUse);
      setActivePlugin(pluginIdToUse);
      setActiveTool('add_generator');
      setDraftName(plugins[pluginIdToUse]?.manifest.name || 'Generated Layer');
      setDraftOpacity(0.7);
      setDraftBlendMode('overwrite');
      setDraftIsReference(false);

      if (pluginIdToUse && plugins[pluginIdToUse]) {
        const initialParams: Record<string, any> = {};
        plugins[pluginIdToUse].manifest.properties?.forEach((prop) => {
          if (prop.name) initialParams[prop.name] = prop.default ?? '';
        });
        setParams(initialParams);
      } else {
        setParams({});
      }
      clearPluginInteractionData();
    }
    setErrorInfo(null);
  }, [activeCustomLayerId, isMapEditMode]);

  // Sync active properties to store for canvas interaction hints
  useEffect(() => {
    if (existingLayer?.pipeline_metadata) return;
    if (activePlugin && setPluginActiveProperties && (isNewPluginLayer || existingLayer?.type === 'plugin')) {
      setPluginActiveProperties(params);
    }
  }, [
    params,
    activePlugin,
    setPluginActiveProperties,
    isNewPluginLayer,
    existingLayer?.type,
    existingLayer?.pipeline_metadata,
  ]);

  const handlePluginChange = (pluginId: string) => {
    setSelectedPluginId(pluginId);
    setActivePlugin(pluginId);
    const p = plugins[pluginId];
    if (p) {
      const initialParams: Record<string, any> = {};
      p.manifest.properties?.forEach((prop) => {
        if (prop.name) initialParams[prop.name] = prop.default ?? '';
      });
      setParams(initialParams);
      if (isNewPluginLayer) {
        setDraftName(p.manifest.name);
      }
    }
    clearPluginInteractionData();
    setErrorInfo(null);
  };

  const handleExecutePlugin = async () => {
    if (!activePlugin) return;

    setIsExecuting(true);
    setErrorInfo(null);

    try {
      await runWithLoading(
        {
          message: t('inspector.customLayer.generating'),
          detail: activePlugin.manifest.name || activePlugin.id,
          blocking: true,
        },
        async () => {
          const filteredInteractionData: Record<string, any> = {};
          activePlugin.manifest.inputs?.forEach((inp) => {
            const key = inp.name || inp.id;
            if (key && pluginInteractionData[key]) {
              filteredInteractionData[key] = pluginInteractionData[key];
            }
          });

          // Generating and applying the appearance are one undo step. The transaction spans the plugin
          // run, but the blocking loading overlay keeps the user from editing meanwhile.
          const { beginHistoryTransaction, endHistoryTransaction } = useAppStore.getState();
          beginHistoryTransaction();
          try {
            const result = await useAppStore.getState().executeGeneratorPlugin({
              plugin: activePlugin,
              properties: params,
              interactionData: filteredInteractionData,
              existingExecutionId: (existingLayer as any)?.source_execution_id,
              targetCustomLayerId: existingLayer?.id,
            });

            if (result.success && result.customLayerIds.length > 0) {
              setActiveCustomLayerId(result.customLayerIds[0]);
              // Apply visual overrides from UI inputs if set
              updateCustomLayer(result.customLayerIds[0], {
                ...(layerName ? { name: layerName } : {}),
                opacity: layerOpacity,
                blend_mode: blendMode,
                is_reference: isReference,
              });
              setActiveTool('select');
            }
          } finally {
            endHistoryTransaction();
          }
        },
      );
    } catch (err: any) {
      if (isPluginRunCancelled(err)) {
        void notify(t('pluginRun.cancelled'));
      } else {
        console.error('Custom layer generation failed:', err);
        if (isMountedRef.current) {
          setErrorInfo(err.toString());
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsExecuting(false);
      }
    }
  };

  const handleClose = () => {
    setActiveCustomLayerId(null);
    setMapEditMode(false);
    setActiveTool('select');
    setActivePlugin(null);
    clearPluginInteractionData();
  };

  const handleDelete = async () => {
    if (!existingLayer) return;
    const confirmed = await DialogAPI.ask(t('inspector.customLayer.deleteConfirm', { name: existingLayer.name }), {
      title: t('inspector.customLayer.deleteTitle'),
      kind: 'warning',
    });
    if (confirmed) {
      removeCustomLayer(existingLayer.id);
      handleClose();
    }
  };

  if (existingLayer?.pipeline_metadata) {
    return (
      <PipelineInspector pipelineMetadata={existingLayer.pipeline_metadata} targetCustomLayerId={existingLayer.id} />
    );
  }

  return (
    <div className="flex-1 overflow-y-auto w-full flex flex-col divide-y divide-border-base">
      {/* Header */}
      <div className="p-4 bg-surface-group-head flex justify-between items-start">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                'p-1.5 rounded-group',
                isNewPluginLayer || existingLayer?.type === 'plugin'
                  ? 'bg-accent-automation/10 text-accent-automation'
                  : 'bg-primary-base/10 text-primary-text',
              )}
            >
              {isNewPluginLayer || existingLayer?.type === 'plugin' ? (
                <Sparkles className="size-icon-md" />
              ) : (
                <Pencil className="size-icon-md" />
              )}
            </div>
            <div>
              <span className="text-label font-bold text-text-base">
                {isNewPluginLayer
                  ? t('inspector.customLayer.newTitle')
                  : existingLayer?.type === 'manual'
                    ? t('inspector.customLayer.manualTitle')
                    : t('inspector.customLayer.pluginTitle')}
              </span>
              <p className="text-caption text-text-muted">
                {isNewPluginLayer
                  ? t('inspector.customLayer.newHint')
                  : existingLayer?.type === 'manual'
                    ? t('inspector.customLayer.manualHint')
                    : activePlugin?.manifest.name}
              </p>
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClose}
          className="h-7 w-7 text-text-muted hover:text-text-base"
          title={t('inspector.customLayer.close')}
        >
          <X className="size-icon-sm" />
        </Button>
      </div>

      {/* Main Settings */}
      <div className="p-4 space-y-4">
        {/* Layer Name */}
        {!isNewPluginLayer && existingLayer && (
          <div className="space-y-1.5">
            <Label className="text-caption font-semibold text-text-muted">{t('inspector.customLayer.name')}</Label>
            <Input
              value={layerName}
              {...historyEditHandlers}
              onChange={(e) => updateCustomLayer(existingLayer.id, { name: e.target.value })}
              className="h-8 text-label bg-surface-base"
              placeholder={t('inspector.customLayer.name')}
            />
          </div>
        )}

        {/* --- SECTION A: Manual Vector Layer Tools --- */}
        {existingLayer && existingLayer.type === 'manual' && <ManualLayerTools layer={existingLayer} />}

        {/* --- SECTION B: Plugin Generator Layer Settings --- */}
        {(isNewPluginLayer || existingLayer?.type === 'plugin') && (
          <div className="space-y-4">
            {isNewPluginLayer && (
              <div className="space-y-1.5">
                <Label className="text-caption font-semibold text-text-muted">
                  {t('inspector.customLayer.plugin')}
                </Label>
                {layerPlugins.length > 0 ? (
                  <Select
                    value={selectedPluginId}
                    onChange={(e) => handlePluginChange(e.target.value)}
                    className="w-full text-label h-8"
                  >
                    {layerPlugins.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.manifest.name}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <AlertBox variant="danger" title={t('inspector.customLayer.noPlugins')}>
                    {t('inspector.customLayer.noPluginsBody', { category: 'map_layer_generator' })}
                  </AlertBox>
                )}
              </div>
            )}

            {activePlugin?.manifest.description && (
              <p className="text-caption text-text-muted bg-surface-group p-2.5 rounded-group border border-border-group">
                {activePlugin.manifest.description}
              </p>
            )}

            {/* Interactive Inputs */}
            {activePlugin?.manifest.inputs && activePlugin.manifest.inputs.length > 0 && (
              <InspectorGroup
                id="customLayer.inputs"
                title={t('inspector.customLayer.inputs')}
                bodyClassName="space-y-2.5"
              >
                {activePlugin.manifest.inputs.map((inp, idx) => {
                  const key = inp.name || inp.id;
                  return (
                    <PluginInputEditor
                      key={`inp-${idx}`}
                      input={inp}
                      interactionData={pluginInteractionData[key]}
                      onUpdate={(data) => updatePluginInteractionData(key, data)}
                      mode="edit"
                      decimalPrecision={decimalPrecision}
                    />
                  );
                })}
              </InspectorGroup>
            )}

            {/* Parameters */}
            {activePlugin?.manifest.properties && activePlugin.manifest.properties.length > 0 && (
              <InspectorGroup
                id="customLayer.parameters"
                title={t('inspector.customLayer.parameters')}
                bodyClassName="space-y-2.5"
              >
                {activePlugin.manifest.properties.map((prop, idx) => {
                  const key = prop.name;
                  return (
                    <PluginPropertyEditor
                      key={`prop-${idx}`}
                      property={prop}
                      value={params[key]}
                      onChange={(val) => setParams((prev) => ({ ...prev, [key]: val }))}
                    />
                  );
                })}
              </InspectorGroup>
            )}

            {/* Internal Properties (Read-only Metadata) */}
            {!isNewPluginLayer && existingLayer?.type === 'plugin' && (
              <InternalPropertiesSection
                data={existingLayer.plugin_data}
                viewerTitle={t('inspector.internal.customLayer')}
                modalTitle={t('tree.internal.customLayer', { name: existingLayer.name })}
                modalSubtitle={t('tree.internal.byPlugin', { plugin: existingLayer.plugin_id })}
              />
            )}
          </div>
        )}

        {/* --- SECTION C: Common Settings (Reference Layer, Opacity & Blend Mode) --- */}
        <InspectorGroup
          id="customLayer.properties"
          title={t('inspector.customLayer.properties')}
          bodyClassName="space-y-3"
        >
          {/* Reference Layer Setting */}
          <div className="p-3 rounded-group bg-surface-panel border border-border-base space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark
                  className={`size-icon-md ${isReference ? 'text-accent-reference fill-accent-reference' : 'text-text-muted'}`}
                />
                <span className="text-label font-bold text-text-base">{t('inspector.customLayer.reference')}</span>
              </div>
              <Checkbox
                checked={isReference}
                onChange={(e) => {
                  const checked = e.target.checked;
                  if (existingLayer) updateCustomLayer(existingLayer.id, { is_reference: checked });
                  else setDraftIsReference(checked);
                }}
              />
            </div>
            <p className="text-caption text-text-muted">{t('inspector.customLayer.referenceHint')}</p>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center text-caption text-text-muted font-medium">
              <span>{t('common.opacity')}</span>
              <span>{Math.round(layerOpacity * 100)}%</span>
            </div>
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={layerOpacity}
              {...historyEditHandlers}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (existingLayer) updateCustomLayer(existingLayer.id, { opacity: val });
                else setDraftOpacity(val);
              }}
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption text-text-muted font-medium">{t('inspector.blendMode')}</span>
              <Select
                value={blendMode}
                disabled={isReference}
                onChange={(e) => {
                  const val = e.target.value as MapBlendMode;
                  if (existingLayer) updateCustomLayer(existingLayer.id, { blend_mode: val });
                  else setDraftBlendMode(val);
                }}
                className={cn(
                  'h-7 text-label bg-surface-base border-border-base w-52',
                  isReference && 'opacity-50 cursor-not-allowed bg-surface-field',
                )}
              >
                {BLEND_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.labelKey)}
                  </option>
                ))}
              </Select>
            </div>
            {isReference && (
              <p className="text-caption text-accent-reference/80 text-right">
                {t('inspector.customLayer.referenceNotBlended')}
              </p>
            )}
          </div>
        </InspectorGroup>

        {errorInfo && (
          <AlertBox variant="danger" title={t('inspector.customLayer.error')}>
            <div className="font-mono text-caption whitespace-pre-wrap break-all max-h-28 overflow-auto">
              {errorInfo}
            </div>
          </AlertBox>
        )}

        {/* --- Action Buttons --- */}
        <div className="pt-3 space-y-2">
          {(isNewPluginLayer || existingLayer?.type === 'plugin') && (
            <Button
              variant="primary"
              onClick={handleExecutePlugin}
              disabled={isExecuting || !activePlugin}
              className="w-full gap-2 text-text-inverse"
            >
              {isExecuting ? (
                <>
                  <RefreshCcw className="size-icon-sm animate-spin" />
                  <span>{t('inspector.customLayer.running')}</span>
                </>
              ) : (
                <>
                  <Play className="size-icon-sm fill-current" />
                  <span>
                    {isNewPluginLayer ? t('inspector.customLayer.generate') : t('inspector.customLayer.regenerate')}
                  </span>
                </>
              )}
            </Button>
          )}

          {!isNewPluginLayer && existingLayer && (
            <Button
              variant="secondary"
              onClick={handleDelete}
              className="w-full h-8 text-label text-danger-base hover:bg-danger-base/10 border-danger-base/30 gap-1.5"
            >
              <Trash2 className="size-icon-sm" />
              <span>{t('inspector.customLayer.delete')}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
