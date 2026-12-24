import { useMemo } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { OptionValue, WaypointNode } from '../../../types/store';
import { PropertySectionHeader } from './PropertySectionHeader';
import { InspectorGroup } from './InspectorGroup';
import { BulkOptionFields } from './BulkOptionFields';
import { BulkTargetsNote } from './BulkTargetsNote';
import { resolveOptionsSchema } from '../../../utils/optionSchema';
import { waypointAttributeTargets } from '../../../utils/bulkAttributes';
import { useT } from '../../../hooks/useT';

interface CustomOptionsGroupProps {
  isMultiSelection: boolean;
  node: WaypointNode | null;
  handleUpdate: (id: string, updates: any) => void;
}

export function CustomOptionsGroup({ isMultiSelection, node, handleUpdate }: CustomOptionsGroupProps) {
  const t = useT();
  const rawOptionsSchema = useAppStore((state) => state.optionsSchema);
  // 値の表示・編集は ref を解決した実効スキーマで行う。定義そのものの編集は設定画面の役目。
  const optionsSchema = resolveOptionsSchema(rawOptionsSchema);
  const visibleAttributes = useAppStore((state) => state.visibleAttributes);
  const toggleAttributeVisibility = useAppStore((state) => state.toggleAttributeVisibility);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const nodes = useAppStore((state) => state.nodes);

  // Several selected: every waypoint they stand for (groups and generators give theirs).
  const targets = useMemo(
    () => (isMultiSelection ? waypointAttributeTargets(selectedNodeIds, nodes) : null),
    [isMultiSelection, selectedNodeIds, nodes],
  );
  const values = targets ? targets.targetIds.map((id) => nodes[id].options) : [node?.options];

  const handleChange = (name: string, value: OptionValue | undefined) => {
    if (isMultiSelection) {
      useAppStore.getState().setNodesOptions(selectedNodeIds, { [name]: value });
      return;
    }
    if (!node) return;
    const next = { ...(useAppStore.getState().nodes[node.id]?.options || {}) };
    if (value === undefined) delete next[name];
    else next[name] = value;
    handleUpdate(node.id, { options: next });
  };

  return (
    <InspectorGroup id="waypoint.options" title={t('inspector.customOptions')}>
      {!optionsSchema ? (
        <div className="text-label text-text-muted italic p-2 bg-surface-panel rounded-control border border-border-base">
          {t('inspector.noSchema')}
        </div>
      ) : (
        <>
          {targets && (
            <BulkTargetsNote
              targets={t('inspector.bulk.waypointTargets', { count: targets.targetIds.length })}
              skippedCount={targets.skippedIds.length}
            />
          )}
          <BulkOptionFields
            schema={optionsSchema}
            values={values}
            onChange={handleChange}
            editKey={isMultiSelection ? selectedNodeIds.join(',') : (node?.id ?? '')}
            renderTitle={(opt) => (
              <PropertySectionHeader
                title={
                  <>
                    {opt.label || opt.name}
                    {opt.required && (
                      <span className="text-danger-base ml-0.5" title={t('inspector.required')}>
                        *
                      </span>
                    )}
                    <span className="opacity-50 text-caption ml-1 uppercase font-normal">({opt.type})</span>
                  </>
                }
                isVisible={visibleAttributes.includes(`options.${opt.name}`)}
                onToggleVisible={() => toggleAttributeVisibility(`options.${opt.name}`)}
                toggleTitle={t('inspector.toggleOnCanvas', { name: opt.name })}
                className="mb-1"
              />
            )}
          />
        </>
      )}
    </InspectorGroup>
  );
}
