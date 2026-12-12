import { useState, useEffect } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { Button } from '../common/Button';
import { AlertBox } from '../common/AlertBox';
import { PluginPropertyEditor } from '../plugins/PluginPropertyEditor';
import { PluginInputEditor } from '../plugins/PluginInputEditor';
import { PluginDataViewer } from '../common/PluginDataViewer';
import { GeneratorRegenerateConflictModal } from '../modals/GeneratorRegenerateConflictModal';
import { detectGeneratorModifications, computeGeneratorStash } from '../../../utils/generatorStashUtils';
import { flattenSourceSnapshot } from '../../../utils/pluginResult';
import { confirmAction } from '../../../services/notify';
import { Play, Settings2, RefreshCcw, BoxSelect, Undo2 } from 'lucide-react';
import { WaypointNode, GeneratorModificationSummary, GeneratorStash } from '../../../types/store';
import { InternalPropertiesSection } from './InternalPropertiesSection';
import { BasePoseSection } from './BasePoseSection';
import { InspectorGroup } from './InspectorGroup';
import { useSyncPluginInputs } from '../../../hooks/useSyncPluginInputs';

interface GeneratorNodePanelProps {
  node: WaypointNode;
  handleUpdate?: (id: string, updates: any) => void;
}

export function GeneratorNodePanel({ node }: GeneratorNodePanelProps) {
  const plugins = useAppStore((state) => state.plugins);
  const explodeGenerator = useAppStore((state) => state.explodeGenerator);
  const restoreGeneratorSource = useAppStore((state) => state.restoreGeneratorSource);
  const updatePluginInteractionData = useAppStore((state) => state.updatePluginInteractionData);
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData);
  const nodes = useAppStore((state) => state.nodes);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const runWithLoading = useAppStore((state) => state.runWithLoading);

  const [genParams, setGenParams] = useState<Record<string, any>>({});
  const [isExecuting, setIsExecuting] = useState(false);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [modificationSummary, setModificationSummary] = useState<GeneratorModificationSummary | null>(null);

  const pluginId = node.plugin_id || '';
  const plugin = plugins[pluginId];
  const sourceSnapshot = node.source_snapshot;
  const sourcePointCount = sourceSnapshot ? flattenSourceSnapshot(sourceSnapshot).length : 0;
  // 範囲は初回実行時に固定済みで、再生成では選び直せない
  const rangeFrozen = !!sourceSnapshot && !!plugin?.manifest.needs?.includes('waypoint_range');

  const handleRestoreSource = async () => {
    if (detectGeneratorModifications(node, nodes).hasModifications) {
      const confirmed = await confirmAction('ジェネレーター内の手動編集は破棄されます。元の状態に戻しますか？', {
        title: 'Restore Original',
      });
      if (!confirmed) return;
    }
    restoreGeneratorSource(node.id);
  };

  const restoreButton = sourceSnapshot && (
    <Button
      variant="secondary"
      onClick={handleRestoreSource}
      className="w-full gap-2"
      title="Replace this generator with the original waypoints (groups included)"
    >
      <Undo2 className="size-icon-sm" />
      元に戻す (Restore Original)
    </Button>
  );

  useEffect(() => {
    if (node.generator_params?.properties) setGenParams({ ...node.generator_params.properties });
  }, [node.id]);
  useSyncPluginInputs(node.id, plugin?.manifest.inputs, node.generator_params?.interaction_data);

  useEffect(() => {
    useAppStore.getState().setPluginActiveProperties(genParams);
  }, [genParams, node.id]);

  const doRegenerate = async (stashToApply?: GeneratorStash) => {
    if (!plugin) return;
    setIsExecuting(true);
    try {
      await runWithLoading(
        {
          message: 'ウェイポイントを再生成中...',
          detail: plugin.manifest.name || plugin.id,
          blocking: true,
        },
        async () => {
          const filteredInteractionData: Record<string, any> = {};
          plugin.manifest.inputs?.forEach((inp) => {
            const key = inp.name || inp.id;
            if (key && pluginInteractionData[key]) {
              filteredInteractionData[key] = pluginInteractionData[key];
            }
          });

          await useAppStore.getState().executeGeneratorPlugin({
            plugin,
            properties: genParams,
            interactionData: filteredInteractionData,
            existingExecutionId: node.source_execution_id,
            targetParentWaypointId: node.id,
            stashToApply,
          });
        },
      );
    } catch (err: any) {
      console.error('Generator regeneration failed:', err);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRegenerateClick = () => {
    if (!plugin) return;
    const summary = detectGeneratorModifications(node, nodes);
    if (summary.hasModifications) {
      setModificationSummary(summary);
      setIsConflictModalOpen(true);
    } else {
      doRegenerate();
    }
  };

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 flex flex-col h-full">
      <div className="mb-4 pb-3 border-b border-border-base">
        <h2 className="text-title font-bold text-accent-generator mb-1 flex items-center gap-2">
          <Settings2 className="size-icon-md" /> Generator Node
        </h2>
        <p className="text-caption text-text-muted font-mono break-all">{node.id}</p>
      </div>

      {plugin ? (
        <div className="space-y-4 flex-1">
          <InspectorGroup id="generator.parameters" title={plugin.manifest.name} bodyClassName="space-y-4">
            {plugin.manifest.properties?.map((prop, idx) => {
              const key = prop.name;
              if (!key) return null;
              return (
                <PluginPropertyEditor
                  key={`prop-${idx}`}
                  property={prop}
                  value={genParams[key]}
                  onChange={(val) => setGenParams((prev) => ({ ...prev, [key]: val }))}
                />
              );
            })}

            {rangeFrozen && (
              <p className="text-caption text-text-muted">
                元の点: {sourcePointCount} 点（固定。「元に戻す」でグループごと元の状態に戻せます）
              </p>
            )}

            {plugin.manifest.inputs?.map((inp, idx) => {
              const key = inp.name || inp.id;
              if (!key) return null;
              // 元の点は初回実行時に固定済み。再生成では選択し直せないので入力を出さない。
              if (rangeFrozen && inp.type === 'waypoint') return null;

              return (
                <PluginInputEditor
                  key={`input-${idx}`}
                  input={inp}
                  interactionData={pluginInteractionData[key]}
                  onUpdate={(data) => {
                    updatePluginInteractionData(key, data);
                  }}
                  mode="edit"
                  decimalPrecision={decimalPrecision}
                />
              );
            })}
          </InspectorGroup>

          <BasePoseSection domain="node" id={node.id} />

          {/* Internal Properties (Read-only Metadata) */}
          <InternalPropertiesSection
            data={node.plugin_data}
            viewerTitle="Waypoint Plugin Data"
            modalTitle={`ジェネレーター: ${plugin?.manifest.name || 'Waypoint Generator'}`}
            modalSubtitle={`ノードID: ${node.id} • 内部メタデータ (Read-only)`}
          />

          <div className="pt-4 mt-6 border-t border-border-base space-y-2">
            <Button variant="primary" disabled={isExecuting} onClick={handleRegenerateClick} className="w-full gap-2">
              {isExecuting ? (
                <RefreshCcw className="size-icon-sm animate-spin" />
              ) : (
                <Play className="size-icon-sm fill-current" />
              )}
              {isExecuting ? 'Re-Generating...' : 'Re-Generate Path'}
            </Button>
            {restoreButton}
            <Button
              variant="danger"
              onClick={async () => {
                const { DialogAPI } = await import('../../../api');
                const confirmed = await DialogAPI.ask(
                  'Are you sure you want to explode this generator? This will convert it into independent manual waypoints and cannot be undone.',
                  { title: 'Explode Generator', kind: 'warning' },
                );
                if (confirmed) {
                  explodeGenerator(node.id);
                }
              }}
              className="w-full gap-2"
              title="Explode into individual manual waypoints"
            >
              <BoxSelect className="size-icon-sm" />
              Explode to Waypoints
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 flex-1">
          <AlertBox variant="warning" title="プラグイン未ロード">
            プラグイン "{pluginId || '(未指定)'}" が見つからないか、読み込まれていません。
            パラメータの再編集・再生成・基準位置の調整はできませんが、独立したWaypointへの展開 (Explode) は可能です。
          </AlertBox>

          {node.plugin_data && Object.keys(node.plugin_data).length > 0 && (
            <PluginDataViewer data={node.plugin_data} title="保存された内部データ" defaultExpanded={true} />
          )}

          <div className="pt-4 border-t border-border-base space-y-2">
            {restoreButton}
            <Button
              variant="danger"
              onClick={async () => {
                const { DialogAPI } = await import('../../../api');
                const confirmed = await DialogAPI.ask(
                  'このジェネレーターを個別ウェイポイントに展開しますか？元に戻すことはできません。',
                  { title: 'Explode Generator', kind: 'warning' },
                );
                if (confirmed) {
                  explodeGenerator(node.id);
                }
              }}
              className="w-full gap-2"
              title="個別ウェイポイントに展開"
            >
              <BoxSelect className="size-icon-sm" />
              個別ウェイポイントに展開 (Explode to Waypoints)
            </Button>
          </div>
        </div>
      )}

      {modificationSummary && (
        <GeneratorRegenerateConflictModal
          isOpen={isConflictModalOpen}
          onClose={() => setIsConflictModalOpen(false)}
          summary={modificationSummary}
          generatorName={node.name || plugin?.manifest?.name}
          onDiscardAndRegenerate={() => {
            setIsConflictModalOpen(false);
            doRegenerate(undefined);
          }}
          onStashAndRegenerate={() => {
            setIsConflictModalOpen(false);
            const stash = computeGeneratorStash(node, nodes);
            doRegenerate(stash);
          }}
        />
      )}
    </div>
  );
}
