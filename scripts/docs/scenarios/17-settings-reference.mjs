/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '17-settings-reference/general',
    steps: async (app) => {
      await app.openProject('basic');
      await app.openSettings('一般');
    },
    clip: (page) => page.getByRole('dialog'),
  },
];
