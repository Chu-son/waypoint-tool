// Steps the screenshot scenarios share. They work the app through its UI, as a user would; `window.__wptDocs`
// (src/services/docsCapture.ts) only answers the dialogs and says when the screen has settled.

import { PROJECTS_DIR } from '../fixtures/projects.mjs';

/** Wraps a Playwright page with the steps the scenarios use. */
export function appSteps(page) {
  const app = {
    page,

    /** Waits until nothing is loading and the canvas has been painted. */
    async idle() {
      await page.evaluate(() => window.__wptDocs.idle());
    },

    /** Answers the next file dialogs with these app paths, in order. */
    async queuePaths(...paths) {
      await page.evaluate((p) => window.__wptDocs.dialog.queuePaths(...p), paths);
    },

    /** Opens a fixture project (fixtures/projects.mjs) from the welcome screen. */
    async openProject(name) {
      await app.queuePaths(`${PROJECTS_DIR}/${name}.wptroj`);
      await page.getByRole('button', { name: 'プロジェクトを開く...' }).click();
      await page.getByRole('heading', { name: 'ようこそ' }).waitFor({ state: 'detached' });
      await app.idle();
    },
  };
  return app;
}
