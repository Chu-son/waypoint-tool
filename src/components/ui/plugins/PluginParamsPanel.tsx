import { useState, useEffect } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { Play, Settings2, X, RefreshCcw, RotateCcw } from 'lucide-react';
import { PluginPropertyEditor } from './PluginPropertyEditor';
import { PluginInputEditor } from './PluginInputEditor';
import { Button } from '../common/Button';
import { cn } from '../../../utils/cn';
import { Label } from '../common/Label';
import { AlertBox } from '../common/AlertBox';
import { PipelineSetupView } from '../pipeline/PipelineSetupView';
import { notify } from '../../../services/notify';
import { Checkbox } from '../common/Checkbox';
import { defaultPluginParams, presetFromParams, resolvePluginParams } from '../../../utils/pluginParamPresets';
import { isPluginRunCancelled } from '../../../services/pluginRunCancelled';

export function PluginParamsPanel() {
  const t = useT();
  const activeTool = useAppStore((state) => state.activeTool);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const plugins = useAppStore((state) => state.plugins);
  const nodes = useAppStore((state) => state.nodes) || {};
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds) || [];
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData);
  const activeInputIndex = useAppStore((state) => state.activeInputIndex);
  const setActiveInputIndex = useAppStore((state) => state.setActiveInputIndex);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const updatePluginInteractionData = useAppStore((state) => state.updatePluginInteractionData);
  const runWithLoading = useAppStore((state) => state.runWithLoading);
  const isRemembered = useAppStore((state) => !!activePluginId && activePluginId in state.pluginParamPresets);

  const [params, setParams] = useState<Record<string, any>>({});
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  const plugin = activePluginId ? plugins[activePluginId] : null;

  useEffect(() => {
    // Start a newly selected plugin with the values remembered in the project, or the manifest's defaults.
    // Read once here: the panel itself keeps the remembered values up to date while it is open.
    if (plugin && plugin.manifest.type !== 'pipeline') {
      setParams(resolvePluginParams(plugin.manifest, useAppStore.getState().pluginParamPresets[plugin.id]));
      setErrorInfo(null);
    }
  }, [activePluginId, plugin]);

  // Sync all param values to the global store so MapCanvas can use them for interaction hints
  useEffect(() => {
    if (!plugin || plugin.manifest.type === 'pipeline') return;
    useAppStore.getState().setPluginActiveProperties(params);
  }, [params, plugin]);

  // Auto-advance to next unset input when current input is completed
  useEffect(() => {
    if (!plugin || plugin.manifest.type === 'pipeline' || activeTool !== 'add_generator') return;
    const inputs = plugin.manifest.inputs || [];
    if (inputs.length <= 1) return;

    const currentInput = inputs[activeInputIndex];
    const currentKey = currentInput?.name || currentInput?.id;
    if (!currentKey || !pluginInteractionData[currentKey]) return;

    // Do NOT auto-advance if current input is a points list (user adds multiple points interactively)
    if (currentInput.type === 'points' || currentInput.type === 'point_list') {
      return;
    }

    // Current input has data - find next unset input
    for (let i = activeInputIndex + 1; i < inputs.length; i++) {
      const inp = inputs[i];
      const k = inp.name || inp.id;
      if (k && !pluginInteractionData[k]) {
        setActiveInputIndex(i);
        return;
      }
    }
  }, [pluginInteractionData, activeInputIndex, plugin, activeTool, setActiveInputIndex]);

  if (activeTool !== 'add_generator' || !plugin) {
    return null;
  }

  if (plugin.manifest.type === 'pipeline') {
    return <PipelineSetupView plugin={plugin} />;
  }

  // Handle runtime undefined manifest issues gracefully
  const inputs = plugin.manifest.inputs || [];
  const properties = plugin.manifest.properties || [];
  const needsSelection = plugin.manifest.needs?.includes('selected_points') || false;

  /** Shows `next` in the form and, while the plugin's values are remembered, remembers it too. */
  const applyParams = (next: Record<string, any>) => {
    setParams(next);
    if (isRemembered) useAppStore.getState().savePluginParamPreset(plugin.id, presetFromParams(plugin.manifest, next));
  };

  const setRemembered = (remember: boolean) => {
    const store = useAppStore.getState();
    if (remember) store.savePluginParamPreset(plugin.id, presetFromParams(plugin.manifest, params));
    else store.clearPluginParamPreset(plugin.id);
  };

  const resetToDefaults = () => {
    const defaults = defaultPluginParams(plugin.manifest);
    // Only the properties go back: the canvas inputs are kept as they are.
    const next = { ...params };
    properties.forEach((prop) => {
      if (prop.name) next[prop.name] = defaults[prop.name];
    });
    applyParams(next);
  };

  const handleExecute = async () => {
    if (needsSelection && selectedNodeIds.length === 0) {
      setErrorInfo(t('plugin.params.needsSelectionError'));
      return;
    }

    setIsExecuting(true);
    setErrorInfo(null);
    try {
      await runWithLoading(
        {
          message: t('plugin.params.running'),
          detail: plugin.manifest.name || plugin.id,
          blocking: true,
        },
        async () => {
          const contextData: any = {
            properties: params,
            interaction_data: {},
          };

          // Add interaction inputs (points & rectangles) to the parameter payload for python scripts
          inputs.forEach((inp) => {
            const key = inp.name || inp.id;
            if (key && pluginInteractionData[key]) {
              contextData.interaction_data[key] = pluginInteractionData[key];
            }
          });

          if (needsSelection) {
            contextData.selected_points = selectedNodeIds.map((id) => nodes[id]?.transform).filter(Boolean);
          }

          if (plugin.manifest.needs?.includes('robot_footprint')) {
            contextData.robot_footprint = useAppStore.getState().robotFootprint;
          }

          // Collect waypoint range if waypoint inputs are used
          let idsToConsume: string[] = [];
          const waypointInputs = inputs.filter((inp) => inp.type === 'waypoint');
          if (waypointInputs.length > 0) {
            const waypointIndices = waypointInputs
              .map((inp) => pluginInteractionData[inp.name || inp.id])
              .filter((idx) => idx !== undefined && idx !== null);

            if (waypointIndices.length > 0) {
              const rootNodeIds = useAppStore.getState().rootNodeIds;
              const minIdx = Math.min(...waypointIndices);
              const maxIdx = Math.max(...waypointIndices);
              idsToConsume = rootNodeIds.slice(minIdx, maxIdx + 1);
            }
          }

          const result = await useAppStore.getState().executeGeneratorPlugin({
            plugin,
            properties: params,
            interactionData: pluginInteractionData,
            placement:
              idsToConsume.length > 0 ? { type: 'replace_ids', ids: idsToConsume } : { type: 'use_insertion_target' },
          });

          if (result.success) {
            if (result.parentWaypointId) {
              useAppStore.getState().selectNodes([result.parentWaypointId]);
            } else if (result.annotationGroupId) {
              useAppStore.getState().selectAnnotationObjects([result.annotationGroupId]);
            } else if (result.customLayerIds.length > 0) {
              useAppStore.getState().setActiveCustomLayerId(result.customLayerIds[0]);
            }
            useAppStore.getState().setActiveTool('select');
          }
        },
      );
    } catch (err: any) {
      if (isPluginRunCancelled(err)) {
        void notify(t('pluginRun.cancelled'));
      } else {
        console.error('Plugin execution failed:', err);
        setErrorInfo(err.toString());
      }
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 flex flex-col h-full bg-surface-base border-l border-border-base">
      <div className="flex justify-between items-start mb-4 border-b border-border-base pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Settings2 className="size-icon-md text-primary-text" />
            <h2 className="text-title font-bold text-text-base leading-none">{plugin.manifest.name}</h2>
          </div>
          <p className="text-caption text-text-muted mt-1 leading-tight">
            {plugin.manifest.description || t('plugin.params.noDescription')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            title={t('plugin.params.reload')}
            onClick={async () => {
              try {
                const reloadPlugins = useAppStore.getState().reloadPlugins;
                await reloadPlugins();
              } catch (err) {
                void notify(t('plugin.params.reloadFailed', { error: String(err) }));
              }
            }}
            className="h-7 w-7 text-text-muted hover:text-primary-text"
          >
            <RefreshCcw className="size-icon-sm" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              const store = useAppStore.getState();
              store.setActiveTool('select');
              store.setActivePlugin(null);
              store.clearPluginInteractionData();
            }}
            className="h-7 w-7"
            title={t('common.close')}
          >
            <X className="size-icon-sm" />
          </Button>
        </div>
      </div>

      <div className="space-y-4 flex-1">
        {/* Step indicator for multi-input plugins */}
        {inputs.length > 1 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                {t('plugin.params.inputSteps')}
              </Label>
              <span className="text-caption text-text-muted">
                {activeInputIndex + 1} / {inputs.length}
              </span>
            </div>
            <div className="flex gap-1">
              {inputs.map((inp, idx) => {
                const key = inp.name || inp.id || '';
                const rawVal = pluginInteractionData[key];
                const hasData = Array.isArray(rawVal) ? rawVal.length > 0 : !!rawVal;
                const isActive = idx === activeInputIndex;
                return (
                  <Button
                    key={idx}
                    variant={isActive ? 'primary' : hasData ? 'secondary' : 'ghost'}
                    onClick={() => setActiveInputIndex(idx)}
                    className={cn(
                      'flex-1 py-1 px-1 h-auto text-caption',
                      isActive && 'bg-primary-base/20 border-primary-base text-primary-text',
                      hasData && !isActive && 'bg-status-success/10 border-status-success/30 text-status-success',
                      !isActive &&
                        !hasData &&
                        'bg-surface-group border-border-group text-text-muted hover:border-border-base',
                    )}
                    title={inp.label || key}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span
                        className={cn(
                          'w-4 h-4 rounded-full text-caption flex items-center justify-center font-bold',
                          isActive
                            ? 'bg-primary-base text-text-inverse'
                            : hasData
                              ? 'bg-status-success text-text-inverse'
                              : 'bg-surface-hover text-text-muted',
                        )}
                      >
                        {idx + 1}
                      </span>
                      <span className="truncate">
                        {inp.type === 'rectangle'
                          ? '▭'
                          : inp.type === 'points' || inp.type === 'point_list'
                            ? '⁝'
                            : inp.type === 'point'
                              ? '◉'
                              : '●'}
                      </span>
                    </div>
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        {/* Interaction Inputs */}
        {inputs.length > 0 &&
          inputs.map((inp, idx) => {
            const key = inp.name || inp.id;
            if (!key) return null;
            const isActiveStep = idx === activeInputIndex;
            const rawVal = pluginInteractionData[key];
            const hasData = Array.isArray(rawVal) ? rawVal.length > 0 : !!rawVal;
            return (
              <PluginInputEditor
                key={`input-${idx}`}
                input={inp}
                interactionData={pluginInteractionData[key]}
                onUpdate={(data) => updatePluginInteractionData(key, data)}
                mode="creation"
                index={idx}
                totalSteps={inputs.length}
                isActive={isActiveStep}
                hasData={hasData}
                decimalPrecision={decimalPrecision}
              />
            );
          })}

        {/* Properties */}
        {properties.length > 0 &&
          properties.map((prop, idx) => {
            const key = prop.name;
            if (!key) return null;
            return (
              <div key={`prop-container-${idx}`} className="mt-3 pt-3 border-t border-border-base">
                <PluginPropertyEditor
                  property={prop}
                  value={params[key]}
                  onChange={(val) => applyParams({ ...params, [key]: val })}
                />
              </div>
            );
          })}

        {properties.length > 0 && (
          <div className="mt-3 pt-3 border-t border-border-base space-y-2">
            <Label className="flex items-start gap-2 cursor-pointer">
              <Checkbox checked={isRemembered} onChange={(e) => setRemembered(e.target.checked)} className="mt-0.5" />
              <span className="flex flex-col">
                <span className="text-label text-text-base font-medium">{t('plugin.params.remember')}</span>
                <span className="text-caption text-text-muted leading-tight">{t('plugin.params.rememberHint')}</span>
              </span>
            </Label>
            <Button variant="ghost" size="sm" onClick={resetToDefaults} className="w-full">
              <RotateCcw className="size-icon-sm mr-2" />
              {t('plugin.params.resetToDefaults')}
            </Button>
          </div>
        )}

        {needsSelection && (
          <AlertBox title={t('plugin.params.needsSelection')} className="mt-4">
            {t('plugin.params.selectedCount', { count: selectedNodeIds.length })}
          </AlertBox>
        )}

        {errorInfo && (
          <AlertBox title={t('plugin.params.executionError')} variant="danger" className="mt-4">
            <div className="font-mono whitespace-pre-wrap break-all overflow-auto max-h-32">{errorInfo}</div>
          </AlertBox>
        )}
      </div>

      <div className="mt-auto pt-4 border-t border-border-base">
        <Button
          disabled={isExecuting || (needsSelection && selectedNodeIds.length === 0)}
          onClick={handleExecute}
          variant="primary"
          className="w-full"
        >
          {isExecuting ? (
            <RefreshCcw className="size-icon-sm animate-spin mr-2" />
          ) : (
            <Play
              className={cn(
                'size-icon-sm',
                'mr-2',
                !(needsSelection && selectedNodeIds.length === 0) && 'fill-current',
              )}
            />
          )}
          {isExecuting ? t('plugin.params.executing') : t('plugin.params.generate')}
        </Button>
      </div>
    </div>
  );
}
