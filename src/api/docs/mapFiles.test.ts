import { describe, expect, it } from 'vitest';
import { decodePgm, parseRosMapYaml } from './mapFiles';

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe('parseRosMapYaml', () => {
  it('reads the fields of a ROS map YAML', () => {
    const yaml = [
      'image: map1.pgm',
      'mode: trinary',
      'resolution: 0.05',
      'origin: [-130, -99.5, 0]  # meters',
      'negate: 0',
      'occupied_thresh: 0.65',
      'free_thresh: 0.25',
    ].join('\n');

    expect(parseRosMapYaml(yaml)).toEqual({
      image: 'map1.pgm',
      resolution: 0.05,
      origin: [-130, -99.5, 0],
      negate: 0,
      occupied_thresh: 0.65,
      free_thresh: 0.25,
    });
  });

  it('accepts a quoted image name, a two-element origin and no negate', () => {
    const yaml = "image: 'my map.png'\r\nresolution: 0.1\r\norigin: [1, 2]\r\noccupied_thresh: 0.6\r\nfree_thresh: 0.2";

    expect(parseRosMapYaml(yaml)).toMatchObject({ image: 'my map.png', origin: [1, 2, 0], negate: 0 });
  });

  it.each([
    ['no image', 'resolution: 0.05\norigin: [0, 0, 0]\noccupied_thresh: 0.65\nfree_thresh: 0.2', /image/],
    ['an origin that is not a list', 'image: a.pgm\nresolution: 0.05\norigin: 0\noccupied_thresh: 1\nfree_thresh: 0', /origin/],
    ['no resolution', 'image: a.pgm\norigin: [0, 0, 0]\noccupied_thresh: 0.65\nfree_thresh: 0.2', /resolution/],
  ])('rejects a YAML with %s', (_case, yaml, message) => {
    expect(() => parseRosMapYaml(yaml)).toThrow(message);
  });
});

describe('decodePgm', () => {
  it('reads a binary PGM, skipping header comments', () => {
    const pgm = bytes('P5\n# Created by GIMP\n3 2\n255\n', [0, 128, 255, 10, 20, 30]);

    expect(decodePgm(pgm)).toEqual({ width: 3, height: 2, pixels: new Uint8Array([0, 128, 255, 10, 20, 30]) });
  });

  it('reads a plain PGM and scales its values to 0–255', () => {
    const pgm = bytes('P2\n2 2\n15\n0 15\n5 10\n');

    expect(decodePgm(pgm).pixels).toEqual(new Uint8Array([0, 255, 85, 170]));
  });

  it('reads 16-bit samples', () => {
    const pgm = bytes('P5 1 1 65535\n', [0xff, 0xff]);

    expect(decodePgm(pgm).pixels).toEqual(new Uint8Array([255]));
  });

  it.each([
    ['another format', bytes('P6\n1 1\n255\n', [0, 0, 0])],
    ['a broken header', bytes('P5\n0 1\n255\n')],
    ['missing pixels', bytes('P5\n2 2\n255\n', [1, 2])],
  ])('rejects %s', (_case, pgm) => {
    expect(() => decodePgm(pgm)).toThrow();
  });
});
