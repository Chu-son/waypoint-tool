const PLUGINS = ['Rect Search Generator', 'Interpolation Generator', 'Zigzag Path Generator'];

/** Starts the rectangle sweep and draws its rectangle on the open area east of the loop. */
async function placeSweep(app) {
  await app.openProject('basic');
  await app.enablePlugins(...PLUGINS);
  await app.showPanel('プラグイン');
  await app.page.getByText('Rect Search Generator', { exact: true }).click();
  await app.idle();
  await app.page.mouse.move(790, 470);
  await app.page.mouse.down();
  await app.page.mouse.move(830, 540, { steps: 5 });
  await app.page.mouse.move(865, 620, { steps: 5 });
  await app.page.mouse.up();
  await app.idle();
}

async function generateSweep(app) {
  await placeSweep(app);
  await app.page.getByRole('button', { name: 'パスを生成' }).click();
  await app.idle();
}

/** Splits WP-01 to WP-04 (the south side of the loop) into points at most 5 m apart. */
async function interpolate(app) {
  await app.openProject('flat');
  await app.enablePlugins(...PLUGINS);
  await app.showPanel('プラグイン');
  await app.page.getByText('Interpolation Generator', { exact: true }).click();
  await app.idle();
  const picks = app.page.getByRole('combobox').filter({ hasText: 'ウェイポイントを選択' });
  await picks.first().selectOption('0');
  await picks.last().selectOption('3');
  await app.page.getByText('最大間隔 (m)', { exact: true }).locator('xpath=following::input[1]').fill('5');
  await app.page.getByRole('button', { name: 'パスを生成' }).click();
  await app.idle();
  await app.showPanel('ウェイポイント');
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '12-generators/plugin-panel',
    steps: async (app) => {
      await app.openProject('basic');
      await app.enablePlugins(...PLUGINS);
      await app.showPanel('プラグイン');
    },
    clip: { x: 76, y: 36, width: 280, height: 300 },
  },
  {
    id: '12-generators/generator-add',
    steps: placeSweep,
  },
  {
    id: '12-generators/generated',
    steps: async (app) => {
      await generateSweep(app);
      await app.showPanel('ウェイポイント');
      await app.zoom(830, 545, 6);
      await app.page.mouse.move(1000, 890);
      await app.idle();
    },
  },
  {
    id: '12-generators/interpolation',
    steps: async (app) => {
      await interpolate(app);
      await app.expand('Interpolation Generator');
    },
  },
  {
    id: '12-generators/regenerate-conflict',
    steps: async (app) => {
      await generateSweep(app);
      await app.showPanel('ウェイポイント');
      await app.expand('Rect Search Generator');
      // Turn one generated point by hand, then ask for more lines.
      await app.selectInTree('[14]');
      await app.page.getByRole('button', { name: '180° 回す' }).click();
      await app.selectInTree('Rect Search Generator');
      await app.page.getByText('Number of Lines', { exact: true }).locator('xpath=following::input[1]').fill('7');
      await app.page.getByRole('button', { name: '経路を再生成' }).click();
      await app.idle();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '12-generators/input-edit',
    steps: async (app) => {
      await generateSweep(app);
      await app.page.getByRole('button', { name: 'キャンバスで編集' }).click();
      await app.zoom(830, 545, 6);
      await app.page.mouse.move(1000, 890);
      await app.idle();
    },
  },
];
