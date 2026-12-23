const PLUGINS = ['Noise Filtered Sweep Pipeline', 'Morphological Noise Filter', 'Rect Search Generator'];

/** Opens the sample pipeline and draws its sweep rectangle on the open area east of the loop. */
async function setUpPipeline(app) {
  await app.openProject('basic');
  await app.enablePlugins(...PLUGINS);
  await app.showPanel('プラグイン');
  await app.page.getByText('Noise Filtered Sweep Pipeline', { exact: true }).click();
  await app.idle();
  await app.page.mouse.move(790, 470);
  await app.page.mouse.down();
  await app.page.mouse.move(830, 540, { steps: 5 });
  await app.page.mouse.move(865, 620, { steps: 5 });
  await app.page.mouse.up();
  await app.idle();
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '13-pipelines/setup',
    steps: setUpPipeline,
  },
  {
    id: '13-pipelines/result',
    steps: async (app) => {
      await setUpPipeline(app);
      await app.page.getByRole('button', { name: 'パイプラインを実行' }).click();
      await app.idle();
    },
  },
];
