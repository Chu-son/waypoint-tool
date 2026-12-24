/**
 * Whether waypoint nodes are suppressed (left out of the route) or hidden (not drawn), once the flags of
 * the groups and generators above them are taken into account. The route order itself is
 * `getActiveWaypointIds` in treeUtils.
 */
import type { WaypointNode } from '../types/waypoint';

export interface EffectiveWaypointFlags {
  /** The node or a group / generator above it is suppressed. */
  suppressed: boolean;
  /** The node or a group / generator above it is hidden. */
  hidden: boolean;
  /** The flag comes from a group / generator above, not from the node itself. */
  suppressedByAncestor: boolean;
  hiddenByAncestor: boolean;
}

const NONE: EffectiveWaypointFlags = {
  suppressed: false,
  hidden: false,
  suppressedByAncestor: false,
  hiddenByAncestor: false,
};

/** Effective flags of every node reachable from the roots. Nodes with neither flag map to a shared object. */
export function effectiveWaypointFlags(
  rootIds: string[],
  nodes: Record<string, WaypointNode>,
): Map<string, EffectiveWaypointFlags> {
  const result = new Map<string, EffectiveWaypointFlags>();

  function visit(id: string, inherited: EffectiveWaypointFlags) {
    const node = nodes[id];
    if (!node || result.has(id)) return;
    const suppressedByAncestor = inherited.suppressed;
    const hiddenByAncestor = inherited.hidden;
    const suppressed = suppressedByAncestor || node.suppressed === true;
    const hidden = hiddenByAncestor || node.hidden === true;
    const flags = suppressed || hidden ? { suppressed, hidden, suppressedByAncestor, hiddenByAncestor } : NONE;
    result.set(id, flags);
    node.children_ids?.forEach((childId) => visit(childId, flags));
  }

  rootIds.forEach((id) => visit(id, NONE));
  return result;
}

/** Flags of a node not found in the map (e.g. one not in the tree) are treated as unset. */
export function flagsOf(flags: Map<string, EffectiveWaypointFlags>, id: string): EffectiveWaypointFlags {
  return flags.get(id) ?? NONE;
}

export interface WaypointViewOptions {
  /** View > Highlight Suppressed / Hidden Waypoints: hidden waypoints are drawn (as ghosts) too. */
  highlightExcluded: boolean;
  /** View > Allow Selecting Suppressed Waypoints. */
  allowSelectingSuppressed: boolean;
}

/** Whether the waypoint is drawn on the canvas. */
export function isWaypointDrawn(flags: EffectiveWaypointFlags, view: Pick<WaypointViewOptions, 'highlightExcluded'>) {
  return !flags.hidden || view.highlightExcluded;
}

/** Whether the waypoint can be picked on the canvas (click, marquee, select all). The tree can always pick it. */
export function isWaypointCanvasSelectable(flags: EffectiveWaypointFlags, view: WaypointViewOptions): boolean {
  return isWaypointDrawn(flags, view) && (!flags.suppressed || view.allowSelectingSuppressed);
}

type WaypointTreeState = { rootNodeIds: string[]; nodes: Record<string, WaypointNode> };
type WaypointViewState = { highlightExcludedWaypoints: boolean; allowSelectingSuppressed: boolean };

/** The View-menu options as `WaypointViewOptions`, read from the store's field names. */
export function waypointViewOf(state: WaypointViewState): WaypointViewOptions {
  return {
    highlightExcluded: state.highlightExcludedWaypoints,
    allowSelectingSuppressed: state.allowSelectingSuppressed,
  };
}

/** A test for "drawn on the canvas" over the current tree, for loops over many ids (snapping, measure snap). */
export function waypointDrawnTest(state: WaypointTreeState & WaypointViewState): (id: string) => boolean {
  const flags = effectiveWaypointFlags(state.rootNodeIds, state.nodes);
  const view = waypointViewOf(state);
  return (id) => isWaypointDrawn(flagsOf(flags, id), view);
}

/** A test for "can be picked on the canvas" over the current tree (marquee, select all). */
export function waypointCanvasSelectableTest(state: WaypointTreeState & WaypointViewState): (id: string) => boolean {
  const flags = effectiveWaypointFlags(state.rootNodeIds, state.nodes);
  const view = waypointViewOf(state);
  return (id) => isWaypointCanvasSelectable(flagsOf(flags, id), view);
}
