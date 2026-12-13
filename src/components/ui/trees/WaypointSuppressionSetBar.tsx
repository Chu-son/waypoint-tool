import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { differsFromWaypointSet, undecidedWaypointIds } from '../../../utils/waypointSuppressionSets';
import { NamedSetBar } from '../common/NamedSetBar';

/**
 * Chooses among saved waypoint suppression sets ("route variants"). Picking a set suppresses and
 * releases waypoints as it says; the list marks sets that do not cover every node ("needs update") and
 * the set in use once it has been changed by hand ("modified").
 */
export function WaypointSuppressionSetBar() {
  const t = useT();
  const { sets, activeId, rootNodeIds, nodes } = useAppStore(
    useShallow((state) => ({
      sets: state.waypointSuppressionSets,
      activeId: state.activeWaypointSuppressionSetId,
      rootNodeIds: state.rootNodeIds,
      nodes: state.nodes,
    })),
  );

  if (rootNodeIds.length === 0 && sets.length === 0) return null;

  const tree = { rootNodeIds, nodes };
  const active = sets.find((s) => s.id === activeId) ?? null;
  const activeUndecided = active ? undecidedWaypointIds(active, tree) : [];
  const store = () => useAppStore.getState();

  return (
    <NamedSetBar
      sets={sets}
      activeId={activeId}
      texts={{
        selectLabel: t('suppressionSet.select'),
        stateNoun: t('suppressionSet.noun'),
        confirmDelete: (name) => t('suppressionSet.confirmDelete', { name }),
      }}
      labelOf={(set) => {
        if (undecidedWaypointIds(set, tree).length > 0) return t('namedSet.needsUpdate', { name: set.name });
        if (set.id === activeId && differsFromWaypointSet(set, tree)) return t('namedSet.modified', { name: set.name });
        return set.name;
      }}
      onApply={(id) => store().applyWaypointSuppressionSet(id)}
      onSave={(name) => store().saveWaypointSuppressionSet(name)}
      onOverwrite={(id) => store().overwriteWaypointSuppressionSet(id)}
      onRename={(id, name) => store().renameWaypointSuppressionSet(id, name)}
      onDelete={(id) => store().deleteWaypointSuppressionSet(id)}
      undecidedWarning={
        activeUndecided.length > 0
          ? {
              title: t('suppressionSet.undecidedTitle', { count: activeUndecided.length }),
              body: t('suppressionSet.undecidedBody'),
            }
          : null
      }
    />
  );
}
