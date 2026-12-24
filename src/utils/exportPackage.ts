/**
 * Pure construction of the backend "export package" request from an export profile.
 */
import type {
  ExportRegion,
  ExportTargetItem,
  ExportTemplate,
  LayerVisibilitySet,
  WaypointNode,
  WaypointSuppressionSet,
} from '../types/store';
import type { PackageExportMapItem, PackageExportWaypointItem } from '../api/types';
import type { ResolvedExportFile } from './exportTemplateEngine';
import {
  currentLayerVisibility,
  effectiveLayerVisibility,
  resolveSetVisibility,
  undecidedLayerIds,
  type StackLayers,
} from './layerVisibilitySets';
import { nodesWithSuppressionSet, undecidedWaypointIds, type WaypointTreeRef } from './waypointSuppressionSets';

const isMapItem = (item: ExportTargetItem) => item.type === 'map_region' || item.type === 'map_all_regions';
const isWaypointItem = (item: ExportTargetItem) =>
  item.type === 'waypoint_template' || item.type === 'waypoint_default';

/**
 * Which layers a map item draws: those its layer visibility set shows, or the current display when it
 * names none. A layer under a hidden group is not drawn.
 */
function layerVisibilityFor(
  item: ExportTargetItem,
  sets: LayerVisibilitySet[],
  stack: StackLayers,
): Record<string, boolean> {
  const set = sets.find((s) => s.id === item.visibilitySetId);
  return effectiveLayerVisibility(set ? resolveSetVisibility(set, stack) : currentLayerVisibility(stack), stack);
}

export interface MapVisibilityProblems {
  /** Path patterns of map items whose layer visibility set has been deleted. */
  missingSetPatterns: string[];
  /** Sets used by map items that do not cover some layers an export would draw. */
  undecided: { setName: string; count: number }[];
}

/**
 * Problems with the layer visibility sets that enabled map items name. A missing set cannot be exported
 * (silently drawing the current display instead could put obstacles into a map meant to have none); a set
 * that does not cover a layer draws that layer as it is shown now, which the user should confirm.
 */
export function findMapVisibilityProblems(
  items: ExportTargetItem[],
  sets: LayerVisibilitySet[],
  stack: StackLayers,
): MapVisibilityProblems {
  const problems: MapVisibilityProblems = { missingSetPatterns: [], undecided: [] };
  const seenSets = new Set<string>();
  for (const item of items.filter(isMapItem)) {
    if (item.visibilitySetId === undefined) continue;
    const set = sets.find((s) => s.id === item.visibilitySetId);
    if (!set) {
      problems.missingSetPatterns.push(item.relativePathPattern);
      continue;
    }
    if (seenSets.has(set.id)) continue;
    seenSets.add(set.id);
    const count = undecidedLayerIds(set, stack, { exportableOnly: true }).length;
    if (count > 0) problems.undecided.push({ setName: set.name, count });
  }
  return problems;
}

export interface WaypointSuppressionProblems {
  /** Path patterns of waypoint items whose suppression set has been deleted. */
  missingSetPatterns: string[];
  /** Sets used by waypoint items that do not cover some nodes, which then keep their current flag. */
  undecided: { setName: string; count: number }[];
}

/**
 * Problems with the suppression sets that enabled waypoint items name. A missing set cannot be exported
 * (writing the current route instead could put a waypoint into a file meant to skip it); a set that does
 * not cover a node exports that node as it is now, which the user should confirm.
 */
export function findWaypointSuppressionProblems(
  items: ExportTargetItem[],
  sets: WaypointSuppressionSet[],
  tree: WaypointTreeRef,
): WaypointSuppressionProblems {
  const problems: WaypointSuppressionProblems = { missingSetPatterns: [], undecided: [] };
  const seenSets = new Set<string>();
  for (const item of items.filter(isWaypointItem)) {
    if (item.suppressionSetId === undefined) continue;
    const set = sets.find((s) => s.id === item.suppressionSetId);
    if (!set) {
      problems.missingSetPatterns.push(item.relativePathPattern);
      continue;
    }
    if (seenSets.has(set.id)) continue;
    seenSets.add(set.id);
    const count = undecidedWaypointIds(set, tree).length;
    if (count > 0) problems.undecided.push({ setName: set.name, count });
  }
  return problems;
}

/**
 * Whether a waypoint item names a custom template that does not exist, e.g. a global template of another
 * PC that the project was not saved with. Such an item must not fall back to the default format silently.
 */
export function isTemplateMissing(item: ExportTargetItem, templates: readonly { id: string }[]): boolean {
  return item.type === 'waypoint_template' && !templates.some((t) => t.id === item.sourceId);
}

