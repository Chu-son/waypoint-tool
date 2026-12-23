/** The right panel (layers / inspector), 1440×900 with both panels open. */
const RIGHT_PANEL = { x: 1092, y: 36, width: 320, height: 834 };

async function openLayers(app) {
  await app.openProject('layers');
  await app.page.getByRole('button', { name: 'フィット' }).click();
  await app.idle();
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '04-maps-layers/layer-panel',
    steps: async (app) => {
      await openLayers(app);
      await app.selectInTree('map1');
      await app.showPanel('レイヤー');
    },
  },
  {
    id: '04-maps-layers/map-inspector',
    steps: async (app) => {
      await openLayers(app);
      await app.selectInTree('map1');
      await app.showPanel('インスペクター');
    },
    clip: RIGHT_PANEL,
  },
  {
    // The 別棟 layer group: its inspector moves every layer in it together.
    id: '04-maps-layers/group-adjust',
    steps: async (app) => {
      await openLayers(app);
      await app.selectInTree('別棟');
      await app.showPanel('インスペクター');
    },
    clip: RIGHT_PANEL,
  },
  {
    id: '04-maps-layers/layer-menu',
    steps: async (app) => {
      await openLayers(app);
      // Right-clicking a layer that is not selected selects it, which brings the inspector forward and takes
      // the menu away with the layer tree; select it first.
      await app.selectInTree('map1');
      await app.showPanel('レイヤー');
      await app.treeContextMenu('map1');
    },
    clip: (page) => [page.getByRole('menu'), page.locator('li[data-tree-item-id="map1"]')],
  },
  {
    id: '04-maps-layers/use-area',
    steps: async (app) => {
      await openLayers(app);
      await app.selectInTree('map1');
      await app.showPanel('インスペクター');
      await app.page.getByRole('switch', { name: 'このマップの一部だけを使う' }).click();
      await app.page.getByRole('button', { name: '右半分' }).click();
      await app.idle();
    },
  },
  {
    id: '04-maps-layers/occupancy',
    steps: async (app) => {
      await openLayers(app);
      await app.press('Control+h');
    },
  },
  {
    id: '04-maps-layers/geo-card',
    steps: async (app) => {
      await openLayers(app);
      await app.page.getByTitle('地理ベースマップを表示').click();
      const expand = app.page.getByTitle('設定を開く');
      if (await expand.isVisible()) await expand.click();
      await app.idle();
    },
    clip: RIGHT_PANEL,
  },
];
