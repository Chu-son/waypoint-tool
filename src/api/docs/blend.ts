/**
 * The occupancy blend of the map preview, for the manual's screenshot mode, where there is no backend to
 * compute it. Follows the backend (src-tauri/src/map/blending.rs, blend_preview.rs): the same pixel classes,
 * blend modes, sampling and clipping, without its caching and parallelism.
 */
import type { BlendPreviewResult } from '../types';

/** Codes of a classified layer pixel. `NO_DATA` (transparent) never takes part in blending. */
export const enum Cell {
  Unknown = 0,
  Free = 1,
  Obstacle = 2,
  NoData = 255,
}

export type RgbaImage = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };

/** Each pixel as unknown / free / obstacle by its gray level, or no data where it is transparent. */
export function classifyPixels({ width, height, data }: RgbaImage): Uint8Array {
  const cells = new Uint8Array(width * height);
  for (let i = 0; i < cells.length; i++) {
    const at = i * 4;
    if (data[at + 3] < 128) {
      cells[i] = Cell.NoData;
      continue;
    }
    const gray = Math.round(data[at] * 0.299 + data[at + 1] * 0.587 + data[at + 2] * 0.114);
    cells[i] = gray <= 89 ? Cell.Obstacle : gray >= 230 ? Cell.Free : Cell.Unknown;
  }
  return cells;
}

export type BlendLayer = {
  width: number;
  height: number;
  /** `classifyPixels` of the layer image, top row first. */
  cells: Uint8Array;
  resolution: number;
  /** World pose of the image's bottom-left corner: x, y (m), yaw (rad). */
  origin: [number, number, number];
  blend_mode: string;
  z_index: number;
  clip?: { rects: { x: number; y: number; width: number; height: number }[] } | null;
};

/** Rounds as Rust's `f64::round` does: halves away from zero (`Math.round(-0.5)` is 0, Rust gives -1). */
export function roundHalfAway(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

/** One cell of the layers below (`current`) with one of the layer above, by the upper layer's blend mode. */
export function blendCell(mode: string, current: number, incoming: number): number {
  switch (mode) {
    case 'merge_obstacles':
      if (incoming === Cell.Obstacle || current === Cell.Obstacle) return Cell.Obstacle;
      return incoming === Cell.Free || current === Cell.Free ? Cell.Free : Cell.Unknown;
    case 'merge_free':
      if (incoming === Cell.Free || current === Cell.Free) return Cell.Free;
      return incoming === Cell.Obstacle || current === Cell.Obstacle ? Cell.Obstacle : Cell.Unknown;
    case 'replace':
      return incoming;
    default:
      return incoming !== Cell.Unknown ? incoming : current;
  }
}

/** The world box of a layer's image. */
function bounds(layer: BlendLayer) {
  const [ox, oy, yaw] = layer.origin;
  const w = layer.width * layer.resolution;
  const h = layer.height * layer.resolution;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corners = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(([cx, cy]) => [ox + cx * cos - cy * sin, oy + cx * sin + cy * cos]);
  return {
    minX: Math.min(...corners.map((c) => c[0])),
    minY: Math.min(...corners.map((c) => c[1])),
    maxX: Math.max(...corners.map((c) => c[0])),
    maxY: Math.max(...corners.map((c) => c[1])),
  };
}

/** The layers blended bottom (lowest `z_index`) first, over the box around all of them. */
export function blendLayers(layers: BlendLayer[]): BlendPreviewResult {
  if (layers.length === 0) throw new Error('No visible layers');
  const sorted = [...layers].sort((a, b) => a.z_index - b.z_index);
  const boxes = sorted.map(bounds);
  const minX = Math.min(...boxes.map((b) => b.minX));
  const minY = Math.min(...boxes.map((b) => b.minY));
  const maxX = Math.max(...boxes.map((b) => b.maxX));
  const maxY = Math.max(...boxes.map((b) => b.maxY));
  const resolution = Math.min(...sorted.map((l) => l.resolution));
  const width = Math.max(1, Math.ceil((maxX - minX) / resolution));
  const height = Math.max(1, Math.ceil((maxY - minY) / resolution));

  const out = new Uint8Array(width * height); // Cell.Unknown
  for (const layer of sorted) {
    const [ox, oy, yaw] = layer.origin;
    const rotated = Math.abs(yaw) >= 1e-9;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const rects = layer.clip?.rects;
    for (let r = 0; r < height; r++) {
      const wy = minY + (height - 1 - r) * resolution;
      const dy = wy - oy;
      for (let c = 0; c < width; c++) {
        const wx = minX + c * resolution;
        if (rects && !rects.some((q) => wx >= q.x && wx < q.x + q.width && wy >= q.y && wy < q.y + q.height)) {
          continue;
        }
        const dx = wx - ox;
        const lx = rotated ? dx * cos + dy * sin : dx;
        const ly = rotated ? -dx * sin + dy * cos : dy;
        const col = roundHalfAway(lx / layer.resolution);
        const row = roundHalfAway(layer.height - 1 - ly / layer.resolution);
        if (col < 0 || col >= layer.width || row < 0 || row >= layer.height) continue;
        const incoming = layer.cells[row * layer.width + col];
        if (incoming === Cell.NoData) continue;
        const at = r * width + c;
        out[at] = blendCell(layer.blend_mode, out[at], incoming);
      }
    }
  }
  return { width, height, origin: [minX, minY, 0], resolution, cells: out };
}
