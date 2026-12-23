/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '02-workspace/overview',
    steps: async (app) => {
      await app.openProject('basic');
    },
  },
  {
    id: '02-workspace/tab-menu',
    steps: async (app) => {
      await app.openProject('basic');
      await app.page.getByRole('tab', { name: 'インスペクター', exact: true }).click({ button: 'right' });
      await app.idle();
    },
    clip: (page) => [page.getByRole('menu'), page.getByRole('tab', { name: 'インスペクター', exact: true })],
  },
  {
    id: '02-workspace/two-columns',
    steps: async (app) => {
      await app.openProject('basic');
      await app.page.getByRole('tab', { name: 'インスペクター', exact: true }).click({ button: 'right' });
      await app.page.getByRole('menuitem', { name: '下のグループへ移動' }).click();
      await app.showPanel('インスペクター');
      await app.selectInTree('充電ステーション');
    },
  },
  {
    id: '02-workspace/status-bar',
    steps: async (app) => {
      await app.openProject('basic');
      await app.selectInTree('充電ステーション');
      // The cursor over the map, so that its coordinates and the distance from the last waypoint are shown.
      await app.page.mouse.move(720, 450);
      await app.idle();
    },
    clip: { x: 0, y: 870, width: 1440, height: 30 },
  },
  {
    id: '02-workspace/settings-appearance',
    steps: async (app) => {
      await app.openProject('basic');
      await app.openSettings('外観');
    },
    clip: (page) => page.getByRole('dialog'),
  },
];
