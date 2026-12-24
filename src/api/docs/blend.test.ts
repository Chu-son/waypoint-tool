import { describe, expect, it } from 'vitest';
import { blendLayers, Cell, classifyPixels, type BlendLayer } from './blend';

const U = Cell.Unknown;
const F = Cell.Free;
const O = Cell.Obstacle;
const N = Cell.NoData;

/** A layer of `rows` (top row first) with 1 m cells, its bottom-left corner at `origin`. */
function layer(rows: number[][], overrides: Partial<BlendLayer> = {}): BlendLayer {
  return {
    width: rows[0].length,
    height: rows.length,
    cells: new Uint8Array(rows.flat()),
    resolution: 1,
    origin: [0, 0, 0],
    blend_mode: 'overwrite',
    z_index: 0,
    ...overrides,
  };
}

const rowsOf = (result: ReturnType<typeof blendLayers>) =>
  Array.from({ length: result.height }, (_, r) => [...result.cells.subarray(r * result.width, (r + 1) * result.width)]);

describe('classifyPixels', () => {
  it('sorts pixels by gray level and leaves transparent ones out', () => {
    const rgba = new Uint8Array([0, 0, 0, 255, 254, 254, 254, 255, 205, 205, 205, 255, 0, 0, 0, 0, 89, 89, 89, 255, 230, 230, 230, 255]);

    expect([...classifyPixels({ width: 6, height: 1, data: rgba })]).toEqual([O, F, U, N, O, F]);
  });
});

describe('blendLayers', () => {
  it('covers the box around all layers, unknown where none has data', () => {
    const result = blendLayers([layer([[F]]), layer([[O]], { origin: [2, 1, 0], z_index: 1 })]);

    expect(result).toMatchObject({ width: 3, height: 2, origin: [0, 0, 0], resolution: 1 });
    expect(rowsOf(result)).toEqual([
      [U, U, O],
      [F, U, U],
    ]);
  });

  it.each([
    ['overwrite', [O, F, F, N], [U, U, O, O], [O, F, F, O]],
    ['replace', [O, F, U, N], [F, O, O, O], [O, F, U, O]],
    ['merge_obstacles', [F, U, F, N], [O, O, U, F], [O, O, F, F]],
    ['merge_free', [O, U, O, N], [F, F, U, O], [F, F, O, O]],
  ])('applies %s over the layer below, skipping cells without data', (mode, top, below, expected) => {
    const result = blendLayers([layer([below]), layer([top], { blend_mode: mode, z_index: 1 })]);

    expect(rowsOf(result)).toEqual([expected]);
  });

  it('blends in z order whatever order the layers come in', () => {
    const result = blendLayers([layer([[F]], { z_index: 2 }), layer([[O]], { z_index: 1 })]);

    expect(rowsOf(result)).toEqual([[F]]);
  });

  it('uses only the part of a layer inside its clip', () => {
    const clip = { rects: [{ x: 1, y: 0, width: 1, height: 1 }] };
    const result = blendLayers([layer([[F, F]]), layer([[O, O]], { z_index: 1, clip })]);

    expect(rowsOf(result)).toEqual([[F, O]]);
  });

  it('turns a layer about its origin', () => {
    // 90° counter-clockwise: the image's top-left corner ends up at the bottom-left of the box, left of the origin.
    const image = [
      [O, F, F],
      [F, F, F],
      [F, F, F],
    ];

    const result = blendLayers([layer(image, { origin: [0, 0, Math.PI / 2] })]);

    expect(result.origin).toEqual([-3, 0, 0]);
    expect(rowsOf(result)).toEqual([
      [U, F, F],
      [U, F, F],
      [U, O, F],
    ]);
  });

  it('refuses an empty stack', () => {
    expect(() => blendLayers([])).toThrow();
  });
});
