// Every screenshot of the manual. A shot's `id` is `<chapter folder>/<name>`: it is saved as
// docs/manual/<chapter folder>/images/<name>.png, next to the page that shows it.
//
// - `steps(app)`: works the app into the state to show (see lib/app.mjs).
// - `clip` (optional): 'full' (default), a rectangle `{ x, y, width, height }`, or `(page) => locator(s)`: the box
//   around those elements, widened by `pad` pixels (default 8).

/**
 * @typedef {import('playwright').Locator} Locator
 * @typedef {{
 *   id: string,
 *   steps: (app: ReturnType<import('../lib/app.mjs').appSteps>) => Promise<void>,
 *   clip?: 'full' | { x: number, y: number, width: number, height: number } | ((page: import('playwright').Page) => Locator | Locator[]),
 *   pad?: number,
 * }} Shot
 */

import gettingStarted from './01-getting-started.mjs';
import workspace from './02-workspace.mjs';
import project from './03-project.mjs';
import mapsLayers from './04-maps-layers.mjs';
import waypoints from './05-waypoints.mjs';
import attributes from './06-attributes.mjs';
import annotations from './07-annotations.mjs';
import customLayers from './08-custom-layers.mjs';
import footprintRouting from './09-footprint-routing.mjs';
import measure from './10-measure.mjs';
import conditionalStyles from './11-conditional-styles.mjs';
import generators from './12-generators.mjs';
import pipelines from './13-pipelines.mjs';
import pluginManagement from './14-plugin-management.mjs';
import importExport from './15-import-export.mjs';
import customUi from './16-custom-ui.mjs';
import settingsReference from './17-settings-reference.mjs';

/** @type {Shot[]} */
export const shots = [
  ...gettingStarted, ...workspace, ...project, ...mapsLayers, ...waypoints,
  ...attributes,
  ...annotations,
  ...customLayers,
  ...footprintRouting,
  ...measure,
  ...conditionalStyles,
  ...generators,
  ...pipelines,
  ...pluginManagement,
  ...importExport,
  ...customUi,
  ...settingsReference,
];
