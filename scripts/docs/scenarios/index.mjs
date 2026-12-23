// Every screenshot of the manual. A shot's `id` is `<chapter folder>/<name>`: it is saved as
// docs/manual/<chapter folder>/images/<name>.png, next to the page that shows it.
//
// - `steps(app)`: works the app into the state to show (see lib/app.mjs).
// - `clip` (optional): 'full' (default) or a CSS selector / Playwright locator function of the part to keep.

/** @typedef {{ id: string, steps: (app: ReturnType<import('../lib/app.mjs').appSteps>) => Promise<void>, clip?: 'full' | string | ((page: import('playwright').Page) => import('playwright').Locator) }} Shot */

/** @type {Shot[]} */
export const shots = [
  {
    id: '01-getting-started/welcome',
    steps: async (app) => {
      await app.page.getByRole('heading', { name: 'ようこそ' }).waitFor();
      await app.idle();
    },
  },
  {
    id: '02-workspace/overview',
    steps: async (app) => {
      await app.openProject('basic');
    },
  },
];
