import { DialogAPI } from '../api';
import { ScriptedDialogAPI } from '../api/docs';
import { useAppStore } from '../stores/appStore';

/**
 * What the manual's capture script (scripts/docs/) reaches in the page, as `window.__wptDocs`. Only in
 * screenshot mode (`vite --mode docs`); the script otherwise works the app like a user, through its UI.
 */
export type DocsBridge = {
  /** Queue answers for the dialogs the next steps open. */
  dialog: ScriptedDialogAPI;
  /** Resolves once nothing is loading and the screen has been painted, so a screenshot shows the result. */
  idle: (timeoutMs?: number) => Promise<void>;
};

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

async function idle(timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const busy = Object.keys(useAppStore.getState().activeLoadingTasks).length > 0;
    if (!busy) break;
    if (Date.now() > deadline) throw new Error('Timed out waiting for loading to finish');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await document.fonts.ready;
  // React commits, PixiJS renders on its ticker: a few frames see both through.
  for (let i = 0; i < 3; i++) await nextFrame();
}

export function installDocsBridge(): void {
  if (!(DialogAPI instanceof ScriptedDialogAPI)) throw new Error('Screenshot mode needs the scripted dialogs');
  const bridge: DocsBridge = { dialog: DialogAPI, idle };
  (window as unknown as { __wptDocs: DocsBridge }).__wptDocs = bridge;
}
