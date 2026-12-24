/** Switches to the sample Custom UI (custom-ui.sample.json) from the help menu. */
async function switchToSample(app) {
  await app.openProject('basic');
  await app.openMenu('ヘルプ');
  await app.page.getByRole('button', { name: /^Custom UI に切り替え/ }).click();
  await app.idle();
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '16-custom-ui/help-menu',
    steps: async (app) => {
      await app.openProject('basic');
      await app.openMenu('ヘルプ');
    },
    clip: (page) => [page.getByRole('button', { name: 'ヘルプ', exact: true }), page.getByRole('button', { name: /^Custom UI に切り替え/ })],
  },
  {
    id: '16-custom-ui/sample',
    steps: switchToSample,
  },
];
