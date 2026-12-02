/**
 * Pure helpers for waypoint suppression sets: named suppression states of the waypoint tree.
 *
 * Like layer visibility sets, a set decides only for the nodes it knew when it was saved. Nodes added later
 * are "undecided" and keep their flag when the set is applied; entries for deleted nodes are ignored.
 * Generator children are never part of a set: regeneration gives them new ids, so a set could not follow
 * them. Their own flags travel with the generator's stash instead.
 */
import type { WaypointNode, WaypointSuppressionSet } from '../types/waypoint';

export type WaypointTreeRef = { rootNodeIds: string[]; nodes: Record<string, WaypointNode> };

/** Visits the nodes a set can decide on, in tree order, with whether `isSuppressedAbove` holds for a node above. */
function walkSetTargets(
  { rootNodeIds, nodes }: WaypointTreeRef,
  visit: (node: WaypointNode, suppressedAbove: boolean) => boolean,
) {
  const seen = new Set<string>();
  function walk(id: string, suppressedAbove: boolean) {
    const node = nodes[id];
    if (!node || seen.has(id)) return;
    seen.add(id);
    const suppressedHere = visit(node, suppressedAbove);
    if (node.type === 'generator') return; // its children are not set targets
    node.children_ids?.forEach((childId) => walk(childId, suppressedAbove || suppressedHere));
  }
  rootNodeIds.forEach((id) => walk(id, false));
}

/** Ids of the nodes a set can decide on: everything in the tree except generator children. */
export function suppressionSetTargetIds(tree: WaypointTreeRef): string[] {
  const ids: string[] = [];
  walkSetTargets(tree, (node) => {
    ids.push(node.id);
    return false;
  });
  return ids;
}

/** Own suppressed flag of every node a set can decide on, by id. */
export function currentWaypointSuppression(tree: WaypointTreeRef): Record<string, boolean> {
  const current: Record<string, boolean> = {};
  for (const id of suppressionSetTargetIds(tree)) current[id] = tree.nodes[id].suppressed === true;
  return current;
}

/**
 * Ids of nodes the set has no entry for. A node under a group the set suppresses is not undecided: it is
 * out of the route either way.
 */
export function undecidedWaypointIds(set: WaypointSuppressionSet, tree: WaypointTreeRef): string[] {
  const undecided: string[] = [];
  walkSetTargets(tree, (node, suppressedAbove) => {
    if (!suppressedAbove && !(node.id in set.suppressed)) undecided.push(node.id);
    return set.suppressed[node.id] === true;
  });
  return undecided;
}

/** True when a node the set decides on is suppressed differently from what the set says. */
export function differsFromWaypointSet(set: WaypointSuppressionSet, tree: WaypointTreeRef): boolean {
  const current = currentWaypointSuppression(tree);
  return Object.entries(current).some(([id, value]) => id in set.suppressed && set.suppressed[id] !== value);
}

/** Suppressed flag of every set target under the set: its decisions, with undecided nodes as they are now. */
export function resolveWaypointSuppression(
  set: WaypointSuppressionSet,
  tree: WaypointTreeRef,
): Record<string, boolean> {
  const current = currentWaypointSuppression(tree);
  return Object.fromEntries(Object.entries(current).map(([id, value]) => [id, set.suppressed[id] ?? value]));
}

/**
 * The nodes with the set applied. Only nodes whose flag changes are copied; the result is `tree.nodes`
 * itself when nothing changes. Used by the store and, without touching the store, by export.
 */
export function nodesWithSuppressionSet(
  set: WaypointSuppressionSet,
  tree: WaypointTreeRef,
): Record<string, WaypointNode> {
  const resolved = resolveWaypointSuppression(set, tree);
  let next: Record<string, WaypointNode> | null = null;
  for (const [id, value] of Object.entries(resolved)) {
    const node = tree.nodes[id];
    if ((node.suppressed === true) === value) continue;
    next ??= { ...tree.nodes };
    const { suppressed: _previous, ...rest } = node;
    next[id] = value ? { ...rest, suppressed: true } : rest;
  }
  return next ?? tree.nodes;
}
