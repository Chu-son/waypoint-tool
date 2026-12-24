/** @type {import('./index.mjs').Shot[]} */
export default [
  {
    id: '10-measure/measure',
    steps: async (app) => {
      await app.openProject('basic');
      await app.press('m');
      await app.page.mouse.click(598, 655);
      await app.page.mouse.click(761, 560);
      await app.page.mouse.move(1000, 890);
      await app.idle();
    },
  },
];
