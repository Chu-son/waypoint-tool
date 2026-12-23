/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '11-conditional-styles/canvas',
    steps: async (app) => {
      await app.openProject('styles');
      await app.zoom(680, 530, 4);
      await app.page.mouse.move(1000, 890);
      await app.idle();
    },
  },
  {
    id: '11-conditional-styles/rules',
    steps: async (app) => {
      await app.openProject('styles');
      await app.openSettings('条件付きスタイル');
    },
    clip: (page) => page.getByRole('dialog'),
  },
];
