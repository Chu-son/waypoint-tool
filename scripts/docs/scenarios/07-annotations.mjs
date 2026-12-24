const LEFT_PANEL = { x: 76, y: 36, width: 280, height: 834 };
const RIGHT_PANEL = { x: 1092, y: 36, width: 320, height: 834 };

async function openAnnotations(app) {
  await app.openProject('annotations');
  await app.showPanel('アノテーション');
  await app.expand('安全設備');
}

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '07-annotations/overview',
    steps: async (app) => {
      await openAnnotations(app);
      await app.zoom(690, 420, 2);
      await app.selectInTree('進入禁止エリア');
    },
  },
  {
    id: '07-annotations/tree',
    steps: async (app) => {
      await openAnnotations(app);
      await app.selectInTree('仮想壁');
    },
    clip: LEFT_PANEL,
  },
  {
    id: '07-annotations/edit-mode',
    steps: async (app) => {
      await openAnnotations(app);
      await app.page.getByRole('button', { name: '追加', exact: true }).click();
      // The tool bar does not fit beside both panels at this width; folding the right one shows all tools.
      await app.page.getByRole('tab', { name: 'インスペクター', exact: true }).click();
      await app.idle();
    },
    clip: { x: 420, y: 46, width: 990, height: 64 },
  },
  {
    id: '07-annotations/inspector',
    steps: async (app) => {
      await openAnnotations(app);
      await app.selectInTree('仮想壁');
    },
    clip: RIGHT_PANEL,
  },
];
