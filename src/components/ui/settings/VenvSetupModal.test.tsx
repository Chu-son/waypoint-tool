import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VenvSetupModal } from './VenvSetupModal';
import { BackendAPI } from '../../../api';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makePlugin } from '../../../test/fixtures';
import type { PluginSetting } from '../../../types/store';

const VENV_DIR = '/home/user/.local/share/app/venvs/geo-plugin';
const VENV_PYTHON = `${VENV_DIR}/bin/python`;

const plugin = {
  ...makePlugin('geo-plugin', {
    name: 'Geo Analyzer',
    python_dependencies: [
      { name: 'numpy', version: '>=1.20', description: 'Matrix operations' },
      { name: 'shapely', version: '2.0.0', optional: true },
    ],
  }),
  folder_path: '/home/user/plugins/geo-plugin',
};

const renderModal = (props: { globalPythonPath?: string; onComplete?: (path: string) => void } = {}) =>
  renderWithStore(
    <VenvSetupModal
      isOpen={true}
      onClose={vi.fn()}
      plugin={plugin}
      globalPythonPath={props.globalPythonPath ?? '/usr/bin/python3'}
      onComplete={props.onComplete}
    />,
    {
      plugins: { [plugin.id]: plugin },
      pluginSettings: [
        { id: plugin.id, enabled: true, order: 0, isBuiltin: false, path: plugin.folder_path } as PluginSetting,
      ],
    },
  );

const overrideFor = (id: string) => getAppState().pluginSettings.find((s) => s.id === id)?.pythonOverridePath;

describe('VenvSetupModal', () => {
  beforeEach(() => {
    vi.spyOn(BackendAPI, 'defaultVenvDir').mockResolvedValue(VENV_DIR);
    vi.spyOn(BackendAPI, 'getPythonEnvironments').mockResolvedValue(['/usr/bin/python3', '/opt/conda/bin/python']);
    vi.spyOn(BackendAPI, 'createVirtualenv').mockResolvedValue(VENV_PYTHON);
    vi.spyOn(BackendAPI, 'installPipPackages').mockResolvedValue('Successfully installed numpy-1.24.0 shapely-2.0.0');
  });

  it('shows the base interpreter, target directory and packages to install', async () => {
    renderModal({ globalPythonPath: '/usr/local/bin/python3' });

    expect(screen.getByText(/Virtual Environment Setup - Geo Analyzer/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('/usr/local/bin/python3')).toBeInTheDocument();
    expect(await screen.findByDisplayValue(VENV_DIR)).toBeInTheDocument();
    expect(screen.getByText('numpy>=1.20')).toBeInTheDocument();
    expect(screen.getByText('- Matrix operations')).toBeInTheDocument();
    expect(screen.getByText('shapely==2.0.0')).toBeInTheDocument();
    expect(screen.getByText('optional')).toBeInTheDocument();
    await waitFor(() => expect(BackendAPI.getPythonEnvironments).toHaveBeenCalled());
  });

  it('creates the venv, installs the packages and points the plugin at the new interpreter', async () => {
    const onComplete = vi.fn();
    renderModal({ onComplete });
    await screen.findByDisplayValue(VENV_DIR);

    fireEvent.click(screen.getByRole('button', { name: /Create & Install/i }));

    expect(await screen.findByText('Setup Completed')).toBeInTheDocument();
    expect(BackendAPI.createVirtualenv).toHaveBeenCalledWith(VENV_DIR, '/usr/bin/python3');
    expect(BackendAPI.installPipPackages).toHaveBeenCalledWith(
      VENV_PYTHON,
      ['numpy>=1.20', 'shapely==2.0.0'],
      undefined,
    );
    expect(overrideFor('geo-plugin')).toBe(VENV_PYTHON);
    expect(onComplete).toHaveBeenCalledWith(VENV_PYTHON);
  });

  it('reports a failure and leaves the plugin interpreter unchanged', async () => {
    vi.spyOn(BackendAPI, 'createVirtualenv').mockRejectedValueOnce(new Error('Failed to execute python -m venv'));
    renderModal();
    await screen.findByDisplayValue(VENV_DIR);

    fireEvent.click(screen.getByRole('button', { name: /Create & Install/i }));

    expect(await screen.findByText('Setup Failed')).toBeInTheDocument();
    expect(screen.getByText('Failed to execute python -m venv')).toBeInTheDocument();
    expect(overrideFor('geo-plugin')).toBeUndefined();
  });

  it('installs only from the wheel folder when one is given (offline)', async () => {
    renderModal();
    await screen.findByDisplayValue(VENV_DIR);

    fireEvent.change(screen.getByRole('textbox', { name: 'Wheel folder (offline)' }), {
      target: { value: '/media/usb/wheels' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create & Install/i }));

    expect(await screen.findByText('Setup Completed')).toBeInTheDocument();
    expect(BackendAPI.installPipPackages).toHaveBeenCalledWith(
      VENV_PYTHON,
      ['numpy>=1.20', 'shapely==2.0.0'],
      '/media/usb/wheels',
    );
  });

  it('starts from the automatic interpreter when no global interpreter is set', async () => {
    renderModal({ globalPythonPath: '' });
    await screen.findByDisplayValue(VENV_DIR);

    // The first detected interpreter is offered, and can be cleared to use the automatic one.
    expect(await screen.findByDisplayValue('/usr/bin/python3')).toBeInTheDocument();
  });

  it('warns when the base interpreter is a Microsoft Store alias', async () => {
    renderModal({ globalPythonPath: 'C:\\Users\\me\\AppData\\Local\\Microsoft\\WindowsApps\\python3.exe' });

    expect(await screen.findByText('Microsoft Store alias')).toBeInTheDocument();
  });
});
