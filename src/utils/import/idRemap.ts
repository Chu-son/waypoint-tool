import { v4 as uuidv4 } from 'uuid';
import type { AnnotationGroup, AnnotationObject } from '../../types/annotation';
import type {
  CustomLayer,
  ExportRegion,
  LayerGroup,
  LayerVisibilitySet,
  MapSource,
  ProjectMapLayer,
} from '../../types/layer';
import type { PipelineMetadata } from '../../types/pipeline';
import type { WaypointNode, WaypointSuppressionSet } from '../../types/waypoint';
import { remapHierarchicalIds } from '../mapElementTreeUtils';
import { normalizeLayerTree, type LayerTree } from '../layerTree';

/**
 * 取り込み元プロジェクトのデータを今のプロジェクトへ足すときの ID 付け替え。
 * 取り込み元と今のプロジェクトは、片方をコピーして作られている場合など ID が衝突しうるため、
 * 取り込むものはすべて新しい ID を振り、それを指している参照（子・親・ソース・レイヤー順・表示セットなど）も付け替える。
 */

/** 生成実行 ID（`source_execution_id` など）を、同じ元 ID なら同じ新 ID に付け替える関数。 */
export type ExecutionIdRemapper = (id: string) => string;

export function createExecutionIdRemapper(): ExecutionIdRemapper {
  const issued = new Map<string, string>();
  return (id) => {
    let next = issued.get(id);
    if (!next) {
      next = uuidv4();
      issued.set(id, next);
    }
    return next;
  };
}

function remapPipelineMetadata(meta: PipelineMetadata, remapExec: ExecutionIdRemapper): PipelineMetadata {
  return {
    ...meta,
    pipeline_execution_id: remapExec(meta.pipeline_execution_id),
    step_execution_id: remapExec(meta.step_execution_id),
  };
}

/** `source_execution_id` と `pipeline_metadata` の実行 ID を付け替える（元のオブジェクトは変更しない）。 */
function remapExecutionFields<T extends { source_execution_id?: string; pipeline_metadata?: PipelineMetadata }>(
  item: T,
  remapExec: ExecutionIdRemapper,
): T {
  const next = { ...item };
  if (next.source_execution_id) next.source_execution_id = remapExec(next.source_execution_id);
  if (next.pipeline_metadata) next.pipeline_metadata = remapPipelineMetadata(next.pipeline_metadata, remapExec);
  return next;
}

export interface RemappedNodes {
  nodes: Record<string, WaypointNode>;
  rootNodeIds: string[];
  waypointSuppressionSets: WaypointSuppressionSet[];
  /** 旧抑制セット ID → 新 ID。エクスポートプロファイルの参照付け替えに使う。 */
  suppressionSetIdMap: Map<string, string>;
  /** 旧ノード ID → 新 ID。 */
  nodeIdMap: ReadonlyMap<string, string>;
}

/** ルートから辿れるノードだけを新しい ID で複製し、抑制セットのキーも付け替える。 */
export function remapNodes(
  rootNodeIds: readonly string[],
  nodes: Record<string, WaypointNode>,
  remapExec: ExecutionIdRemapper,
  suppressionSets: readonly WaypointSuppressionSet[] = [],
): RemappedNodes {
  const result = remapHierarchicalIds([...rootNodeIds], nodes, {
    onCloneItem: (cloned) => {
      if (cloned.source_execution_id) cloned.source_execution_id = remapExec(cloned.source_execution_id);
      if (cloned.pipeline_metadata)
        cloned.pipeline_metadata = remapPipelineMetadata(cloned.pipeline_metadata, remapExec);
    },
  });
  const suppressionSetIdMap = new Map<string, string>();
  const waypointSuppressionSets = suppressionSets.map((set) => {
    const id = uuidv4();
    suppressionSetIdMap.set(set.id, id);
    const suppressed: Record<string, boolean> = {};
    Object.entries(set.suppressed).forEach(([nodeId, value]) => {
      const mapped = result.idMap.get(nodeId);
      if (mapped) suppressed[mapped] = value;
    });
    return { ...set, id, suppressed };
  });
  return {
    nodes: result.newItems,
    rootNodeIds: result.newTopLevelIds,
    waypointSuppressionSets,
    suppressionSetIdMap,
    nodeIdMap: result.idMap,
  };
}

export interface RemappedAnnotations {
  objects: AnnotationObject[];
  groups: Record<string, AnnotationGroup>;
  rootIds: string[];
}

