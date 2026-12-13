/**
 * What a waypoint is called on screen (tree, inspector, canvas label and menu): its name, or `'Waypoint'` when it has
 * none. The fallback is the same in every interface language, like a code, so an unnamed point reads the same
 * everywhere.
 */
export const WAYPOINT_FALLBACK_NAME = 'Waypoint';

export function waypointDisplayName(node: { name?: string } | null | undefined): string {
  return node?.name?.trim() || WAYPOINT_FALLBACK_NAME;
}
