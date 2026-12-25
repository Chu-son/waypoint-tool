import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { LoadingOverlay } from './LoadingOverlay';
import { BackendAPI } from '../../../api';
import { PLUGIN_RUN_CANCELLED } from '../../../api/types';
import { renderWithStore } from '../../../test/render';
import { getAppState, PAST_WELCOME } from '../../../test/store';
import { makePlugin } from '../../../test/fixtures';
import { isPluginRunCancelled } from '../../../services/pluginRunCancelled';

describe('LoadingOverlay: cancelling a plugin run', () => {
  it('stops the running generator, which then fails as cancelled', async () => {
    const plugin = makePlugin('slow');
    let reject: (reason: unknown) => void = () => {};
    const runPlugin = vi.spyOn(BackendAPI, 'runPlugin').mockImplementation(
      () =>
        new Promise((_, rej) => {
          reject = rej;
        }),
    );
    const cancel = vi.spyOn(BackendAPI, 'cancelPluginRun').mockImplementation(async () => {
      reject(PLUGIN_RUN_CANCELLED);
    });
    renderWithStore(<LoadingOverlay />, { ...PAST_WELCOME, plugins: { slow: plugin } });

    let run!: ReturnType<ReturnType<typeof getAppState>['executeGeneratorPlugin']>;
    await act(async () => {
      run = getAppState().runWithLoading({ message: 'Running generator...' }, () =>
        getAppState().executeGeneratorPlugin({ plugin, properties: {}, interactionData: {} }),
      );
      await vi.waitFor(() => expect(runPlugin).toHaveBeenCalled());
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel run' }));
    const runId = runPlugin.mock.calls[0][4];
    expect(runId).toEqual(expect.any(String));
    expect(cancel).toHaveBeenCalledWith(runId);

    let outcome: unknown;
    await act(async () => {
      outcome = await run.catch((err) => err);
    });
    expect(isPluginRunCancelled(outcome)).toBe(true);
    expect(getAppState().runningPluginRunIds).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Cancel run' })).not.toBeInTheDocument();
  });

  it('offers no cancel button while no plugin is running', () => {
    renderWithStore(<LoadingOverlay />, {
      ...PAST_WELCOME,
      activeLoadingTasks: { t: { id: 't', message: 'Loading map...', blocking: true, createdAt: Date.now() } },
    });

    expect(screen.getByText('Loading map...')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel run' })).not.toBeInTheDocument();
  });
});
