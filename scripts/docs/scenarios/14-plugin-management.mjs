/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '14-plugin-management/settings',
    steps: async (app) => {
      await app.openProject('basic');
      await app.openSettings('プラグイン');
    },
    clip: (page) => page.getByRole('dialog'),
  },
];
