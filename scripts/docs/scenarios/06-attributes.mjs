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
