/** Loads map1 into an empty project and fits the view, as the tutorial does. */
async function newProjectWithMap(app) {
  await app.newProject();
  await app.queuePaths(app.mapPath('map1/map1.yaml'));
  await app.page.getByRole('button', { name: 'マップを読み込む' }).click();
  await app.idle();
  await app.page.getByRole('button', { name: 'フィット' }).click();
  await app.idle();
}

// Screen points on map1's south corridor once the view is fitted (1440×900, both panels open).
const ROUTE = [
  [600, 655],
  [680, 655],
  [760, 650],
  [760, 560],
];

/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '01-getting-started/welcome',
    steps: async (app) => {
      await app.page.getByRole('heading', { name: 'ようこそ' }).waitFor();
    },
    clip: (page) => page.getByRole('dialog'),
  },
  {
    id: '01-getting-started/map-loaded',
    steps: newProjectWithMap,
  },
  {
    id: '01-getting-started/waypoints-added',
    steps: async (app) => {
      await newProjectWithMap(app);
      await app.press('p');
      for (const [x, y] of ROUTE) {
        await app.page.mouse.click(x, y);
        await app.idle();
      }
    },
  },
];
