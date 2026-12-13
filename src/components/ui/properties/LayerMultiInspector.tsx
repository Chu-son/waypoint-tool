import { Eye, EyeOff, FolderPlus, Layers, Trash2 } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Button } from '../common/Button';
import { useT } from '../../../hooks/useT';
import { confirmRemoveLayerItems, groupLayerItems } from '../../../services/layerCommands';

/** Inspector for several items of the layer tree: what applies to all of them at once. */
export function LayerMultiInspector({ ids }: { ids: string[] }) {
  const t = useT();
  const layerGroups = useAppStore((state) => state.layerGroups);
  const mapLayers = useAppStore((state) => state.mapLayers);
  const customLayers = useAppStore((state) => state.customLayers);
  const setLayerItemsVisible = useAppStore((state) => state.setLayerItemsVisible);

  const visibleOf = (id: string) =>
    layerGroups[id]?.visible ??
    mapLayers.find((l) => l.id === id)?.visible ??
    customLayers.find((l) => l.id === id)?.visible ??
    true;
  const allVisible = ids.every(visibleOf);
  const groups = ids.filter((id) => layerGroups[id]).length;
  const maps = ids.filter((id) => mapLayers.some((l) => l.id === id)).length;

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 space-y-4">
      <div className="pb-3 border-b border-border-base">
        <h2 className="text-title font-bold text-text-base flex items-center gap-2">
          <Layers className="size-icon-md text-primary-text" />
          {t('inspector.layer.multiTitle', { count: ids.length })}
        </h2>
        <p className="text-caption text-text-muted mt-1">
          {t('inspector.layer.multiBreakdown', { maps, custom: ids.length - maps - groups, groups })}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        <Button variant="secondary" size="sm" className="h-7 text-caption gap-1.5" onClick={() => groupLayerItems(ids)}>
          <FolderPlus className="size-icon-sm" />
          {t('inspector.layer.group')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="h-7 text-caption gap-1.5"
          onClick={() => setLayerItemsVisible(ids, !allVisible)}
        >
          {allVisible ? <EyeOff className="size-icon-sm" /> : <Eye className="size-icon-sm" />}
          {allVisible ? t('inspector.layer.hideAll') : t('inspector.layer.showAll')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="h-7 text-caption gap-1.5 hover:text-danger-base"
          onClick={() => void confirmRemoveLayerItems(ids)}
        >
          <Trash2 className="size-icon-sm" />
          {t('inspector.layer.delete')}
        </Button>
      </div>
    </div>
  );
}
