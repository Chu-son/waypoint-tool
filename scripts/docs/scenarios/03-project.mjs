/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '03-project/file-menu',
    steps: async (app) => {
      await app.openProject('basic');
      await app.openMenu('ファイル');
    },
    clip: (page) => [page.getByRole('button', { name: 'ファイル', exact: true }), page.getByRole('button', { name: /^終了 / })],
  },
];
