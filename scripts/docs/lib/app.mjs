// Steps the screenshot scenarios share. They work the app through its UI, as a user would; `window.__wptDocs`
// (src/services/docsCapture.ts) only answers the dialogs and says when the screen has settled.
//
// Elements are found by their Japanese names: the manual and its shots are Japanese only, and a renamed
// label should fail the shot that shows it.

import { MAPS_DIR, PROJECTS_DIR } from '../fixtures/projects.mjs';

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

    /** App path of a sample map file (docs/sample/...). */
    mapPath: (file) => `${MAPS_DIR}/${file}`,

    /** Opens a fixture project (fixtures/projects.mjs) from the welcome screen. */
    async openProject(name) {
      await app.queuePaths(`${PROJECTS_DIR}/${name}.wptroj`);
      await page.getByRole('button', { name: 'プロジェクトを開く...' }).click();
      await page.getByRole('heading', { name: 'ようこそ' }).waitFor({ state: 'detached' });
      await app.idle();
    },

    /** Starts an empty project from the welcome screen. */
    async newProject() {
      await page.getByRole('button', { name: '新規プロジェクト' }).click();
      await page.getByRole('heading', { name: 'ようこそ' }).waitFor({ state: 'detached' });
      await app.idle();
    },

    /** Shows a panel by its rail tab (ウェイポイント, レイヤー, インスペクター, ...), unless it is shown. */
    async showPanel(name) {
      const tab = page.getByRole('tab', { name, exact: true });
      if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
      await app.idle();
    },

    /** Opens the settings at a tab (一般, 外観, ...). */
    async openSettings(tab) {
      await page.getByRole('button', { name: '設定とプラグイン' }).click();
      if (tab) await page.getByRole('button', { name: tab, exact: true }).click();
      await app.idle();
    },

    /** Turns bundled plugins on in the settings (they start off), by their names, and closes the settings. */
    async enablePlugins(...names) {
      await app.openSettings('プラグイン');
      for (const name of names) {
        const toggle = page.getByRole('switch', { name: `${name} を有効にする` });
        if ((await toggle.getAttribute('aria-checked')) !== 'true') await toggle.click();
      }
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      await app.idle();
    },

    /** Opens a title-bar menu (ファイル, 編集, 表示, ヘルプ). */
    async openMenu(name) {
      await page.getByRole('button', { name, exact: true }).first().click();
      await app.idle();
    },

    /**
     * The clickable row of a waypoint, annotation or layer tree item by its name. A group's item holds its
     * children's, so the innermost item with the name is the one (the last in document order).
     */
    treeItem: (name) =>
      page
        .locator('li[data-tree-item-id]')
        .filter({ hasText: name })
        .last()
        .locator(':scope > div')
        .first(),

    /** Opens a group or generator in a tree. */
    async expand(name) {
      await page.getByRole('button', { name: `${name} を展開` }).click();
      await app.idle();
    },

    /** Clicks a tree row (with modifiers: ['Shift'] / ['Control']). */
    async selectInTree(name, modifiers = []) {
      await app.treeItem(name).click({ modifiers });
      await app.idle();
    },

    /** Opens a tree row's context menu. */
    async treeContextMenu(name) {
      await app.treeItem(name).click({ button: 'right' });
      await app.idle();
    },

    /** Zooms the canvas in (`steps` > 0) or out around a screen point, one wheel notch per step. */
    async zoom(x, y, steps) {
      await page.mouse.move(x, y);
      for (let i = 0; i < Math.abs(steps); i++) {
        await page.mouse.wheel(0, steps > 0 ? -100 : 100);
        await page.waitForTimeout(50);
      }
      await app.idle();
    },

    /** Presses a key on the page (shortcuts). */
    async press(key) {
      await page.keyboard.press(key);
      await app.idle();
    },
  };
  return app;
}
