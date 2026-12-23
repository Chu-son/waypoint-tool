const LEFT_PANEL = { x: 76, y: 36, width: 280, height: 834 };
const RIGHT_PANEL = { x: 1092, y: 36, width: 320, height: 834 };

async function openWaypoints(app) {
  await app.openProject('waypoints');
  await app.expand('外周ルート');
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '05-waypoints/tree',
    steps: async (app) => {
      await openWaypoints(app);
      await app.selectInTree('WP-05');
    },
    clip: LEFT_PANEL,
  },
  {
    id: '05-waypoints/tree-menu',
    steps: async (app) => {
      await openWaypoints(app);
      await app.treeContextMenu('WP-05');
    },
    clip: (page) => page.getByRole('menu'),
  },
  {
    id: '05-waypoints/inspector',
    steps: async (app) => {
      await openWaypoints(app);
      await app.selectInTree('WP-05');
    },
    clip: RIGHT_PANEL,
  },
  {
    id: '05-waypoints/highlight-excluded',
    steps: async (app) => {
      await openWaypoints(app);
      await app.openMenu('表示');
      await app.page.getByRole('button', { name: '抑制・非表示のウェイポイントを強調' }).click();
      await app.idle();
    },
  },
  {
    id: '05-waypoints/snap-input',
    steps: async (app) => {
      await app.openProject('basic');
      await app.selectInTree('充電ステーション');
      await app.press('p');
      await app.page.mouse.move(600, 540);
      await app.page.keyboard.type('12.5');
      await app.idle();
    },
  },
  {
    id: '05-waypoints/bulk-edit',
    steps: async (app) => {
      await openWaypoints(app);
      await app.selectInTree('WP-02');
      await app.selectInTree('WP-04', ['Shift']);
    },
    clip: RIGHT_PANEL,
  },
  {
    id: '05-waypoints/attribute-cards',
    steps: async (app) => {
      await app.openProject('attributes');
      await app.openMenu('表示');
      await app.page.getByRole('button', { name: 'カード: すべてのウェイポイント' }).click();
      await app.openMenu('表示');
      await app.page.getByRole('button', { name: 'カードの詳しさ: すべての行' }).click();
      await app.zoom(600, 600, 4);
      await app.expand('外周ルート');
      await app.selectInTree('WP-01');
    },
  },
  {
    id: '05-waypoints/base-pose',
    steps: async (app) => {
      await app.openProject('basic');
      await app.selectInTree('外周ルート');
    },
  },
];