/** The path patterns of the items whose custom template does not exist (see `isTemplateMissing`). */
export function findMissingTemplatePatterns(items: ExportTargetItem[], templates: readonly { id: string }[]): string[] {
  return items.filter((item) => isTemplateMissing(item, templates)).map((item) => item.relativePathPattern);
}

/**
 * The waypoints of each suppression set that enabled waypoint items name, with the set applied to a copy
 * of the tree (the store is left as it is). Items naming the same set share one list.
 */
export function buildWaypointVariants<W>(
  items: ExportTargetItem[],
  sets: WaypointSuppressionSet[],
  tree: WaypointTreeRef,
  extract: (nodes: Record<string, WaypointNode>) => W[],
): { variants: W[][]; variantOfSet: Map<string, number> } {
  const variants: W[][] = [];
  const variantOfSet = new Map<string, number>();
  for (const item of items.filter(isWaypointItem)) {
    const set = sets.find((s) => s.id === item.suppressionSetId);
    if (!set || variantOfSet.has(set.id)) continue;
    variantOfSet.set(set.id, variants.length);
    variants.push(extract(nodesWithSuppressionSet(set, tree)));
  }
  return { variants, variantOfSet };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYYMMDD_HHmmss` in local time, used to name backups of overwritten files. */
export function formatSessionTimestamp(date: Date): string {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

export interface ExportPackageInput {
  enabledItems: ExportTargetItem[];
  /** Output of resolveExportFiles for `enabledItems`. */
  resolvedFiles: ResolvedExportFile[];
  templates: ExportTemplate[];
  regions: ExportRegion[];
  /** Sets that map items may name, and the layers they apply to (for the visibility of the current display). */
  visibilitySets: LayerVisibilitySet[];
  layerStack: StackLayers;
  /** Suppression set id → index into the package's `waypoint_variants` (from `buildWaypointVariants`). */
  waypointVariantOfSet?: Map<string, number>;
}

const waypointVariantFor = (item: ExportTargetItem, variantOfSet: Map<string, number> | undefined) => {
  const variant = item.suppressionSetId === undefined ? undefined : variantOfSet?.get(item.suppressionSetId);
  return variant === undefined ? {} : { waypoint_variant: variant };
};

const mapItemFor = (
  item: ExportTargetItem,
  region: ExportRegion,
  file: ResolvedExportFile,
  layerVisibility: Record<string, boolean>,
): PackageExportMapItem => ({
  save_path: file.fullPath.replace(/\.(pgm|png)$/i, ''),
  format: item.mapFormat || 'ros_standard',
  region: { name: region.name, rect: region.rect, layerVisibility },
});

/**
 * Turns enabled profile items into the waypoint files and map region exports the backend writes.
 * The items only reference the waypoints, screenshot and layers, which the request carries once.
 */
export function buildExportPackageItems(input: ExportPackageInput): {
  waypointItems: PackageExportWaypointItem[];
  mapItems: PackageExportMapItem[];
} {
  const { enabledItems, resolvedFiles, templates, regions, visibilitySets, layerStack, waypointVariantOfSet } = input;
  const waypointItems: PackageExportWaypointItem[] = [];
  const mapItems: PackageExportMapItem[] = [];
  const primaryFileOf = (item: ExportTargetItem) =>
    resolvedFiles.find((f) => f.item.id === item.id && !f.isPairSecondary);

  for (const item of enabledItems) {
    if (isWaypointItem(item)) {
      const file = primaryFileOf(item);
      if (!file) continue;
      const matchedTemplate =
        item.type === 'waypoint_template' ? templates.find((t) => t.id === item.sourceId) : undefined;
      waypointItems.push({
        path: file.fullPath,
        template: matchedTemplate?.content,
        engine: matchedTemplate?.engine,
        include_map_image: !!item.includeMapImage,
        ...waypointVariantFor(item, waypointVariantOfSet),
      });
    } else if (item.type === 'map_all_regions') {
      for (const region of regions) {
        const file = resolvedFiles.find(
          (f) => f.item.id === item.id && !f.isPairSecondary && f.fileName.startsWith(region.name),
        );
        if (file) mapItems.push(mapItemFor(item, region, file, layerVisibilityFor(item, visibilitySets, layerStack)));
      }
    } else if (item.type === 'map_region') {
      const region = regions.find((r) => r.id === item.sourceId);
      const file = primaryFileOf(item);
      if (region && file) {
        mapItems.push(mapItemFor(item, region, file, layerVisibilityFor(item, visibilitySets, layerStack)));
      }
    }
  }

  return { waypointItems, mapItems };
}
