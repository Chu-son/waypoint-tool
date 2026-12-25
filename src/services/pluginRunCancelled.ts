import { PLUGIN_RUN_CANCELLED } from '../api/types';

/**
 * Whether a plugin run failed because the user cancelled it (the loading overlay's Cancel). Such a failure
 * is not an error to show: callers say that the run was cancelled instead (`pluginRun.cancelled`).
 * The backend rejects with a string; pipelines wrap it in an `Error`.
 */
export function isPluginRunCancelled(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return text.includes(PLUGIN_RUN_CANCELLED);
}
