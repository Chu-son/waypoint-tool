import {
  Bookmark,
  Code2,
  Copy,
  Crop,
  Eye,
  EyeOff,
  FolderOutput,
  FolderPlus,
  Link2,
  Pencil,
  Settings2,
  Trash2,
  Unlink,
  Unlink2,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from '../common/ContextMenu';
import { useAppStore } from '../../../stores/appStore';
import { confirmRemoveLayerItems, groupLayerItems, ungroupLayerItems } from '../../../services/layerCommands';
import { parentOf } from '../../../utils/layerTree';
import { useT } from '../../../hooks/useT';
import { TREE_MENU_SHORTCUT } from '../trees/core/treeMenuShortcuts';

export interface LayerMenuState {
  /** The item the menu was opened on; null for the empty area of the tree. */
  id: string | null;
  x: number;
  y: number;
}

interface LayerTreeContextMenuProps {
  menu: LayerMenuState;
  onClose: () => void;
  onRename: (id: string) => void;
  onToggleVectorEdit: (id: string) => void;
}

/**
 * Context menu of the layer tree, in the order of the tree standard (docs/RULES.md): main action, rename,
 * duplicate, grouping, visibility, then delete.
 */
export function LayerTreeContextMenu({ menu, onClose, onRename, onToggleVectorEdit }: LayerTreeContextMenuProps) {
  const data = useAppStore(
    useShallow((s) => ({
      rootLayerIds: s.rootLayerIds,
      layerGroups: s.layerGroups,
      mapLayers: s.mapLayers,
      customLayers: s.customLayers,
      selection: s.selection,
      isMapEditMode: s.isMapEditMode,
      activeCustomLayerId: s.activeCustomLayerId,
    })),
  );
  const t = useT();
  // Actions are stable; the menu reads the state it shows from `data`.
  const store = useAppStore.getState();
  const state = { ...store, ...data };

  if (menu.id === null) {
    return (
      <ContextMenu x={menu.x} y={menu.y} onClose={onClose}>
        <ContextMenuItem
          icon={<FolderPlus className="size-icon-sm text-accent-anchor" />}
          onSelect={() => state.addLayerGroup()}
        >
          {t('layers.menu.newGroup')}
        </ContextMenuItem>
      </ContextMenu>
    );
  }

  const id = menu.id;
  const selected = state.selection.type === 'layers' ? state.selection.ids : [];
  const ids = selected.includes(id) ? selected : [id];
  const isMulti = ids.length > 1;
  const count = ids.length;

  const group = state.layerGroups[id];
  const map = state.mapLayers.find((l) => l.id === id);
  const custom = state.customLayers.find((l) => l.id === id);
  const parentId = parentOf(state, id) ?? null;
  const allVisible = ids.every(
    (i) =>
      state.layerGroups[i]?.visible ??
      state.mapLayers.find((l) => l.id === i)?.visible ??
      state.customLayers.find((l) => l.id === i)?.visible ??
      true,
  );
  const canDuplicate = ids.some(
    (i) => state.mapLayers.some((l) => l.id === i) || state.customLayers.some((l) => l.id === i && l.type === 'manual'),
  );
  const hasGroups = ids.some((i) => state.layerGroups[i]);
  const sharedCount = map ? state.mapLayers.filter((l) => l.sourceId === map.sourceId).length : 0;

  return (
    <ContextMenu x={menu.x} y={menu.y} onClose={onClose}>
      {/* Main action */}
      {!isMulti && map && (
        <ContextMenuItem
          icon={<Crop className="size-icon-sm text-primary-text" />}
          onSelect={() => state.setActiveMapLayerId(map.id)}
        >
          {t('layers.menu.setEditTarget')}
        </ContextMenuItem>
      )}
      {!isMulti && custom?.type === 'manual' && (
        <ContextMenuItem
          icon={<Pencil className="size-icon-sm text-primary-text" />}
          onSelect={() => onToggleVectorEdit(custom.id)}
        >
          {state.isMapEditMode && state.activeCustomLayerId === custom.id
            ? t('layers.menu.stopVectorEdit')
            : t('layers.menu.startVectorEdit')}
        </ContextMenuItem>
      )}
      {!isMulti && custom?.type === 'plugin' && (
        <>
          <ContextMenuItem
            icon={<Settings2 className="size-icon-sm text-text-muted" />}
            onSelect={() => state.setSelection({ type: 'layers', ids: [custom.id], selectedObjectId: null })}
          >
            {t('layers.menu.editParams')}
          </ContextMenuItem>
          <ContextMenuItem
            icon={<Code2 className="size-icon-sm text-accent-automation" />}
            onSelect={() =>
              state.openPluginDataModal(
                t('tree.internal.customLayer', { name: custom.name }),
                custom.plugin_data,
                t('tree.internal.byPlugin', { plugin: custom.plugin_id || t('tree.internal.unknown') }),
              )
            }
          >
            {t('tree.menu.showInternal')}
          </ContextMenuItem>
        </>
      )}

      {/* Rename, duplicate */}
      {!isMulti && (
        <ContextMenuItem
          icon={<Pencil className="size-icon-sm text-text-muted" />}
          onSelect={() => onRename(id)}
          shortcut={TREE_MENU_SHORTCUT.rename}
        >
          {t('tree.menu.rename')}
        </ContextMenuItem>
      )}
      {canDuplicate && (
        <ContextMenuItem
          icon={<Copy className="size-icon-sm text-text-muted" />}
          onSelect={() => state.duplicateLayerItems(ids)}
          shortcut={TREE_MENU_SHORTCUT.duplicate}
        >
          {map && !isMulti
            ? t('layers.menu.duplicateMap')
            : isMulti
              ? t('tree.menu.duplicateN', { count })
              : t('tree.menu.duplicate')}
        </ContextMenuItem>
      )}
      {!isMulti && map && (sharedCount > 1 || map.origin_override) && (
        <ContextMenuItem
          icon={
            map.origin_override ? (
              <Link2 className="size-icon-sm text-text-muted" />
            ) : (
              <Unlink2 className="size-icon-sm text-text-muted" />
            )
          }
          onSelect={() => state.setMapLayerPoseLinked(map.id, !!map.origin_override)}
        >
          {map.origin_override ? t('layers.menu.relinkPose') : t('layers.menu.unlinkPose')}
        </ContextMenuItem>
      )}
      {!isMulti && custom && (
        <ContextMenuItem
          icon={
            <Bookmark
              className={`size-icon-sm ${custom.is_reference ? 'fill-accent-reference text-accent-reference' : 'text-text-muted'}`}
            />
          }
          onSelect={() => state.updateCustomLayer(custom.id, { is_reference: !custom.is_reference })}
        >
          {custom.is_reference ? t('layers.menu.clearReference') : t('layers.menu.setReference')}
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      {/* Grouping */}
      <ContextMenuItem
        emphasis="strong"
        icon={<FolderPlus className="size-icon-sm text-accent-anchor" />}
        onSelect={() => groupLayerItems(ids)}
        shortcut={TREE_MENU_SHORTCUT.group}
      >
        {isMulti ? t('tree.menu.groupN', { count }) : t('tree.menu.group')}
      </ContextMenuItem>
      {hasGroups && (
        <ContextMenuItem
          icon={<Unlink className="size-icon-sm text-accent-anchor" />}
          onSelect={() => ungroupLayerItems(ids)}
          shortcut={TREE_MENU_SHORTCUT.ungroup}
        >
          {t('tree.menu.ungroup')}
        </ContextMenuItem>
      )}
      {!isMulti && parentId && (
        <ContextMenuItem
          icon={<FolderOutput className="size-icon-sm text-text-muted" />}
          onSelect={() => state.moveLayerItems([id], parentId, 'before')}
        >
          {t('layers.menu.moveOutOfGroup')}
        </ContextMenuItem>
      )}

      {/* Visibility */}
      <ContextMenuItem
        icon={
          allVisible ? (
            <EyeOff className="size-icon-sm text-text-muted" />
          ) : (
            <Eye className="size-icon-sm text-text-base" />
          )
        }
        onSelect={() => state.setLayerItemsVisible(ids, !allVisible)}
      >
        {isMulti
          ? t(allVisible ? 'tree.menu.hideN' : 'tree.menu.showN', { count })
          : t(allVisible ? 'tree.menu.hide' : 'tree.menu.show')}
      </ContextMenuItem>

      <ContextMenuSeparator />

      <ContextMenuItem
        tone="danger"
        icon={<Trash2 className="size-icon-sm" />}
        onSelect={() => void confirmRemoveLayerItems(ids)}
        shortcut={TREE_MENU_SHORTCUT.delete}
      >
        {group && !isMulti
          ? t('layers.menu.deleteGroup')
          : isMulti
            ? t('tree.menu.deleteN', { count })
            : t('tree.menu.delete')}
      </ContextMenuItem>
    </ContextMenu>
  );
}
