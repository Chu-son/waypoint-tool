import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { PluginInstance } from '../../../types/store';
import { extractPipelineParameters } from '../../../utils/pipelineParameterExtractor';
import { PluginInputEditor } from '../plugins/PluginInputEditor';
import { PluginPropertyEditor } from '../plugins/PluginPropertyEditor';
import { Button } from '../common/Button';
import { AlertBox } from '../common/AlertBox';
import {
  Workflow,
  Play,
  Loader2,
  X,
  ChevronDown,
  ChevronRight,
  ArrowRightLeft,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { isPluginRunCancelled } from '../../../services/pluginRunCancelled';
import { notify } from '../../../services/notify';

interface PipelineSetupViewProps {
  plugin: PluginInstance;
}

export const PipelineSetupView: React.FC<PipelineSetupViewProps> = ({ plugin }) => {
  const t = useT();
  const plugins = useAppStore((state) => state.plugins);
  const activePipelineInputRef = useAppStore((state) => state.activePipelineInputRef);
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const runWithLoading = useAppStore((state) => state.runWithLoading);
  const setActivePipelineInputRef = useAppStore((state) => state.setActivePipelineInputRef);
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const executePipeline = useAppStore((state) => state.executePipeline);

  // Extract pipeline parameters
  const setup = useMemo(() => {
    return extractPipelineParameters(plugin, plugins);
  }, [plugin, plugins]);

  const [manualInputs, setManualInputs] = useState<Record<string, Record<string, any>>>(() => {
    const res: Record<string, Record<string, any>> = {};
    for (const [sId, map] of Object.entries(setup.defaultInputs || {})) {
      res[sId] = { ...map };
    }
    for (const inp of setup.manualInputs) {
      if (res[inp.stepId]?.[inp.inputId] === undefined) {
        if (pluginInteractionData[inp.inputId] !== undefined) {
          res[inp.stepId] = res[inp.stepId] || {};
          res[inp.stepId][inp.inputId] = pluginInteractionData[inp.inputId];
        }
      }
    }
    return res;
  });

  const [manualProperties, setManualProperties] = useState<Record<string, Record<string, any>>>(
    () => setup.defaultProperties || {},
  );

  // Track collapsed state per stepId
  const [collapsedSteps, setCollapsedSteps] = useState<Record<string, boolean>>({});

  const [isExecuting, setIsExecuting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset or update state if plugin changes
  useEffect(() => {
    const res: Record<string, Record<string, any>> = {};
    for (const [sId, map] of Object.entries(setup.defaultInputs || {})) {
      res[sId] = { ...map };
    }
    for (const inp of setup.manualInputs) {
      if (res[inp.stepId]?.[inp.inputId] === undefined) {
        if (pluginInteractionData[inp.inputId] !== undefined) {
          res[inp.stepId] = res[inp.stepId] || {};
          res[inp.stepId][inp.inputId] = pluginInteractionData[inp.inputId];
        }
      }
    }
    setManualInputs(res);
    setManualProperties(setup.defaultProperties || {});
    setErrorMessage(null);

    // Auto-select first manual input on mount / setup change
    if (setup.manualInputs.length > 0) {
      const first = setup.manualInputs[0];
      const currentVal = res[first.stepId]?.[first.inputId];
      useAppStore.getState().updatePluginInteractionData(first.inputId, currentVal);
      prevInteractionDataRef.current = {
        ...useAppStore.getState().pluginInteractionData,
        [first.inputId]: currentVal,
      };
      setActivePipelineInputRef({ stepId: first.stepId, inputId: first.inputId });
      setActiveTool('add_generator');
    }
  }, [setup, plugin.id]);

  // Track previous interaction data to avoid cross-step contamination
  const prevInteractionDataRef = React.useRef<Record<string, any>>(pluginInteractionData);

  // Sync canvas interactions (pluginInteractionData) to active pipeline manualInputs
  useEffect(() => {
    if (activePipelineInputRef) {
      const { stepId, inputId } = activePipelineInputRef;
      const value = pluginInteractionData[inputId];
      const prevVal = prevInteractionDataRef.current[inputId];

      // Only update manualInputs if interaction data actually changed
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

  // Clean up activePipelineInputRef on unmount
  useEffect(() => {
    return () => {
      useAppStore.getState().setActivePipelineInputRef(null);
    };
  }, []);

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
    // Sync current step's input to store so canvas reflects it
    useAppStore.getState().updatePluginInteractionData(inputId, currentVal);
    prevInteractionDataRef.current = {
      ...useAppStore.getState().pluginInteractionData,
      [inputId]: currentVal,
    };
    setActivePipelineInputRef({ stepId, inputId });
    setActiveTool('add_generator');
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

  // Validation: check if all required manual inputs are filled
  const missingRequiredInputs = useMemo(() => {
    return setup.manualInputs.filter((item) => {
      if (!item.inputDef.required) return false;
      const val = manualInputs[item.stepId]?.[item.inputId];
      if (val === undefined || val === null || val === '') return true;
      if (Array.isArray(val) && val.length === 0) return true;
      return false;
    });
  }, [setup.manualInputs, manualInputs]);

  const hasFatalErrors = setup.errors.length > 0;
  const isReady = !hasFatalErrors && missingRequiredInputs.length === 0 && !isExecuting;

  const handleClose = () => {
    const store = useAppStore.getState();
    store.setActiveTool('select');
    store.setActivePlugin(null);
    store.setActivePipelineInputRef(null);
    store.clearPluginInteractionData();
  };

  const handleRunPipeline = async () => {
    if (!isReady) return;
    setIsExecuting(true);
    setErrorMessage(null);

    try {
      await runWithLoading(
        {
          message: t('pipeline.setup.running'),
          detail: plugin.manifest.name || plugin.id,
          blocking: true,
        },
        async () => {
          const result = await executePipeline({
            pipelinePlugin: plugin,
            manualInputs,
            manualProperties,
          });

          if (!result.success) {
            throw new Error(result.error || 'Pipeline execution failed');
          }

          // On success, select resulting elements and return tool to 'select'
          const state = useAppStore.getState();
          const pExecId = result.pipelineExecutionId;

          const matchingNodes = Object.values(state.nodes).filter(
            (n) => n.pipeline_metadata?.pipeline_execution_id === pExecId,
          );
          const matchingLayers = state.customLayers.filter(
            (l) => l.pipeline_metadata?.pipeline_execution_id === pExecId,
          );
          const matchingAnnotations = Object.values(state.annotationGroups).filter(
            (g) => g.pipeline_metadata?.pipeline_execution_id === pExecId,
          );

          if (matchingNodes.length > 0) {
            state.selectNodes([matchingNodes[0].id]);
          } else if (matchingAnnotations.length > 0) {
            state.selectAnnotationObjects([matchingAnnotations[0].id]);
          } else if (matchingLayers.length > 0) {
            state.setActiveCustomLayerId(matchingLayers[0].id);
          }

          state.clearPluginInteractionData();
          state.setActivePlugin(null);
          state.setActivePipelineInputRef(null);
          state.setActiveTool('select');
        },
      );
    } catch (err: any) {
      if (isPluginRunCancelled(err)) {
        void notify(t('pluginRun.cancelled'));
      } else {
        setErrorMessage(err?.message || String(err));
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const recipeSteps = plugin.manifest?.pipeline?.steps || [];

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 flex flex-col h-full bg-surface-base border-l border-border-base">
      {/* Header */}
      <div className="flex justify-between items-start mb-4 border-b border-border-base pb-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-control bg-primary-base/15 text-primary-text">
              <Workflow className="size-icon-md" />
            </div>
            <div>
              <h2 className="text-title font-bold text-text-base leading-none">{plugin.manifest.name}</h2>
              <span className="text-caption text-primary-text font-medium">{t('pipeline.setup.subtitle')}</span>
            </div>
          </div>
          {plugin.manifest.description && (
            <p className="text-caption text-text-muted mt-1.5 leading-tight">{plugin.manifest.description}</p>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClose}
          className="h-7 w-7 text-text-muted hover:text-text-base"
          title={t('pipeline.setup.close')}
        >
          <X className="size-icon-sm" />
        </Button>
      </div>

      {/* Errors & Alerts */}
      <div className="space-y-3 mb-4 shrink-0">
        {setup.errors.length > 0 && (
          <AlertBox variant="danger" title={t('pipeline.setup.configError')}>
            <ul className="list-disc list-inside space-y-0.5">
              {setup.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </AlertBox>
        )}

        {errorMessage && (
          <AlertBox variant="danger" title={t('pipeline.setup.failed')}>
            {errorMessage}
          </AlertBox>
        )}

        {missingRequiredInputs.length > 0 && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-group bg-status-warning/10 border border-status-warning/20 text-status-warning text-label">
            <AlertCircle className="size-icon-sm shrink-0" />
            <span>
              {t('pipeline.setup.missingInputs', { inputs: missingRequiredInputs.map((i) => i.label).join(', ') })}
            </span>
          </div>
        )}
      </div>

      {/* Step by Step Execution Cards */}
      <div className="space-y-3 flex-1 overflow-y-auto pr-0.5">
        {recipeSteps.map((step, stepIndex) => {
          const stepId = step.step_id;
          const targetPlugin = plugins[step.plugin_id];
          const isCollapsed = Boolean(collapsedSteps[stepId]);

          const stepManualInputs = setup.manualInputs.filter((i) => i.stepId === stepId);
          const stepManualProperties = setup.manualProperties.filter((p) => p.stepId === stepId);
          const boundInputEntries = Object.entries(step.bindings || {}).filter(([k]) => !k.startsWith('properties.'));
          const boundPropEntries = Object.entries(step.bindings || {}).filter(([k]) => k.startsWith('properties.'));
          const propOverrides = Object.entries(step.property_overrides || {});

          const hasItems =
            stepManualInputs.length > 0 ||
            stepManualProperties.length > 0 ||
            boundInputEntries.length > 0 ||
            boundPropEntries.length > 0 ||
            propOverrides.length > 0;

          return (
            <div
              key={stepId}
              className="bg-surface-group border border-border-group rounded-group overflow-hidden shadow-subtle transition-all"
            >
              {/* Step Card Header */}
              <div
                className="p-3 flex items-center justify-between cursor-pointer hover:bg-surface-hover transition-colors bg-surface-group-head select-none"
                onClick={() => toggleStepCollapse(stepId)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-primary-base/20 text-primary-text text-caption font-bold flex items-center justify-center shrink-0">
                    {stepIndex + 1}
                  </span>
                  <div className="truncate">
                    <span className="text-label font-bold text-text-base">{step.name || stepId}</span>
                    <span className="text-caption text-text-muted ml-2 font-mono">
                      ({targetPlugin?.manifest.name || step.plugin_id})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {stepManualInputs.every(
                    (i) =>
                      !i.inputDef.required ||
                      (manualInputs[stepId]?.[i.inputId] !== undefined && manualInputs[stepId]?.[i.inputId] !== ''),
                  ) && <CheckCircle2 className="size-icon-sm text-status-success shrink-0" />}
                  {isCollapsed ? (
                    <ChevronRight className="size-icon-sm text-text-muted" />
                  ) : (
                    <ChevronDown className="size-icon-sm text-text-muted" />
                  )}
                </div>
              </div>

              {/* Step Card Content */}
              {!isCollapsed && (
                <div className="p-3 border-t border-border-base space-y-3">
                  {/* Auto-wired bindings */}
                  {boundInputEntries.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                        {t('pipeline.setup.autoWired')}
                      </span>
                      <div className="space-y-1">
                        {boundInputEntries.map(([k, expr]) => (
                          <div
                            key={k}
                            className="flex items-center gap-1.5 text-caption text-text-muted bg-surface-field px-2.5 py-1.5 rounded-control border border-border-base"
                          >
                            <ArrowRightLeft className="size-icon-sm text-primary-text shrink-0" />
                            <span className="font-mono text-text-base">{k.replace('inputs.', '')}</span>
                            <span className="italic text-text-muted/80">
                              {t('pipeline.setup.autoWiredFrom', { expr })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Manual Inputs */}
                  {stepManualInputs.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                        {t('pipeline.setup.stepInputs')}
                      </span>
                      <div className="space-y-2">
                        {stepManualInputs.map((item, idx) => {
                          const isActiveInput =
                            activePipelineInputRef?.stepId === stepId &&
                            activePipelineInputRef?.inputId === item.inputId;
                          const currentVal = manualInputs[stepId]?.[item.inputId];
                          const hasData =
                            currentVal !== undefined &&
                            currentVal !== null &&
                            currentVal !== '' &&
                            (!Array.isArray(currentVal) || currentVal.length > 0);

                          return (
                            <PluginInputEditor
                              key={item.inputId}
                              input={item.inputDef}
                              interactionData={currentVal}
                              onUpdate={(data) => handleUpdateInput(stepId, item.inputId, data)}
                              mode="creation"
                              index={idx}
                              totalSteps={stepManualInputs.length}
                              isActive={isActiveInput}
                              hasData={hasData}
                              decimalPrecision={decimalPrecision}
                              onSelect={() => handleSelectInput(stepId, item.inputId)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Manual Properties */}
                  {stepManualProperties.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                        {t('pipeline.setup.stepProperties')}
                      </span>
                      <div className="space-y-2 bg-surface-group p-2.5 rounded-group border border-border-group">
                        {stepManualProperties.map((item) => (
                          <PluginPropertyEditor
                            key={item.propertyName}
                            property={item.propertyDef}
                            value={manualProperties[stepId]?.[item.propertyName] ?? item.defaultValue}
                            onChange={(val) => handleUpdateProperty(stepId, item.propertyName, val)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Overridden / Fixed Properties */}
                  {(boundPropEntries.length > 0 || propOverrides.length > 0) && (
                    <div className="text-caption text-text-muted space-y-1">
                      <span className="font-semibold uppercase tracking-wider">{t('pipeline.setup.overrides')}</span>
                      <div className="flex flex-wrap gap-1">
                        {propOverrides.map(([k, v]) => (
                          <span
                            key={k}
                            className="px-1.5 py-0.5 rounded-chip bg-surface-field border border-border-base font-mono text-caption"
                          >
                            {k}: {String(v)}
                          </span>
                        ))}
                        {boundPropEntries.map(([k, expr]) => (
                          <span
                            key={k}
                            className="px-1.5 py-0.5 rounded-chip bg-surface-field border border-border-base font-mono text-caption"
                          >
                            {k.replace('properties.', '')} ← {expr}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {!hasItems && (
                    <div className="text-caption text-text-muted/60 italic py-1">{t('pipeline.setup.noParams')}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer / Run Button */}
      <div className="pt-3 mt-3 border-t border-border-base shrink-0">
        <Button
          variant="primary"
          size="default"
          className="w-full gap-2 font-bold shadow-md"
          disabled={!isReady}
          onClick={handleRunPipeline}
        >
          {isExecuting ? (
            <>
              <Loader2 className="size-icon-md animate-spin" />
              <span>{t('pipeline.setup.running')}</span>
            </>
          ) : (
            <>
              <Play className="size-icon-md" />
              <span>{t('pipeline.setup.run')}</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
};
