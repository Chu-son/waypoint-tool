const RIGHT_PANEL = { x: 1092, y: 36, width: 320, height: 834 };

/** Selects a waypoint of the attributes fixture and scrolls the inspector to its custom options. */
async function showOptions(app, name) {
  await app.openProject('attributes');
  await app.expand('外周ルート');
  await app.selectInTree(name);
  await app.page.getByRole('button', { name: 'カスタムオプション' }).scrollIntoViewIfNeeded();
  await app.page.getByRole('button', { name: 'カスタムオプション' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await app.idle();
}

/** Scrolls the settings page so that `locator` sits `above` pixels below the top of its scrolling area. */
async function scrollSettingsTo(app, locator, above) {
  await locator.evaluate((el, offset) => {
    let box = el.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY !== 'visible')) {
      box = box.parentElement;
    }
    if (!box) return;
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - offset;
  }, above);
  await app.idle();
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '06-attributes/schema-tab',
    steps: async (app) => {
      await app.openProject('attributes');
      await app.openSettings('オプションスキーマ');
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    // The through-tolerance option: two presets, and a default linked to a global field.
    id: '06-attributes/schema-field',
    steps: async (app) => {
      await app.openProject('attributes');
      await app.openSettings('オプションスキーマ');
      await scrollSettingsTo(app, app.page.getByLabel('through_tolerance の型', { exact: true }), 250);
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '06-attributes/schema-definitions',
    steps: async (app) => {
      await app.openProject('attributes');
      await app.openSettings('オプションスキーマ');
      await scrollSettingsTo(app, app.page.getByRole('heading', { name: '型定義', exact: true }), 0);
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '06-attributes/inspector-options',
    steps: (app) => showOptions(app, 'WP-08'),
    clip: RIGHT_PANEL,
  },
  {
    id: '06-attributes/preset',
    steps: (app) => showOptions(app, 'WP-04'),
    clip: RIGHT_PANEL,
  },
];