/** アノテーションのオブジェクトとグループに新しい ID を振り、`children_ids` / `parent_id` / `group_id` を付け替える。 */
export function remapAnnotations(
  objects: readonly AnnotationObject[],
  groups: Record<string, AnnotationGroup>,
  rootIds: readonly string[],
  remapExec: ExecutionIdRemapper,
): RemappedAnnotations {
  const idMap = new Map<string, string>();
  objects.forEach((o) => idMap.set(o.id, uuidv4()));
  Object.keys(groups).forEach((id) => idMap.set(id, uuidv4()));
  const mapId = (id: string): string | undefined => idMap.get(id);
  const mapIds = (ids: readonly string[]): string[] => ids.map(mapId).filter((id): id is string => id !== undefined);

  const newObjects = objects.map((o) => {
    const next = remapExecutionFields({ ...o, id: mapId(o.id)! }, remapExec);
    next.group_id = o.group_id ? mapId(o.group_id) : undefined;
    return next as AnnotationObject;
  });

  const newGroups: Record<string, AnnotationGroup> = {};
  Object.values(groups).forEach((g) => {
    const id = mapId(g.id)!;
    const next = remapExecutionFields({ ...g, id }, remapExec);
    next.children_ids = mapIds(g.children_ids ?? []);
    next.parent_id = g.parent_id ? mapId(g.parent_id) : undefined;
    newGroups[id] = next;
  });

  return { objects: newObjects, groups: newGroups, rootIds: mapIds(rootIds) };
}

export interface RemappedMaps {
  mapSources: MapSource[];
  mapLayers: ProjectMapLayer[];
  customLayers: CustomLayer[];
  /** 取り込んだレイヤー（マップとカスタム）とグループのツリー。グループ構成は取り込み元のまま。 */
  rootLayerIds: string[];
  layerGroups: Record<string, LayerGroup>;
  layerVisibilitySets: LayerVisibilitySet[];
  /** 旧表示セット ID → 新 ID。エクスポートプロファイルの参照付け替えに使う。 */
  visibilitySetIdMap: Map<string, string>;
}

/** マップ（ソースとインスタンス）、カスタムレイヤー、レイヤーのツリー、レイヤー表示セットを新しい ID で複製する。 */
export function remapMaps(
  mapSources: readonly MapSource[],
  mapLayers: readonly ProjectMapLayer[],
  customLayers: readonly CustomLayer[],
  layerTree: LayerTree,
  visibilitySets: readonly LayerVisibilitySet[],
  remapExec: ExecutionIdRemapper,
): RemappedMaps {
  const sourceIdMap = new Map(mapSources.map((s) => [s.id, uuidv4()]));
  // レイヤーとグループの ID を同じ表で振り直す（ツリーと表示セットはどちらも両方を参照する）。
  const layerIdMap = new Map<string, string>();
  mapLayers.forEach((l) => layerIdMap.set(l.id, uuidv4()));
  customLayers.forEach((l) => layerIdMap.set(l.id, uuidv4()));
  Object.keys(layerTree.layerGroups).forEach((id) => layerIdMap.set(id, uuidv4()));

  const newSources = mapSources.map((s) => ({ ...s, id: sourceIdMap.get(s.id)! }));
  const newLayers: ProjectMapLayer[] = mapLayers
    .filter((l) => sourceIdMap.has(l.sourceId))
    .map((l) => ({
      ...structuredClone(l),
      id: layerIdMap.get(l.id)!,
      sourceId: sourceIdMap.get(l.sourceId)!,
    }));
  const newCustomLayers = customLayers.map((l) =>
    remapExecutionFields({ ...structuredClone(l), id: layerIdMap.get(l.id)! }, remapExec),
  ) as CustomLayer[];

  const importedLayerIds = [...newLayers.map((l) => l.id), ...newCustomLayers.map((l) => l.id)];
  const mapId = (id: string) => layerIdMap.get(id) ?? id;
  const remappedGroups = Object.fromEntries(
    Object.values(layerTree.layerGroups).map((g) => {
      const id = mapId(g.id);
      return [id, { ...g, id, children_ids: g.children_ids.map(mapId) }];
    }),
  );
  // 取り込まれなかったレイヤーへの参照は外し、ツリーに載っていないレイヤーは先頭に足す。
  const tree = normalizeLayerTree(
    { rootLayerIds: layerTree.rootLayerIds.map(mapId), layerGroups: remappedGroups },
    importedLayerIds,
  );
  const importedIds = new Set([...importedLayerIds, ...Object.keys(tree.layerGroups)]);

  const visibilitySetIdMap = new Map<string, string>();
  const newSets = visibilitySets.map((set) => {
    const id = uuidv4();
    visibilitySetIdMap.set(set.id, id);
    const visibility: Record<string, boolean> = {};
    Object.entries(set.visibility).forEach(([layerId, visible]) => {
      const mapped = layerIdMap.get(layerId);
      if (mapped && importedIds.has(mapped)) visibility[mapped] = visible;
    });
    return { ...set, id, visibility };
  });

  return {
    mapSources: newSources,
    mapLayers: newLayers,
    customLayers: newCustomLayers,
    rootLayerIds: tree.rootLayerIds,
    layerGroups: tree.layerGroups,
    layerVisibilitySets: newSets,
    visibilitySetIdMap,
  };
}

export interface RemappedRegions {
  regions: ExportRegion[];
  /** 旧リージョン ID → 新 ID。 */
  idMap: Map<string, string>;
}

export function remapExportRegions(regions: readonly ExportRegion[]): RemappedRegions {
  const idMap = new Map<string, string>();
  const next = regions.map((r) => {
    const id = uuidv4();
    idMap.set(r.id, id);
    return { ...structuredClone(r), id };
  });
  return { regions: next, idMap };
}
