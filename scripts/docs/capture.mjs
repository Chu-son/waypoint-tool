// Takes the manual's screenshots: `npm run docs:shots [-- --only <text>]`.
// `-- --check [--out <dir>]` takes them without saving and lists the images that would change (and, with
// --out, writes the new ones there); it exits with 1 when any would. CI runs it as a warning only.
//
// Starts the app in screenshot mode (`vite --mode docs`: fixture files, scripted dialogs; see
// src/api/docs/), then runs each shot of scenarios/index.mjs in a fresh browser context with the same
// settings (Japanese, Carbon, dark, 100%) and saves it under docs/manual/<chapter>/images/.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer, loadConfigFromFile } from 'vite';
import { fixtureProjects } from './fixtures/projects.mjs';
import { appSteps } from './lib/app.mjs';
import { pluginRunnerMiddleware } from './lib/pluginRunner.mjs';
import { shots } from './scenarios/index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MANUAL_DIR = path.join(ROOT, 'docs/manual');
const FIXTURE_PROJECTS_DIR = path.join(ROOT, 'scripts/docs/fixtures/projects');
const PORT = 1430;
const APP_URL = `http://localhost:${PORT}/`;
const VIEWPORT = { width: 1440, height: 900 };

/** The settings every shot starts with (the persisted part of the store, src/stores/appStore.ts). */
const SETTINGS = { language: 'ja', designStyle: 'carbon', themeMode: 'dark', uiScale: 1 };

// Motion would make the shots differ from run to run; the caret blinks.
const STILL_CSS = `*, *::before, *::after {
  transition: none !important; animation: none !important; caret-color: transparent !important;
}`;

function parseArgs(argv) {
  const args = { only: null, check: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--only') args.only = argv[++i] ?? '';
    else if (argv[i] === '--check') args.check = true;
    else if (argv[i] === '--out') args.out = path.resolve(argv[++i] ?? '');
    else throw new Error(`Unknown option: ${argv[i]}`);
  }
  return args;
}

function storageVersion() {
  const source = fs.readFileSync(path.join(ROOT, 'src/stores/migrations/storageMigration.ts'), 'utf8');
  const match = source.match(/export const STORAGE_VERSION = (\d+)/);
  if (!match) throw new Error('STORAGE_VERSION not found in storageMigration.ts');
  return Number(match[1]);
}

function writeFixtureProjects() {
  fs.mkdirSync(FIXTURE_PROJECTS_DIR, { recursive: true });
  for (const [name, data] of Object.entries(fixtureProjects())) {
    fs.writeFileSync(path.join(FIXTURE_PROJECTS_DIR, `${name}.wptroj`), `${JSON.stringify(data, null, 2)}\n`);
  }
}

/**
 * The app in screenshot mode, able to run the bundled plugins. No file watching: nothing changes during a run
 * (and watching can hit the OS limit).
 */
async function startVite() {
  const env = { command: 'serve', mode: 'docs', isSsrBuild: false, isPreview: false };
  const loaded = await loadConfigFromFile(env, path.join(ROOT, 'vite.config.ts'), ROOT, 'warn');
  const config = loaded?.config ?? {};
  const server = await createServer({
    ...config,
    configFile: false,
    root: ROOT,
    mode: 'docs',
    logLevel: 'warn',
    plugins: [...(config.plugins ?? []), pluginRunnerMiddleware(path.join(ROOT, 'python_sdk'))],
    server: { ...config.server, port: PORT, strictPort: true, watch: null, hmr: false },
  });
  await server.listen();
  return server;
}

/**
 * The part of the page a shot keeps: everything ('full'), a fixed rectangle, or the box around the elements a
 * function picks (one locator or several), widened by `pad` pixels and kept inside the viewport.
 */
