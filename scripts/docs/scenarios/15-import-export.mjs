/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '15-import-export/export',
    steps: async (app) => {
      await app.openProject('exporting');
      await app.press('Control+e');
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '15-import-export/import-menu',
    steps: async (app) => {
      await app.openProject('basic');
      await app.page.getByRole('button', { name: /^インポート\.\.\.（/ }).click();
      await app.idle();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '15-import-export/import-waypoints',
    steps: async (app) => {
      await app.openProject('basic');
      await app.page.getByRole('button', { name: /^インポート\.\.\.（/ }).click();
      await app.page.getByRole('dialog').getByRole('button', { name: /^ウェイポイント / }).click();
      await app.queuePaths('/home/user/waypoint-projects/exported/route.yaml');
      await app.page.getByRole('button', { name: '参照', exact: true }).click();
      await app.idle();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '15-import-export/import-project',
    steps: async (app) => {
      await app.openProject('basic');
      await app.page.getByRole('button', { name: /^インポート\.\.\.（/ }).click();
      await app.page.getByRole('button', { name: /ほかのプロジェクトから/ }).click();
      await app.queuePaths('/home/user/waypoint-projects/projects/exporting.wptroj');
      await app.page.getByRole('button', { name: '参照', exact: true }).click();
      await app.page.getByText('設定', { exact: true }).waitFor();
      await app.idle();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '15-import-export/templates',
    steps: async (app) => {
      await app.openProject('exporting');
      await app.openSettings('エクスポートテンプレート');
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '15-import-export/export-maps',
    steps: async (app) => {
      await app.openProject('exporting');
      await app.openMenu('ファイル');
      await app.page.getByRole('button', { name: 'マップとカスタムレイヤーをエクスポート...' }).click();
      await app.idle();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '15-import-export/export-region',
    steps: async (app) => {
      await app.openProject('exporting');
      await app.showPanel('レイヤー');
      await app.page.mouse.move(1000, 890);
      await app.idle();
    },
  },
];
