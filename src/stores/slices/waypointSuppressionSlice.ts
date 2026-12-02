import { StateCreator } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type { AppState } from '../appStore';
import type { WaypointSuppressionSet } from '../../types/waypoint';
import { currentWaypointSuppression, nodesWithSuppressionSet } from '../../utils/waypointSuppressionSets';
import { uniqueSetName } from '../../utils/uniqueSetName';
import { shallowEqual, updateById } from '../../utils/shallowChanges';

const DEFAULT_SET_NAME = 'Route Variant';

export type WaypointSuppressionSlice = {
  /** Named suppression states of the waypoint tree, used to switch the route and to choose what an export contains. */
  waypointSuppressionSets: WaypointSuppressionSet[];
  /** The set the current suppression was last taken from; null when none. */
  activeWaypointSuppressionSetId: string | null;

  /** Saves the current suppression of every node (generator children aside) as a new set and makes it active. */
  saveWaypointSuppressionSet: (name: string) => string;
  /** Replaces a set with the current suppression, deciding any nodes it had left undecided. */
  overwriteWaypointSuppressionSet: (id: string) => void;
  renameWaypointSuppressionSet: (id: string, name: string) => void;
  deleteWaypointSuppressionSet: (id: string) => void;
  /** Suppresses and releases nodes as the set says. Nodes the set has no entry for keep their flag. */
  applyWaypointSuppressionSet: (id: string) => void;
};

export const createWaypointSuppressionSlice: StateCreator<AppState, [], [], WaypointSuppressionSlice> = (set, get) => ({
  waypointSuppressionSets: [],
  activeWaypointSuppressionSetId: null,

  saveWaypointSuppressionSet: (name) => {
    const state = get();
    const created: WaypointSuppressionSet = {
      id: uuidv4(),
      name: uniqueSetName(
        name.trim() || DEFAULT_SET_NAME,
        state.waypointSuppressionSets.map((s) => s.name),
      ),
      suppressed: currentWaypointSuppression(state),
    };
    state.pushHistorySnapshot();
    set((s) => ({
      waypointSuppressionSets: [...s.waypointSuppressionSets, created],
      activeWaypointSuppressionSetId: created.id,
      isDirty: true,
    }));
    return created.id;
  },

  overwriteWaypointSuppressionSet: (id) => {
    const state = get();
    const target = state.waypointSuppressionSets.find((s) => s.id === id);
    if (!target) return;
    const suppressed = currentWaypointSuppression(state);
    if (state.activeWaypointSuppressionSetId === id && shallowEqual(target.suppressed, suppressed)) return;
    state.pushHistorySnapshot();
    set((s) => ({
      waypointSuppressionSets: s.waypointSuppressionSets.map((v) => (v.id === id ? { ...v, suppressed } : v)),
      activeWaypointSuppressionSetId: id,
      isDirty: true,
    }));
  },

  renameWaypointSuppressionSet: (id, name) => {
    const state = get();
    if (!state.waypointSuppressionSets.some((s) => s.id === id)) return;
    const others = state.waypointSuppressionSets.filter((s) => s.id !== id).map((s) => s.name);
    const unique = uniqueSetName(name.trim() || DEFAULT_SET_NAME, others);
    const waypointSuppressionSets = updateById(state.waypointSuppressionSets, id, { name: unique });
    if (!waypointSuppressionSets) return;
    state.pushHistorySnapshot();
    set({ waypointSuppressionSets, isDirty: true });
  },

  deleteWaypointSuppressionSet: (id) => {
    if (!get().waypointSuppressionSets.some((s) => s.id === id)) return;
    get().pushHistorySnapshot();
    set((state) => ({
      waypointSuppressionSets: state.waypointSuppressionSets.filter((s) => s.id !== id),
      activeWaypointSuppressionSetId:
        state.activeWaypointSuppressionSetId === id ? null : state.activeWaypointSuppressionSetId,
      isDirty: true,
    }));
  },

  applyWaypointSuppressionSet: (id) => {
    const state = get();
    const target = state.waypointSuppressionSets.find((s) => s.id === id);
    if (!target) return;

    const nodes = nodesWithSuppressionSet(target, state);
    // Re-applying the set that is already in effect changes nothing, so it is not an undo step.
    if (nodes === state.nodes && state.activeWaypointSuppressionSetId === id) return;
    state.pushHistorySnapshot();
    set({ nodes, activeWaypointSuppressionSetId: id, isDirty: true });

    // The route changed, so a calculated path is out of date.
    if (nodes !== state.nodes && get().autoRecalculatePath && get().activePathCalculatorPluginId) {
      get().debouncedRecalculatePath(200);
    }
  },
});
