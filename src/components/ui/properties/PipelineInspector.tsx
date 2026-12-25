import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { PipelineMetadata } from '../../../types/pipeline';
import { extractPipelineParameters } from '../../../utils/pipelineParameterExtractor';
import { PluginInputEditor } from '../plugins/PluginInputEditor';
import { PluginPropertyEditor } from '../plugins/PluginPropertyEditor';
import { Button } from '../common/Button';
import { AlertBox } from '../common/AlertBox';
import { Label } from '../common/Label';
import { Input } from '../common/Input';
import { Slider } from '../common/Slider';
import { Select } from '../common/Select';
import { Checkbox } from '../common/Checkbox';
import {
  Workflow,
  Play,
  Loader2,
  ChevronDown,
  ChevronRight,
  ArrowRightLeft,
  AlertCircle,
  Unlink,
  Layers,
  MapPin,
  Tag,
  Bookmark,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { BLEND_MODE_OPTIONS } from '../../../utils/blendModes';
import type { MapBlendMode } from '../../../types/store';
import { confirmAction } from '../../../services/notify';
import { useT } from '../../../hooks/useT';
import { isPluginRunCancelled } from '../../../services/pluginRunCancelled';
import { notify } from '../../../services/notify';

export interface PipelineInspectorProps {
  pipelineMetadata: PipelineMetadata;
  targetNodeId?: string;
  targetCustomLayerId?: string;
  targetAnnotationGroupId?: string;
}

export const PipelineInspector: React.FC<PipelineInspectorProps> = ({
  pipelineMetadata,
  targetNodeId,
  targetCustomLayerId,
  targetAnnotationGroupId,
}) => {
  const t = useT();
  const plugins = useAppStore((state) => state.plugins);
  const activePipelineInputRef = useAppStore((state) => state.activePipelineInputRef);
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const runWithLoading = useAppStore((state) => state.runWithLoading);
  const setActivePipelineInputRef = useAppStore((state) => state.setActivePipelineInputRef);
  const executePipeline = useAppStore((state) => state.executePipeline);
  const detachFromPipeline = useAppStore((state) => state.detachFromPipeline);
  const customLayers = useAppStore((state) => state.customLayers);
  const updateCustomLayer = useAppStore((state) => state.updateCustomLayer);
  const nodes = useAppStore((state) => state.nodes);
  const annotationGroups = useAppStore((state) => state.annotationGroups);

  const pipelinePlugin = plugins[pipelineMetadata.pipeline_id];

  // Extract setup definition
  const setup = useMemo(() => {
    if (!pipelinePlugin) return null;
    return extractPipelineParameters(pipelinePlugin, plugins);
  }, [pipelinePlugin, plugins]);

  // Initialize inputs state with snapshots from metadata or fallback
  const [manualInputs, setManualInputs] = useState<Record<string, Record<string, any>>>(() => {
    if (pipelineMetadata.pipeline_inputs && Object.keys(pipelineMetadata.pipeline_inputs).length > 0) {
      return structuredClone(pipelineMetadata.pipeline_inputs);
    }
    const res: Record<string, Record<string, any>> = {};
    if (setup?.defaultInputs) {
      for (const [sId, map] of Object.entries(setup.defaultInputs)) {
        res[sId] = { ...map };
      }
    }
    return res;
  });

  // Initialize properties state with snapshots from metadata or fallback
  const [manualProperties, setManualProperties] = useState<Record<string, Record<string, any>>>(() => {
    if (pipelineMetadata.pipeline_properties && Object.keys(pipelineMetadata.pipeline_properties).length > 0) {
      return structuredClone(pipelineMetadata.pipeline_properties);
    }
    return setup?.defaultProperties ? structuredClone(setup.defaultProperties) : {};
  });

  // Reset or update state when pipeline execution or metadata changes
  useEffect(() => {
    if (pipelineMetadata.pipeline_inputs && Object.keys(pipelineMetadata.pipeline_inputs).length > 0) {
      setManualInputs(structuredClone(pipelineMetadata.pipeline_inputs));
    }
    if (pipelineMetadata.pipeline_properties && Object.keys(pipelineMetadata.pipeline_properties).length > 0) {
      setManualProperties(structuredClone(pipelineMetadata.pipeline_properties));
    }
  }, [pipelineMetadata.pipeline_execution_id, pipelineMetadata.pipeline_inputs, pipelineMetadata.pipeline_properties]);

  const [collapsedSteps, setCollapsedSteps] = useState<Record<string, boolean>>({});
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const prevInteractionDataRef = useRef<Record<string, any>>(pluginInteractionData);

  // Sync canvas interactions (pluginInteractionData) to active pipeline manualInputs
  useEffect(() => {
    if (activePipelineInputRef) {
      const { stepId, inputId } = activePipelineInputRef;
      const value = pluginInteractionData[inputId];
      const prevVal = prevInteractionDataRef.current[inputId];

      if (value !== prevVal && value !== undefined) {
        prevInteractionDataRef.current = {
          ...prevInteractionDataRef.current,
          [inputId]: value,
        };
        setManualInputs((prev) => {
          if (prev[stepId]?.[inputId] === value) return prev;
          return {
            ...prev,
            [stepId]: {
              ...(prev[stepId] || {}),
              [inputId]: value,
            },
          };
        });
      }
    } else {
      prevInteractionDataRef.current = pluginInteractionData;
    }
  }, [pluginInteractionData, activePipelineInputRef]);

  const setActivePlugin = useAppStore((state) => state.setActivePlugin);

  // Initialize pipeline interaction state on mount or when pipeline metadata changes
  useEffect(() => {
    if (!pipelinePlugin || !setup) return;

    // 1. Set active plugin
    setActivePlugin(pipelinePlugin.id);

    // 2. Push all current manual inputs to store's pluginInteractionData
    Object.entries(manualInputs).forEach(([_sId, inputsMap]) => {
      Object.entries(inputsMap).forEach(([k, val]) => {
        if (val !== undefined) {
          useAppStore.getState().updatePluginInteractionData(k, val);
        }
      });
    });

    // 3. Auto-focus first manual input if not already set
    if (setup.manualInputs.length > 0) {
      const first = setup.manualInputs[0];
      const currentVal = manualInputs[first.stepId]?.[first.inputId];
      if (currentVal !== undefined) {
        useAppStore.getState().updatePluginInteractionData(first.inputId, currentVal);
        prevInteractionDataRef.current = {
          ...useAppStore.getState().pluginInteractionData,
          [first.inputId]: currentVal,
        };
      }
      setActivePipelineInputRef({ stepId: first.stepId, inputId: first.inputId });
    }

    return () => {
      useAppStore.getState().setActivePipelineInputRef(null);
    };
  }, [pipelinePlugin?.id, pipelineMetadata.pipeline_execution_id, setup]);

  if (!pipelinePlugin || !setup) {
    return (
      <div className="flex-1 overflow-y-auto w-full p-4 space-y-4 bg-surface-base text-text-base">
        <div className="flex items-center gap-2 text-status-danger font-semibold">
          <AlertCircle className="size-icon-lg" />
          <span>{t('inspector.pipeline.notFound')}</span>
        </div>
        <p className="text-label text-text-muted">
          {t('inspector.pipeline.notFoundBody', { id: pipelineMetadata.pipeline_id })}
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="w-full flex items-center justify-center gap-1.5"
          onClick={() => {
            detachFromPipeline({
              nodeId: targetNodeId,
              customLayerId: targetCustomLayerId,
              annotationGroupId: targetAnnotationGroupId,
            });
          }}
        >
          <Unlink className="size-icon-sm" />
          {t('inspector.pipeline.detachFull')}
        </Button>
      </div>
    );
  }

  const handleUpdateInput = (stepId: string, inputId: string, data: any) => {
    setManualInputs((prev) => ({
      ...prev,
      [stepId]: {
        ...(prev[stepId] || {}),
        [inputId]: data,
      },
    }));
    prevInteractionDataRef.current = {
      ...prevInteractionDataRef.current,
      [inputId]: data,
    };
    useAppStore.getState().updatePluginInteractionData(inputId, data);
  };

  const handleSelectInput = (stepId: string, inputId: string) => {
    const currentVal = manualInputs[stepId]?.[inputId];
    useAppStore.getState().updatePluginInteractionData(inputId, currentVal);
    prevInteractionDataRef.current = {
      ...useAppStore.getState().pluginInteractionData,
      [inputId]: currentVal,
    };
    setActivePipelineInputRef({ stepId, inputId });
  };

  const handleUpdateProperty = (stepId: string, propName: string, val: any) => {
    setManualProperties((prev) => ({
      ...prev,
      [stepId]: {
        ...(prev[stepId] || {}),
        [propName]: val,
      },
    }));
  };

  const toggleStepCollapse = (stepId: string) => {
    setCollapsedSteps((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  };

  const handleRegenerate = async () => {
    setIsExecuting(true);
    setErrorMessage(null);

    try {
      await runWithLoading(
        {
          message: t('inspector.pipeline.recalculating'),
          detail: pipelinePlugin.manifest.name || pipelinePlugin.id,
          blocking: true,
        },
        async () => {
          const result = await executePipeline({
            pipelinePlugin,
            manualInputs,
            manualProperties,
            existingExecutionId: pipelineMetadata.pipeline_execution_id,
          });

          if (!result.success) {
            throw new Error(result.error || t('inspector.pipeline.failed'));
          }
        },
      );
    } catch (err: any) {
      if (isPluginRunCancelled(err)) {
        void notify(t('pluginRun.cancelled'));
      } else {
        console.error('[PipelineInspector] Re-generation error:', err);
        setErrorMessage(err?.message || String(err));
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDetach = async () => {
    if (await confirmAction(t('inspector.pipeline.detachConfirm'))) {
      detachFromPipeline({
        nodeId: targetNodeId,
        customLayerId: targetCustomLayerId,
        annotationGroupId: targetAnnotationGroupId,
      });
    }
  };

  // List existing artifacts associated with this pipeline execution
  const executionId = pipelineMetadata.pipeline_execution_id;
  const linkedLayers = customLayers.filter((l) => l.pipeline_metadata?.pipeline_execution_id === executionId);
  const linkedNodes = Object.values(nodes).filter(
    (n) => n.pipeline_metadata?.pipeline_execution_id === executionId && n.type === 'generator',
  );
  const linkedGroups = Object.values(annotationGroups).filter(
    (g) => g.pipeline_metadata?.pipeline_execution_id === executionId,
  );

  const recipe = pipelinePlugin.manifest.pipeline;
  const steps = recipe?.steps || [];

  return (
    <div className="flex flex-col h-full bg-surface-base text-text-base select-none">
      {/* Header */}
      <div className="p-4 border-b border-border-base shrink-0 bg-surface-base">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-control bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary shrink-0">
              <Workflow className="size-icon-md" />
            </div>
            <div className="min-w-0">
              <h2 className="text-title font-bold text-text-base truncate leading-tight">
                {pipelinePlugin.manifest.name || pipelinePlugin.id}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-caption font-mono bg-accent-primary/10 text-accent-primary px-1.5 py-0.2 rounded-control font-medium border border-accent-primary/20 whitespace-nowrap shrink-0">
                  {t('inspector.pipeline.instance')}
                </span>
                <span className="text-caption text-text-muted truncate">{`v${pipelinePlugin.manifest.version}`}</span>
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-text-muted hover:text-status-danger px-2 h-7 flex items-center gap-1 text-label shrink-0"
            onClick={handleDetach}
            title={t('inspector.pipeline.detachFull')}
          >
            <Unlink className="size-icon-sm" />
            <span>{t('inspector.pipeline.detach')}</span>
          </Button>
        </div>

        {pipelinePlugin.manifest.description && (
          <p className="text-label text-text-muted line-clamp-2 mt-1">{pipelinePlugin.manifest.description}</p>
        )}

        {/* Linked artifacts summary */}
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-text-muted bg-surface-raised px-2 py-1.5 rounded-control border border-border-base">
          <span className="font-semibold text-text-base whitespace-nowrap">{t('inspector.pipeline.outputs')}</span>
          {linkedLayers.length > 0 && (
            <span className="flex items-center gap-1 whitespace-nowrap">
              <Layers className="size-icon-sm text-accent-primary" />{' '}
              {t('inspector.pipeline.layers', { count: linkedLayers.length })}
            </span>
          )}
          {linkedNodes.length > 0 && (
            <span className="flex items-center gap-1 whitespace-nowrap">
              <MapPin className="size-icon-sm text-accent-primary" />{' '}
              {t('inspector.pipeline.waypointGroups', { count: linkedNodes.length })}
            </span>
          )}
          {linkedGroups.length > 0 && (
            <span className="flex items-center gap-1 whitespace-nowrap">
              <Tag className="size-icon-sm text-accent-primary" />{' '}
              {t('inspector.pipeline.annotations', { count: linkedGroups.length })}
            </span>
          )}
        </div>

        {/* Target Custom Layer Settings (if selected artifact is a custom layer) */}
        {(() => {
          const effectiveLayerId =
            targetCustomLayerId || linkedLayers.find((l) => l.id === useAppStore.getState().activeCustomLayerId)?.id;
          const targetLayer = effectiveLayerId ? customLayers.find((l) => l.id === effectiveLayerId) : null;
          if (!targetLayer) return null;

          return (
            <div className="mt-3 p-2.5 rounded-group bg-surface-group border border-border-group space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Layers className="size-icon-sm text-accent-primary shrink-0" />
                  <span className="text-label font-bold text-text-base truncate">
                    {t('inspector.pipeline.layer', { name: targetLayer.name })}
                  </span>
                </div>
                <span className="text-caption px-1.5 py-0.2 rounded-control bg-accent-primary/10 text-accent-primary border border-accent-primary/20 font-medium">
                  {t('inspector.pipeline.activeLayer')}
                </span>
              </div>

              {/* Layer Name */}
              <div className="space-y-1">
                <Label className="text-caption font-semibold text-text-muted">{t('inspector.customLayer.name')}</Label>
                <Input
                  value={targetLayer.name}
                  {...historyEditHandlers}
                  onChange={(e) => updateCustomLayer(targetLayer.id, { name: e.target.value })}
                  className="h-7 text-label bg-surface-base"
                  placeholder={t('inspector.customLayer.name')}
                />
              </div>

              {/* Reference Layer Setting */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5">
                  <Bookmark
                    className={`size-icon-sm ${targetLayer.is_reference ? 'text-accent-reference fill-accent-reference' : 'text-text-muted'}`}
                  />
                  <span className="text-caption font-medium text-text-base">
                    {t('inspector.customLayer.reference')}
                  </span>
                </div>
                <Checkbox
                  checked={!!targetLayer.is_reference}
                  onChange={(e) => updateCustomLayer(targetLayer.id, { is_reference: e.target.checked })}
                />
              </div>

              {/* Opacity Slider */}
              <div className="space-y-1 pt-1">
                <div className="flex justify-between items-center text-caption text-text-muted font-medium">
                  <span>{t('common.opacity')}</span>
                  <span>{Math.round((targetLayer.opacity ?? 1.0) * 100)}%</span>
                </div>
                <Slider
                  min={0}
                  max={1}
                  step={0.01}
                  value={targetLayer.opacity ?? 1.0}
                  {...historyEditHandlers}
                  onChange={(e) => updateCustomLayer(targetLayer.id, { opacity: parseFloat(e.target.value) })}
                />
              </div>

              {/* Blend Mode */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-caption text-text-muted font-medium">{t('inspector.blendMode')}</span>
                <Select
                  value={targetLayer.blend_mode || 'overwrite'}
                  disabled={!!targetLayer.is_reference}
                  onChange={(e) => updateCustomLayer(targetLayer.id, { blend_mode: e.target.value as MapBlendMode })}
                  className={cn(
                    'h-6 text-caption bg-surface-base border-border-base w-52',
                    targetLayer.is_reference && 'opacity-50 cursor-not-allowed bg-surface-field',
                  )}
                >
                  {BLEND_MODE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {t(o.labelKey)}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Error display */}
      {errorMessage && (
        <div className="p-3 border-b border-border-base shrink-0">
          <AlertBox variant="danger" title={t('inspector.pipeline.error')}>
            {errorMessage}
          </AlertBox>
        </div>
      )}

      {/* Steps List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {steps.map((step, idx) => {
          const stepId = step.step_id;
          const stepPlugin = plugins[step.plugin_id];
          const isCollapsed = collapsedSteps[stepId] ?? false;

          // Find manual inputs and properties for this step
          const stepManualInputs = setup.manualInputs.filter((i) => i.stepId === stepId);
          const stepManualProps = setup.manualProperties.filter((p) => p.stepId === stepId);

          // Find auto-bound inputs
          const bindings = step.bindings || {};
          const boundInputs = Object.entries(bindings).filter(([k]) => k.startsWith('inputs.'));

          const isCurrentTarget =
            (targetCustomLayerId &&
              linkedLayers.some((l) => l.id === targetCustomLayerId && l.pipeline_metadata?.step_id === stepId)) ||
            (targetNodeId && linkedNodes.some((n) => n.id === targetNodeId && n.pipeline_metadata?.step_id === stepId));

          return (
            <div
              key={stepId}
              className={cn(
                'rounded-group border transition-colors',
                isCurrentTarget
                  ? 'border-accent-primary/60 bg-surface-group shadow-group'
                  : 'border-border-group bg-surface-group',
              )}
            >
              {/* Step Header */}
              <div
                className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-surface-hover rounded-t-[inherit] select-none"
                onClick={() => toggleStepCollapse(stepId)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-surface-raised border border-border-base text-caption font-bold flex items-center justify-center text-text-muted shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-label font-semibold text-text-base truncate">{step.name || stepId}</span>
                      {isCurrentTarget && (
                        <span className="text-caption bg-accent-primary/20 text-accent-primary px-1 rounded-control">
                          {t('inspector.pipeline.selected')}
                        </span>
                      )}
                    </div>
                    <span className="text-caption text-text-muted block truncate font-mono">
                      {stepPlugin?.manifest?.name || step.plugin_id}
                    </span>
                  </div>
                </div>

                <div className="text-text-muted shrink-0">
                  {isCollapsed ? <ChevronRight className="size-icon-md" /> : <ChevronDown className="size-icon-md" />}
                </div>
              </div>

              {/* Step Content */}
              {!isCollapsed && (
                <div className="p-3 border-t border-border-base space-y-4">
                  {/* Bound inputs indicator */}
                  {boundInputs.length > 0 && (
                    <div className="space-y-1">
                      {boundInputs.map(([targetKey, expr]) => (
                        <div
                          key={targetKey}
                          className="flex items-center gap-1.5 text-caption text-text-muted bg-surface-base px-2 py-1 rounded-control border border-border-base"
                        >
                          <ArrowRightLeft className="size-icon-sm text-accent-primary shrink-0" />
                          <span className="font-mono text-text-base truncate">{targetKey.replace('inputs.', '')}</span>
                          <span className="text-text-muted">←</span>
                          <span className="font-mono text-accent-primary truncate text-caption">{expr}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Manual Inputs (Interaction Data) */}
                  {stepManualInputs.length > 0 && (
                    <div className="space-y-3">
                      <div className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                        {t('inspector.pipeline.canvasInputs')}
                      </div>
                      {stepManualInputs.map((item, inputIdx) => {
                        const isCanvasActive =
                          activePipelineInputRef?.stepId === item.stepId &&
                          activePipelineInputRef?.inputId === item.inputId;
                        const currentVal = manualInputs[item.stepId]?.[item.inputId];
                        const hasData =
                          currentVal !== undefined &&
                          currentVal !== null &&
                          currentVal !== '' &&
                          (!Array.isArray(currentVal) || currentVal.length > 0);

                        return (
                          <div
                            key={item.inputId}
                            className={cn(
                              'p-2.5 rounded-control border transition-colors cursor-pointer',
                              isCanvasActive
                                ? 'border-accent-primary bg-accent-primary/5 ring-1 ring-accent-primary/30'
                                : 'border-border-base bg-surface-base hover:border-border-base',
                            )}
                            onClick={() => handleSelectInput(item.stepId, item.inputId)}
                          >
                            <PluginInputEditor
                              input={item.inputDef}
                              interactionData={currentVal}
                              onUpdate={(data: any) => handleUpdateInput(item.stepId, item.inputId, data)}
                              mode="creation"
                              index={inputIdx}
                              totalSteps={stepManualInputs.length}
                              isActive={isCanvasActive}
                              hasData={hasData}
                              decimalPrecision={decimalPrecision}
                              onSelect={() => handleSelectInput(item.stepId, item.inputId)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Manual Properties */}
                  {stepManualProps.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                        {t('inspector.pipeline.properties')}
                      </div>
                      <div className="bg-surface-base p-2.5 rounded-control border border-border-base space-y-2.5">
                        {stepManualProps.map((item) => (
                          <PluginPropertyEditor
                            key={item.propertyName}
                            property={item.propertyDef}
                            value={manualProperties[item.stepId]?.[item.propertyName] ?? item.defaultValue}
                            onChange={(val: any) => handleUpdateProperty(item.stepId, item.propertyName, val)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {stepManualInputs.length === 0 && stepManualProps.length === 0 && (
                    <div className="text-label text-text-muted italic py-1">{t('inspector.pipeline.noParams')}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer / Re-generation Action */}
      <div className="p-4 border-t border-border-base bg-surface-base shrink-0 space-y-2">
        <Button
          variant="primary"
          size="default"
          className="w-full flex items-center justify-center gap-2 font-medium"
          disabled={isExecuting}
          onClick={handleRegenerate}
        >
          {isExecuting ? (
            <>
              <Loader2 className="size-icon-md animate-spin" />
              <span>{t('inspector.pipeline.running')}</span>
            </>
          ) : (
            <>
              <Play className="size-icon-md" fill="currentColor" />
              <span>{t('inspector.pipeline.regenerate')}</span>
            </>
          )}
        </Button>
        <p className="text-caption text-center text-text-muted">{t('inspector.pipeline.skipNote')}</p>
      </div>
    </div>
  );
};
