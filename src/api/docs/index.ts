import type { PluginManifest } from '../../types/store';
import { version as appVersion } from '../../../package.json';
import sdkInit from '../../../python_sdk/wpt_plugin/__init__.py?raw';
import { MockAppAPI } from '../app/mock';
import { DocsBackendAPI } from './backend';
import { ScriptedDialogAPI } from './dialog';
import type { GrayImage } from './mapFiles';

/**
 * The manual's screenshot mode: `vite --mode docs` (`npm run docs:shots`). The app runs in a plain browser on
 * the fixture files, and the capture script drives it (scripts/docs/). Never on in the app itself.
 */
export const isDocsMode = () => import.meta.env.MODE === 'docs';

async function encodeGrayPng({ width, height, pixels }: GrayImage): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas to encode the map image');
  const rgba = new ImageData(width, height);
  for (let i = 0; i < pixels.length; i++) {
    rgba.data[i * 4] = rgba.data[i * 4 + 1] = rgba.data[i * 4 + 2] = pixels[i];
    rgba.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(rgba, 0, 0);
  return canvas.toDataURL('image/png');
}

async function decodeImage(dataUrl: string) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas to decode the layer image');
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function bundledPluginManifests(): Record<string, PluginManifest> {
  const files = import.meta.glob<PluginManifest>('/python_sdk/*/manifest.json', { eager: true, import: 'default' });
  return Object.fromEntries(
    Object.entries(files).map(([file, manifest]) => [file.split('/').slice(-2, -1)[0], manifest]),
  );
}

/** Where the capture script's dev server runs a bundled plugin (scripts/docs/lib/pluginRunner.mjs). */
const RUN_PLUGIN_URL = '/__docs/run-plugin';

async function runBundledPlugin(pluginId: string, context: unknown): Promise<unknown> {
  const response = await window.fetch(RUN_PLUGIN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plugin: pluginId, context }),
  });
  const body = await response.json().catch(() => ({ error: `${response.status} ${response.statusText}` }));
  if (!response.ok) throw new Error(`Plugin execution failed:\n${body.error}`);
  return body.result;
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function createDocsBackend(): DocsBackendAPI {
  return new DocsBackendAPI({
    fetch: (url) => window.fetch(url),
    encodeGrayPng,
    decodeImage,
    pluginManifests: bundledPluginManifests(),
    runBundledPlugin,
    deflate,
    sdkVersion: /^__version__\s*=\s*["']([^"']+)["']/m.exec(sdkInit)?.[1],
  });
}

/** The browser app, showing the version being documented rather than the mock's. */
export class DocsAppAPI extends MockAppAPI {
  async getVersion(): Promise<string> {
    return appVersion;
  }
}

export { ScriptedDialogAPI };
