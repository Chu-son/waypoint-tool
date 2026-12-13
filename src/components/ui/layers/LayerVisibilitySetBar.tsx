import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { differsFromSet, undecidedLayerIds } from '../../../utils/layerVisibilitySets';
import { NamedSetBar } from '../common/NamedSetBar';

/**
 * Chooses among saved layer visibility sets: named on/off snapshots of the layer stack. Picking a
 * set applies it; the list says which sets no longer cover every layer ("needs update") and which
 * set in use has been changed by hand ("modified").
 */
export function LayerVisibilitySetBar() {
  const t = useT();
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
      texts={{
        selectLabel: t('layerSet.select'),
        stateNoun: t('layerSet.noun'),
        confirmDelete: (name) => t('layerSet.confirmDelete', { name }),
      }}
      labelOf={(set) => {
        if (undecidedLayerIds(set, stack).length > 0) return t('namedSet.needsUpdate', { name: set.name });
        if (set.id === activeId && differsFromSet(set, stack)) return t('namedSet.modified', { name: set.name });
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
              title: t('layerSet.undecidedTitle', { count: activeUndecided.length }),
              body: t('layerSet.undecidedBody'),
            }
          : null
      }
    />
  );
}
