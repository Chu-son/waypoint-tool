import type { EditObject, MapEditPalette, MapEditSubTool } from '../types/layer';

/** Every tool of the hand-drawn layer editor, in the order the toolbars show them. */
export const MAP_EDIT_SUB_TOOLS: readonly MapEditSubTool[] = [
  'select',
  'line',
  'polyline',
  'rect',
  'circle',
  'freehand',
];

export const isMapEditSubTool = (value: unknown): value is MapEditSubTool =>
  typeof value === 'string' && (MAP_EDIT_SUB_TOOLS as readonly string[]).includes(value);

/** The tool used when none (or an unknown one) was saved. */
export const DEFAULT_MAP_EDIT_SUB_TOOL: MapEditSubTool = 'rect';

/** A fill value as stored: a whole number from 0 (black, obstacle) to 255 (white, free space). */
export const clampFillValue = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

export const EMPTY_MAP_EDIT_PALETTE: MapEditPalette = [null, null];

/** The palette as read from a project file: two slots, each a fill value or empty. */
export function normalizeMapEditPalette(raw: unknown): MapEditPalette {
  const slot = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? clampFillValue(value) : null);
  return Array.isArray(raw) ? [slot(raw[0]), slot(raw[1])] : [...EMPTY_MAP_EDIT_PALETTE];
}

/** Width of a new line until the user picks another, in metres. */
export const DEFAULT_MAP_EDIT_LINE_WIDTH = 0.1;
/** Widest line the width field accepts, in metres. */
export const MAX_MAP_EDIT_LINE_WIDTH = 10;

/** A line width as stored, in metres: 0 (the thinnest line, 2 px on the map) up to {@link MAX_MAP_EDIT_LINE_WIDTH}. */
export const clampLineWidth = (width: number) => Math.min(MAX_MAP_EDIT_LINE_WIDTH, Math.max(0, width));

/** The tools that draw shapes with a line width. */
export const isLineTool = (tool: MapEditSubTool) => tool === 'line' || tool === 'polyline';

/** The shapes that have a line width. */
export const hasLineWidth = (object: EditObject): object is Extract<EditObject, { lineWidth?: number }> =>
  object.type === 'line' || object.type === 'polyline';
