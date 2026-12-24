import { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { GeneratorNodePanel } from './GeneratorNodePanel';
import { PipelineInspector } from './PipelineInspector';
import { GroupNodePanel } from './GroupNodePanel';
import { IndexGroup } from './IndexGroup';
import { TransformGroup } from './TransformGroup';
import { RelativeTransformGroup } from './RelativeTransformGroup';
import { AnchorTransformGroup } from './AnchorTransformGroup';
import { CustomOptionsGroup } from './CustomOptionsGroup';
import { ElementCopyContextMenu } from './ElementCopyContextMenu';
import type { ElementCopyField } from '../../../types/ui';
import { EmptyState } from '../common/EmptyState';
import { InspectorFocusToggle } from './InspectorFocusToggle';
import { Anchor } from 'lucide-react';
import { quaternionToYaw, yawToQuaternion, calculateAnchorRelativeTransform } from '../../../utils/transformUtils';
import { collectDescendantIds, getActiveWaypointIds, getPreviousRouteWaypointId } from '../../../utils/treeUtils';
import { WaypointNode } from '../../../types/store';
import { useT } from '../../../hooks/useT';
import { waypointDisplayName } from '../../../utils/waypointName';
import { WaypointNameGroup } from './WaypointNameGroup';
import { AttributeClipboardBar } from './AttributeClipboardBar';

export function PropertiesPanel() {
  const t = useT();
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const nodes = useAppStore((state) => state.nodes);
  const rootNodeIds = useAppStore((state) => state.rootNodeIds);
  const updateNode = useAppStore((state) => state.updateNode);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);
  const anchorNodeId = useAppStore((state) => state.anchorNodeId);
  const elementCopyState = useAppStore((state) => state.elementCopyState);

  const [copyMenuState, setCopyMenuState] = useState<{
    field: ElementCopyField;
    position: { x: number; y: number };
  } | null>(null);

  // グループまたはジェネレーターノードとその子孫が一括選択されているかを判定
  const selectedGroupNode = useMemo(() => {
    if (selectedNodeIds.length === 0) return null;
    if (selectedNodeIds.length === 1) {
      const n = nodes[selectedNodeIds[0]];
      return n && (n.type === 'manual_group' || n.type === 'group') ? n : null;
    }
    const firstNode = nodes[selectedNodeIds[0]];
    if (firstNode && (firstNode.type === 'manual_group' || firstNode.type === 'group')) {
      const descendants = new Set(collectDescendantIds(firstNode.id, nodes));
      const allAreDescendants = selectedNodeIds.slice(1).every((id) => descendants.has(id));
      if (allAreDescendants) return firstNode;
    }
    return null;
  }, [selectedNodeIds, nodes]);

  const selectedGeneratorNode = useMemo(() => {
    if (selectedNodeIds.length === 0) return null;
    if (selectedNodeIds.length === 1) {
      const n = nodes[selectedNodeIds[0]];
      return n?.type === 'generator' ? n : null;
    }
    const firstNode = nodes[selectedNodeIds[0]];
    if (firstNode?.type === 'generator') {
      const descendants = new Set(collectDescendantIds(firstNode.id, nodes));
      const allAreDescendants = selectedNodeIds.slice(1).every((id) => descendants.has(id));
      if (allAreDescendants) return firstNode;
    }
    return null;
  }, [selectedNodeIds, nodes]);

  const isMultiSelection = !selectedGroupNode && !selectedGeneratorNode && selectedNodeIds.length > 1;
  const rawNode = isMultiSelection ? null : selectedGroupNode || selectedGeneratorNode || nodes[selectedNodeIds[0]];
  const anchorNode = anchorNodeId ? nodes[anchorNodeId] : null;

  // プレビュー状態のノードを計算（Element Copy Preview 中）
  const node = useMemo(() => {
    const isTarget = elementCopyState && (elementCopyState.previewNodeId || selectedNodeIds[0]) === rawNode?.id;
    if (!rawNode || !elementCopyState || !isTarget || !rawNode.transform) {
      return rawNode;
    }
    const copyNode: WaypointNode = JSON.parse(JSON.stringify(rawNode));
    const tf = copyNode.transform!;

    if (elementCopyState.coordSystem === 'world') {
      switch (elementCopyState.field) {
        case 'x':
          tf.x = elementCopyState.value;
          break;
        case 'y':
          tf.y = elementCopyState.value;
          break;
        case 'z':
          tf.z = elementCopyState.value;
          break;
        case 'yaw': {
          const q = yawToQuaternion(elementCopyState.value);
          tf.qx = q.qx;
          tf.qy = q.qy;
          tf.qz = q.qz;
          tf.qw = q.qw;
          break;
        }
      }
    } else if (anchorNode && anchorNode.transform) {
      const ax = anchorNode.transform.x ?? 0;
      const ay = anchorNode.transform.y ?? 0;
      const az = anchorNode.transform.z ?? 0;
      const aYaw = quaternionToYaw(anchorNode.transform);
      const cx = tf.x ?? 0;
      const cy = tf.y ?? 0;

      switch (elementCopyState.field) {
        case 'x': {
          const dx = cx - ax,
            dy = cy - ay;
          const curRelY = -dx * Math.sin(aYaw) + dy * Math.cos(aYaw);
          tf.x = ax + (elementCopyState.value * Math.cos(aYaw) - curRelY * Math.sin(aYaw));
          tf.y = ay + (elementCopyState.value * Math.sin(aYaw) + curRelY * Math.cos(aYaw));
          break;
        }
        case 'y': {
          const dx = cx - ax,
            dy = cy - ay;
          const curRelX = dx * Math.cos(aYaw) + dy * Math.sin(aYaw);
          tf.x = ax + (curRelX * Math.cos(aYaw) - elementCopyState.value * Math.sin(aYaw));
          tf.y = ay + (curRelX * Math.sin(aYaw) + elementCopyState.value * Math.cos(aYaw));
          break;
        }
        case 'z': {
          tf.z = az + elementCopyState.value;
          break;
        }
        case 'yaw': {
          const newYaw = aYaw + elementCopyState.value;
          const q = yawToQuaternion(newYaw);
          tf.qx = q.qx;
          tf.qy = q.qy;
          tf.qz = q.qz;
          tf.qw = q.qw;
          break;
        }
      }
    }

    return copyNode;
  }, [rawNode, elementCopyState, anchorNode]);

  // The number on the route; -1 for a suppressed waypoint, which has none.
  const routeWaypointIds = useMemo(() => getActiveWaypointIds(rootNodeIds, nodes), [rootNodeIds, nodes]);
  const nodeIndex = node ? routeWaypointIds.indexOf(node.id) : -1;
  const prevRouteWaypointId = useMemo(
    () => (node ? getPreviousRouteWaypointId(rootNodeIds, nodes, node.id) : null),
    [rootNodeIds, nodes, node],
  );

  useEffect(() => {
    if (isMultiSelection || node?.type !== 'generator') {
      useAppStore.getState().clearPluginInteractionData();
    }
  }, [node?.id, isMultiSelection]);

  if (selectedNodeIds.length === 0 || (!isMultiSelection && !node)) {
    return (
      <div className="flex-1 overflow-y-auto w-full p-4 space-y-4">
        <EmptyState message={t('inspector.none')} />
        <InspectorFocusToggle />
      </div>
    );
  }

  const handleUpdate = (id: string, updates: any) => {
    updateNode(id, updates);
  };

  const handleContextMenuLabel = (field: ElementCopyField, e: React.MouseEvent) => {
    setCopyMenuState({
      field,
      position: { x: e.clientX, y: e.clientY },
    });
  };

  // コピー中の値計算
  let worldValForContextMenu = 0;
  let anchorRelValForContextMenu: number | undefined = undefined;

  if (copyMenuState && rawNode && rawNode.transform) {
    const tf = rawNode.transform;
    if (copyMenuState.field === 'x') worldValForContextMenu = tf.x ?? 0;
    if (copyMenuState.field === 'y') worldValForContextMenu = tf.y ?? 0;
    if (copyMenuState.field === 'z') worldValForContextMenu = tf.z ?? 0;
    if (copyMenuState.field === 'yaw') worldValForContextMenu = quaternionToYaw(tf);

    if (anchorNode && anchorNode.transform) {
      const rel = calculateAnchorRelativeTransform(tf, anchorNode.transform);
      if (copyMenuState.field === 'x') anchorRelValForContextMenu = rel.relX;
      else if (copyMenuState.field === 'y') anchorRelValForContextMenu = rel.relY;
      else if (copyMenuState.field === 'z') anchorRelValForContextMenu = rel.relZ;
      else if (copyMenuState.field === 'yaw') anchorRelValForContextMenu = rel.relYaw;
    }
  }

  // --------------------------------------------------------------------------
  // PIPELINE GENERATED NODE UI
  // --------------------------------------------------------------------------
  if (!isMultiSelection && node?.pipeline_metadata) {
    return <PipelineInspector pipelineMetadata={node.pipeline_metadata} targetNodeId={node.id} />;
  }

  // --------------------------------------------------------------------------
  // GROUP NODE UI
  // --------------------------------------------------------------------------
  if (!isMultiSelection && node && (node.type === 'manual_group' || node.type === 'group')) {
    return <GroupNodePanel node={node} />;
  }

  // --------------------------------------------------------------------------
  // GENERATOR NODE UI
  // --------------------------------------------------------------------------
  if (!isMultiSelection && node?.type === 'generator') {
    return <GeneratorNodePanel node={node} handleUpdate={handleUpdate} />;
  }

  // --------------------------------------------------------------------------
  // MANUAL NODE UI
  // --------------------------------------------------------------------------
  return (
    <div className="flex-1 overflow-y-auto w-full p-4">
      <div className="mb-4">
        <h2 className="text-title font-bold text-text-base mb-1 flex items-baseline gap-1.5 min-w-0">
          {isMultiSelection ? (
            t('inspector.wp.multi', { count: selectedNodeIds.length })
          ) : (
            <>
              <span className="truncate">{waypointDisplayName(node)}</span>
              <span className="shrink-0 font-mono font-normal text-label text-text-muted">
                [{nodeIndex >= 0 ? nodeIndex + indexStartIndex : '—'}]
              </span>
            </>
          )}
        </h2>
        {!isMultiSelection && (
          <p className="text-label text-text-muted font-mono break-all flex items-center gap-1">
            {node?.id}
            {anchorNodeId === node?.id && (
              <span className="text-accent-anchor font-sans text-label bg-accent-anchor/20 border border-accent-anchor/40 px-1.5 py-0.5 rounded-control flex items-center gap-1">
                <Anchor className="size-icon-sm shrink-0" />
                {t('inspector.wp.anchor')}
              </span>
            )}
          </p>
        )}
      </div>

      <div className="space-y-4">
        <AttributeClipboardBar />

        {!isMultiSelection && node && <WaypointNameGroup node={node} />}

        <IndexGroup isMultiSelection={isMultiSelection} nodeIndex={nodeIndex} />

        <TransformGroup
          isMultiSelection={isMultiSelection}
          node={node}
          handleUpdate={handleUpdate}
          onContextMenuLabel={handleContextMenuLabel}
          isCopyingField={(field) => elementCopyState?.field === field && elementCopyState.coordSystem === 'world'}
        />

        {!isMultiSelection && anchorNode && anchorNode.id !== node?.id && node && (
          <AnchorTransformGroup
            node={node}
            anchorNode={anchorNode}
            handleUpdate={handleUpdate}
            onContextMenuLabel={handleContextMenuLabel}
            isCopyingField={(field) => elementCopyState?.field === field && elementCopyState.coordSystem === 'anchor'}
          />
        )}

        {!isMultiSelection && node && prevRouteWaypointId && nodes[prevRouteWaypointId] && (
          <RelativeTransformGroup node={node} prevNode={nodes[prevRouteWaypointId]} handleUpdate={handleUpdate} />
        )}

        <CustomOptionsGroup isMultiSelection={isMultiSelection} node={node} handleUpdate={handleUpdate} />
      </div>

      {copyMenuState && (
        <ElementCopyContextMenu
          field={copyMenuState.field}
          worldValue={worldValForContextMenu}
          anchorRelValue={anchorRelValForContextMenu}
          anchorAvailable={!!anchorNode && anchorNode.id !== node?.id}
          position={copyMenuState.position}
          onClose={() => setCopyMenuState(null)}
        />
      )}
    </div>
  );
}
