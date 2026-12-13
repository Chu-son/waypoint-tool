import { useMemo } from 'react';
import { BoxSelect, Folder, Unlink } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Button } from '../common/Button';
import { descendantLayerIds, idsHiddenByGroups } from '../../../utils/layerTree';
import { confirmRemoveLayerItems, ungroupLayerItems } from '../../../services/layerCommands';
import { LayerGroupPoseSection } from './LayerGroupPoseSection';
import { LayerInspectorHeader } from './LayerInspectorHeader';
import { useT } from '../../../hooks/useT';

/** Inspector of one layer group: name, visibility, what it holds. */
export function LayerGroupInspector({ id }: { id: string }) {
  const t = useT();
  const rootLayerIds = useAppStore((state) => state.rootLayerIds);
  const layerGroups = useAppStore((state) => state.layerGroups);
  const mapLayers = useAppStore((state) => state.mapLayers);
  const renameLayerGroup = useAppStore((state) => state.renameLayerGroup);
  const setLayerGroupVisible = useAppStore((state) => state.setLayerGroupVisible);
  const setSelection = useAppStore((state) => state.setSelection);

  const tree = useMemo(() => ({ rootLayerIds, layerGroups }), [rootLayerIds, layerGroups]);
  const group = layerGroups[id];
  const contents = useMemo(() => (group ? descendantLayerIds(tree, id) : []), [tree, id, group]);
  const hiddenByAncestor = useMemo(() => idsHiddenByGroups(tree).has(id), [tree, id]);
  if (!group) return null;

  const mapCount = contents.filter((c) => mapLayers.some((l) => l.id === c)).length;
  const subgroupCount = group.children_ids.filter((c) => layerGroups[c]).length;

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 space-y-4">
      <LayerInspectorHeader
        icon={<Folder className="size-icon-md text-accent-anchor" />}
        kind={t('inspector.layer.kindGroup')}
        name={group.name}
        onRename={(name) => renameLayerGroup(id, name)}
        visible={group.visible}
        hiddenByAncestor={hiddenByAncestor}
        onToggleVisible={() => setLayerGroupVisible(id, !group.visible)}
        onRemove={() => void confirmRemoveLayerItems([id])}
      />

      <div className="space-y-2">
        <p className="text-caption text-text-muted">
          {t('inspector.layer.groupContents', {
            count: contents.length,
            maps: mapCount,
            custom: contents.length - mapCount,
          })}
          {subgroupCount > 0 && t('inspector.layer.subgroups', { count: subgroupCount })}
        </p>
        <p className="text-caption text-text-muted/80">{t('inspector.layer.groupHint')}</p>
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            className="h-7 text-caption gap-1"
            disabled={contents.length === 0}
            onClick={() => setSelection({ type: 'layers', ids: contents, selectedObjectId: null })}
          >
            <BoxSelect className="size-icon-sm" />
            {t('inspector.layer.selectContents')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="h-7 text-caption gap-1"
            onClick={() => ungroupLayerItems([id])}
          >
            <Unlink className="size-icon-sm" />
            {t('tree.menu.ungroup')}
          </Button>
        </div>
      </div>

      <LayerGroupPoseSection groupId={id} />
    </div>
  );
}
