/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '09-footprint-routing/footprint-settings',
    steps: async (app) => {
      await app.openProject('routing');
      await app.openSettings('ロボットの外形');
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '09-footprint-routing/route-menu',
    steps: async (app) => {
      await app.openProject('routing');
      await app.page.getByRole('button', { name: /経路: 直線/ }).click();
      await app.idle();
    },
  },
  {
    id: '09-footprint-routing/footprints',
    steps: async (app) => {
      await app.openProject('routing');
      await app.openMenu('表示');
      await app.page.getByRole('button', { name: 'ロボットの外形を表示' }).click();
      await app.zoom(761, 655, 34);
      await app.page.mouse.move(1000, 890);
      await app.idle();
    },
  },
];
