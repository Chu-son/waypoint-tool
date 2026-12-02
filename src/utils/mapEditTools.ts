import type { MapEditSubTool } from '../types/layer';

/** Every tool of the hand-drawn layer editor, in the order the toolbars show them. */
export const MAP_EDIT_SUB_TOOLS: readonly MapEditSubTool[] = ['select', 'line', 'rect', 'circle', 'freehand'];

export const isMapEditSubTool = (value: unknown): value is MapEditSubTool =>
  typeof value === 'string' && (MAP_EDIT_SUB_TOOLS as readonly string[]).includes(value);

/** The tool used when none (or an unknown one) was saved. */
export const DEFAULT_MAP_EDIT_SUB_TOOL: MapEditSubTool = 'rect';
