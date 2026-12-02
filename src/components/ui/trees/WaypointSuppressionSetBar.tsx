import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../../stores/appStore';
import { differsFromWaypointSet, undecidedWaypointIds } from '../../../utils/waypointSuppressionSets';
import { NamedSetBar } from '../common/NamedSetBar';

const TEXTS = {
  selectLabel: 'Waypoint suppression set',
  stateNoun: 'suppression',
  confirmDelete: (name: string) => `抑制セット「${name}」を削除しますか？`,
};

/**
 * Chooses among saved waypoint suppression sets ("route variants"). Picking a set suppresses and
 * releases waypoints as it says; the list marks sets that do not cover every node ("needs update") and
 * the set in use once it has been changed by hand ("modified").
 */
export function WaypointSuppressionSetBar() {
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
      texts={TEXTS}
      labelOf={(set) => {
        if (undecidedWaypointIds(set, tree).length > 0) return `${set.name} (needs update)`;
        if (set.id === activeId && differsFromWaypointSet(set, tree)) return `${set.name} (modified)`;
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
              title: `${activeUndecided.length} item(s) not in this set`,
              body: 'Waypoints and groups added after the set was saved keep their current suppression when it is applied. Update the set to include them.',
            }
          : null
      }
    />
  );
}
