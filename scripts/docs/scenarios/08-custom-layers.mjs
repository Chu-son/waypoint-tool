/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '08-custom-layers/new-layer',
    steps: async (app) => {
      await app.openProject('annotations');
      await app.showPanel('レイヤー');
      await app.page.getByRole('button', { name: 'カスタムレイヤー' }).click();
      await app.idle();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '08-custom-layers/map-edit',
    steps: async (app) => {
      await app.openProject('annotations');
      await app.showPanel('レイヤー');
      // Selected first: see 04-maps-layers/layer-menu.
      await app.selectInTree('一時通行止め');
      await app.showPanel('レイヤー');
      await app.treeContextMenu('一時通行止め');
      await app.page.getByRole('menuitem', { name: 'ベクター編集を開始' }).click();
      await app.zoom(720, 500, 6);
      await app.page.getByText('矩形 #1', { exact: true }).click();
      await app.idle();
    },
  },
  {
    id: '08-custom-layers/occupancy',
    steps: async (app) => {
      await app.openProject('annotations');
      await app.zoom(720, 500, 6);
      await app.press('Control+h');
    },
  },
];