async function clipRect(page, shot) {
  const clip = shot.clip ?? 'full';
  if (clip === 'full') return undefined;
  if (typeof clip === 'object' && 'width' in clip) return clip;
  const picked = clip(page);
  const boxes = await Promise.all((Array.isArray(picked) ? picked : [picked]).map((l) => l.boundingBox()));
  if (boxes.some((b) => !b)) throw new Error('An element to clip to is not on screen');
  const pad = shot.pad ?? 8;
  const left = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const top = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const right = Math.min(VIEWPORT.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
  const bottom = Math.min(VIEWPORT.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The time every shot is taken at. */
const SHOT_TIME = new Date('2026-04-01T10:00:00+09:00');

/** Where a shot's image lives in the manual. */
function imageFile(shotId) {
  const [chapter, name] = shotId.split('/');
  return path.join(MANUAL_DIR, chapter, 'images', `${name}.png`);
}

/** Takes the shot and returns the PNG. */
async function captureShot(browser, shot, persisted) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    colorScheme: 'dark',
  });
  await context.addInitScript((value) => {
    localStorage.setItem('waypoint-tool-storage', value);
    // New ids (shown in the inspector) and anything else random come out the same in every run.
    let id = 0;
    crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}`;
    let seed = 1;
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, JSON.stringify(persisted));
  const page = await context.newPage();
  // Dates on screen (export file names, "last opened") stay the same from run to run; timers still run.
  await page.clock.setFixedTime(SHOT_TIME);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    await page.goto(APP_URL);
    await page.waitForFunction(() => window.__wptDocs !== undefined);
    await page.addStyleTag({ content: STILL_CSS });
    const app = appSteps(page);
    await shot.steps(app);
    await app.idle();

    const png = await page.screenshot({ clip: await clipRect(page, shot) });
    if (errors.length > 0) throw new Error(`Page errors:\n${errors.join('\n')}`);
    return png;
  } finally {
    await context.close();
  }
}

function writeFile(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

/** Every image in the chapters' images folders. */
function manualImages() {
  return fs
    .readdirSync(MANUAL_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const dir = path.join(MANUAL_DIR, entry.name, 'images');
      return fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => path.join(dir, name)) : [];
    });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const selected = shots.filter((s) => args.only === null || s.id.includes(args.only));
  if (selected.length === 0) throw new Error(`No shot matches "${args.only}"`);

  writeFixtureProjects();
  const persisted = { state: SETTINGS, version: storageVersion() };
  const server = await startVite();
  let browser;
  let failed = 0;
  const changed = [];
  try {
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const shot of selected) {
      const started = Date.now();
      try {
        const png = await captureShot(browser, shot, persisted);
        const file = imageFile(shot.id);
        const seconds = ((Date.now() - started) / 1000).toFixed(1);
        if (args.check) {
          const old = fs.existsSync(file) ? fs.readFileSync(file) : null;
          if (old === null || !old.equals(png)) {
            changed.push(`${old === null ? 'new' : 'changed'}: ${path.relative(ROOT, file)}`);
            if (args.out) writeFile(path.join(args.out, path.relative(MANUAL_DIR, file)), png);
          }
          console.log(`✓ ${shot.id} (${seconds}s)`);
        } else {
          writeFile(file, png);
          console.log(`✓ ${shot.id} → ${path.relative(ROOT, file)} (${seconds}s)`);
        }
      } catch (err) {
        failed++;
        console.error(`✗ ${shot.id}: ${err instanceof Error ? err.message : err}`);
      }
    }
  } finally {
    await browser?.close();
    await server.close();
  }
  console.log(`${selected.length - failed}/${selected.length} shots taken.`);
  if (args.check) {
    // Images no scenario takes would never be updated.
    const taken = new Set(shots.map((s) => imageFile(s.id)));
    const untaken = args.only === null ? manualImages().filter((file) => !taken.has(file)) : [];
    for (const file of untaken) changed.push(`no scenario takes: ${path.relative(ROOT, file)}`);
    if (changed.length > 0) {
      console.log(`Out of date (run \`npm run docs:shots\`):\n  ${changed.join('\n  ')}`);
      process.exitCode = 1;
    } else {
      console.log('All images are up to date.');
    }
  }
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
