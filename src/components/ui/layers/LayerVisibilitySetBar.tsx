import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../../stores/appStore';
import { differsFromSet, undecidedLayerIds } from '../../../utils/layerVisibilitySets';
import { NamedSetBar } from '../common/NamedSetBar';

const TEXTS = {
  selectLabel: 'Layer visibility set',
  stateNoun: 'display',
  confirmDelete: (name: string) => `表示セット「${name}」を削除しますか？`,
};

/**
 * Chooses among saved layer visibility sets: named on/off snapshots of the layer stack. Picking a
 * set applies it; the list says which sets no longer cover every layer ("needs update") and which
 * set in use has been changed by hand ("modified").
 */
export function LayerVisibilitySetBar() {
  const { sets, activeId, mapLayers, customLayers, rootLayerIds, layerGroups } = useAppStore(
    useShallow((state) => ({
      sets: state.layerVisibilitySets,
      activeId: state.activeLayerVisibilitySetId,
      mapLayers: state.mapLayers,
      customLayers: state.customLayers,
      rootLayerIds: state.rootLayerIds,
      layerGroups: state.layerGroups,
    })),
  );

  if (mapLayers.length === 0 && customLayers.length === 0) return null;

  const stack = { mapLayers, customLayers, rootLayerIds, layerGroups };
  const active = sets.find((s) => s.id === activeId) ?? null;
  const activeUndecided = active ? undecidedLayerIds(active, stack) : [];
  const store = () => useAppStore.getState();

  return (
    <NamedSetBar
      sets={sets}
      activeId={activeId}
      texts={TEXTS}
      labelOf={(set) => {
        if (undecidedLayerIds(set, stack).length > 0) return `${set.name} (needs update)`;
        if (set.id === activeId && differsFromSet(set, stack)) return `${set.name} (modified)`;
        return set.name;
      }}
      onApply={(id) => store().applyLayerVisibilitySet(id)}
      onSave={(name) => store().saveLayerVisibilitySet(name)}
      onOverwrite={(id) => store().overwriteLayerVisibilitySet(id)}
      onRename={(id, name) => store().renameLayerVisibilitySet(id, name)}
      onDelete={(id) => store().deleteLayerVisibilitySet(id)}
      undecidedWarning={
        activeUndecided.length > 0
          ? {
              title: `${activeUndecided.length} layer(s) not in this set`,
              body: 'Layers added after the set was saved keep their current visibility when it is applied. Update the set to include them.',
            }
          : null
      }
    />
  );
}
