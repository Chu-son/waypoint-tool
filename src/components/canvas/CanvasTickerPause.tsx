import { useEffect, useSyncExternalStore } from 'react';
import { useApplication } from '@pixi/react';
import { modalStack } from '../ui/common/modalStack';

/**
 * Stops the canvas from drawing frames while a modal dialog covers it, and starts it again when the last
 * one closes, which draws the scene as it is by then. A canvas that keeps drawing under a dialog makes the
 * WebView composite the dialog again for each frame, which slows the dialog down.
 *
 * Captures for exports still work while stopped: `canvasCapture` renders the scene itself before reading it.
 * Must be rendered inside `<Application>`.
 */
export function CanvasTickerPause() {
  const { app } = useApplication();
  const covered = useSyncExternalStore(modalStack.subscribe, modalStack.isAnyOpen);

  useEffect(() => {
    // `app.ticker` is absent until the application has finished initializing.
    const ticker = app?.ticker;
    if (!ticker) return;
    if (covered) {
      ticker.stop();
      return () => {
        // A ticker the application has destroyed (unmounted canvas) throws when started.
        if (app.ticker === ticker) ticker.start();
      };
    }
  }, [app, covered]);

  return null;
}
