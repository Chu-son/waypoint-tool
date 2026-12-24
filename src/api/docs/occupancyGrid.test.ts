import { describe, expect, it } from 'vitest';
import { buildOccupancyGrid, evaluatePixel, type GridLayer } from './occupancyGrid';
import { Cell } from './blend';

/** An opaque gray image (`null` = transparent pixel), rows top first. */
function image(rows: (number | null)[][]) {
  const height = rows.length;
  const width = rows[0].length;
  const data = new Uint8Array(width * height * 4);
  rows.flat().forEach((g, i) => data.set(g === null ? [0, 0, 0, 0] : [g, g, g, 255], i * 4));
  return { width, height, data };
}

function layer(rows: (number | null)[][], overrides: Partial<GridLayer> = {}): GridLayer {
  return {
    image: image(rows),
    resolution: 1,
    origin: [0, 0, 0],
    negate: false,
    occupiedThresh: 0.65,
    freeThresh: 0.196,
    blend_mode: 'overwrite',
    z_index: 0,
    ...overrides,
  };
}

const U = -1;
const F = 0;
const O = 100;

describe('evaluatePixel', () => {
  it('reads a pixel by the ROS thresholds, the canonical unknown gray and transparency', () => {
    expect(evaluatePixel(0, 0, 0, 255, false, 0.65, 0.196)).toBe(Cell.Obstacle);
    expect(evaluatePixel(254, 254, 254, 255, false, 0.65, 0.196)).toBe(Cell.Free);
    expect(evaluatePixel(205, 205, 205, 255, false, 0.65, 0.196)).toBe(Cell.Unknown);
    expect(evaluatePixel(255, 255, 255, 0, false, 0.65, 0.196)).toBe(Cell.Unknown);
    // Negated maps: dark is free.
    expect(evaluatePixel(0, 0, 0, 255, true, 0.65, 0.196)).toBe(Cell.Free);
  });
});

describe('buildOccupancyGrid', () => {
  it('gives ROS values, top row first, with the box and pose of the layers', () => {
    const grid = buildOccupancyGrid([layer([[0, 255], [205, 255]], { origin: [2, 3, 0.5] })]);

    expect(grid).toMatchObject({ width: 2, height: 2, resolution: 1, origin: [2, 3, 0.5] });
    expect([...grid.values]).toEqual([O, F, U, F]);
  });

  it('puts an upper layer over the base, leaving the base where the upper one is transparent', () => {
    const base = layer([[254, 254], [254, 254]]);
    const top = layer([[null, 0], [null, null]], { z_index: 1 });

    const grid = buildOccupancyGrid([top, base]);

    expect([...grid.values]).toEqual([F, O, F, F]);
  });

  it('covers every layer at the finest resolution, unknown where none reaches', () => {
    const coarse = layer([[254]], { resolution: 2 });
    const fine = layer([[0]], { origin: [3, 0, 0], z_index: 1 });

    const grid = buildOccupancyGrid([coarse, fine]);

    // Cells are sampled at their corner and rounded to the nearest pixel, as in the backend: the coarse
    // pixel covers the cells whose corner rounds onto it.
    expect(grid).toMatchObject({ width: 4, height: 2, resolution: 1 });
    expect([...grid.values]).toEqual([U, U, U, U, F, U, U, O]);
  });

  it('uses only the clipped part of a layer', () => {
    const clipped = layer([[0, 0]], { clip: { rects: [{ x: 1, y: 0, width: 1, height: 1 }] } });

    expect([...buildOccupancyGrid([clipped]).values]).toEqual([U, O]);
  });

  it('refuses no layers, as the backend', () => {
    expect(() => buildOccupancyGrid([])).toThrow(/No visible map layers/);
  });
});
