/**
 * The occupancy grid a plugin that `needs` it is given, for the manual's screenshot mode, where there is no
 * backend to build it. Follows the backend (`build_occupancy_grid_from_layers` in
 * src-tauri/src/map/occupancy.rs): each layer's pixels by its own thresholds, blended bottom first over the
 * box around the layers' unrotated images, at the finest resolution. Unlike the map preview, a transparent
 * pixel takes part as unknown.
 */
import { blendCell, Cell, roundHalfAway, type RgbaImage } from './blend';

export type GridLayer = {
  image: RgbaImage;
  resolution: number;
  /** World pose of the image's bottom-left corner; the yaw is not applied, as in the backend. */
  origin: [number, number, number];
  negate: boolean;
  occupiedThresh: number;
  freeThresh: number;
  blend_mode: string;
  z_index: number;
  clip?: { rects: { x: number; y: number; width: number; height: number }[] } | null;
};

/** The grid before encoding: one ROS occupancy value per cell (0 free, 100 obstacle, -1 unknown), top row first. */
export type OccupancyGrid = {
  width: number;
  height: number;
  resolution: number;
  origin: [number, number, number];
  values: Int8Array;
};

/** The values a plugin reads the cells with (`cell_values` of the grid it is given). */
export const CELL_VALUES = { free: 0, obstacle: 100, unknown: -1 } as const;

/** A pixel as unknown / free / obstacle by a ROS map's thresholds (the canonical unknown gray 205 included). */
export function evaluatePixel(
  r: number,
  g: number,
  b: number,
  a: number,
  negate: boolean,
  occupiedThresh: number,
  freeThresh: number,
): Cell.Unknown | Cell.Free | Cell.Obstacle {
  if (a < 128) return Cell.Unknown;
  const grayRaw = r * 0.299 + g * 0.587 + b * 0.114;
  if (!negate && grayRaw >= 198 && grayRaw <= 212) return Cell.Unknown;
  const gray = grayRaw / 255;
  const occupancy = negate ? gray : 1 - gray;
  if (occupancy >= occupiedThresh) return Cell.Obstacle;
  if (occupancy <= freeThresh) return Cell.Free;
  return Cell.Unknown;
}

const VALUE_OF: Record<number, number> = {
  [Cell.Unknown]: CELL_VALUES.unknown,
  [Cell.Free]: CELL_VALUES.free,
  [Cell.Obstacle]: CELL_VALUES.obstacle,
};

export function buildOccupancyGrid(layers: GridLayer[]): OccupancyGrid {
  if (layers.length === 0) throw new Error('No visible map layers provided');
  const sorted = [...layers].sort((a, b) => a.z_index - b.z_index);
  const minX = Math.min(...sorted.map((l) => l.origin[0]));
  const minY = Math.min(...sorted.map((l) => l.origin[1]));
  const maxX = Math.max(...sorted.map((l) => l.origin[0] + l.image.width * l.resolution));
  const maxY = Math.max(...sorted.map((l) => l.origin[1] + l.image.height * l.resolution));
  const resolution = Math.min(...sorted.map((l) => l.resolution));
  const width = Math.max(1, Math.ceil((maxX - minX) / resolution));
  const height = Math.max(1, Math.ceil((maxY - minY) / resolution));

  const cells = new Uint8Array(width * height); // Cell.Unknown
  for (const layer of sorted) {
    const { width: lw, height: lh, data } = layer.image;
    const rects = layer.clip?.rects;
    for (let r = 0; r < height; r++) {
      const wy = minY + (height - 1 - r) * resolution;
      const row = roundHalfAway(lh - 1 - (wy - layer.origin[1]) / layer.resolution);
      if (row < 0 || row >= lh) continue;
      for (let c = 0; c < width; c++) {
        const wx = minX + c * resolution;
        if (rects && !rects.some((q) => wx >= q.x && wx < q.x + q.width && wy >= q.y && wy < q.y + q.height)) {
          continue;
        }
        const col = roundHalfAway((wx - layer.origin[0]) / layer.resolution);
        if (col < 0 || col >= lw) continue;
        const p = (row * lw + col) * 4;
        const incoming = evaluatePixel(
          data[p],
          data[p + 1],
          data[p + 2],
          data[p + 3],
          layer.negate,
          layer.occupiedThresh,
          layer.freeThresh,
        );
        const at = r * width + c;
        cells[at] = blendCell(layer.blend_mode, cells[at], incoming);
      }
    }
  }

  const values = new Int8Array(cells.length);
  for (let i = 0; i < cells.length; i++) values[i] = VALUE_OF[cells[i]];
  return { width, height, resolution, origin: [minX, minY, sorted[0].origin[2]], values };
}
