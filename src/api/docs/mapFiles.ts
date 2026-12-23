/**
 * Reading ROS map files in the browser, for the manual's screenshot mode (`vite --mode docs`), where there is
 * no backend to do it. Covers what the sample maps use: a flat `key: value` YAML and a binary or plain PGM.
 */

export type RosMapYaml = {
  image: string;
  resolution: number;
  origin: [number, number, number];
  negate: number;
  occupied_thresh: number;
  free_thresh: number;
};

function parseScalar(raw: string): unknown {
  const value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map((part) => parseScalar(part));
  }
  const unquoted = value.replace(/^(['"])(.*)\1$/, '$2');
  if (unquoted !== value) return unquoted;
  const num = Number(value);
  return value !== '' && Number.isFinite(num) ? num : value;
}

function requireNumber(fields: Record<string, unknown>, key: string): number {
  const value = fields[key];
  if (typeof value !== 'number') throw new Error(`Map YAML: \`${key}\` must be a number`);
  return value;
}

/** The fields of a ROS map YAML. Throws when one the app needs is missing. */
export function parseRosMapYaml(text: string): RosMapYaml {
  const fields: Record<string, unknown> = {};
  for (const line of text.split(/\r?\n/)) {
    const content = line.replace(/#.*$/, '');
    const colon = content.indexOf(':');
    if (colon < 0) continue;
    const key = content.slice(0, colon).trim();
    if (key) fields[key] = parseScalar(content.slice(colon + 1));
  }

  const image = fields.image;
  if (typeof image !== 'string' || !image) throw new Error('Map YAML: `image` is missing');
  const origin = fields.origin;
  if (!Array.isArray(origin) || origin.length < 2 || origin.some((v) => typeof v !== 'number')) {
    throw new Error('Map YAML: `origin` must be a list of numbers');
  }
  return {
    image,
    resolution: requireNumber(fields, 'resolution'),
    origin: [origin[0], origin[1], origin[2] ?? 0] as [number, number, number],
    negate: typeof fields.negate === 'number' ? fields.negate : 0,
    occupied_thresh: requireNumber(fields, 'occupied_thresh'),
    free_thresh: requireNumber(fields, 'free_thresh'),
  };
}

export type GrayImage = { width: number; height: number; pixels: Uint8Array };

/** A PGM image (`P5` binary or `P2` plain), with values scaled to 0–255. */
export function decodePgm(bytes: Uint8Array): GrayImage {
  let offset = 0;
  const isSpace = (b: number) => b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d;
  const readToken = (): string => {
    for (;;) {
      while (offset < bytes.length && isSpace(bytes[offset])) offset++;
      if (bytes[offset] !== 0x23) break; // '#': a comment to the end of the line
      while (offset < bytes.length && bytes[offset] !== 0x0a) offset++;
    }
    const start = offset;
    while (offset < bytes.length && !isSpace(bytes[offset])) offset++;
    return String.fromCharCode(...bytes.subarray(start, offset));
  };

  const magic = readToken();
  if (magic !== 'P5' && magic !== 'P2') throw new Error(`Unsupported PGM format: ${magic || '(empty)'}`);
  const width = Number(readToken());
  const height = Number(readToken());
  const maxval = Number(readToken());
  if (!(width > 0 && height > 0 && maxval > 0 && maxval < 65536)) throw new Error('Invalid PGM header');

  const count = width * height;
  const pixels = new Uint8Array(count);
  const scale = (v: number) => (maxval === 255 ? v : Math.round((v * 255) / maxval));
  if (magic === 'P2') {
    for (let i = 0; i < count; i++) pixels[i] = scale(Number(readToken()));
    return { width, height, pixels };
  }

  offset++; // the single whitespace after maxval
  const bytesPerSample = maxval > 255 ? 2 : 1;
  if (bytes.length - offset < count * bytesPerSample) throw new Error('PGM data is shorter than its header says');
  for (let i = 0; i < count; i++) {
    const at = offset + i * bytesPerSample;
    pixels[i] = scale(bytesPerSample === 2 ? (bytes[at] << 8) | bytes[at + 1] : bytes[at]);
  }
  return { width, height, pixels };
}
