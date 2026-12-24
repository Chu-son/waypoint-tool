import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PluginsTab } from './PluginsTab';
import { BackendAPI, DialogAPI } from '../../../api';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makePlugin } from '../../../test/fixtures';
import type { PluginInstance, PluginSetting } from '../../../types/store';

const libPlugin = makePlugin('lib-plugin', { name: 'Shared Math Library', type: 'python_library', version: '1.0.0' });
const pipelinePlugin = makePlugin('pipe-plugin', {
  name: 'My Pipeline Plugin',
  type: 'pipeline',
  pipeline: { steps: [{ step_id: 's1', plugin_id: 'py-plugin' }] } as any,
});
const pythonPlugin = makePlugin('py-plugin', {
  name: 'Python Generator',
  plugin_dependencies: [{ id: 'lib-plugin', version: '>=1.0.0' }],
  python_dependencies: [{ name: 'numpy', version: '1.24.0' }],
});

const settingFor = (plugin: PluginInstance, order: number): PluginSetting =>
  ({ id: plugin.id, enabled: true, order, isBuiltin: false, path: plugin.folder_path }) as PluginSetting;

function renderTab(plugins: PluginInstance[] = [libPlugin, pipelinePlugin, pythonPlugin]) {
  return renderWithStore(<PluginsTab bundledSdkVersion="1.0.0" globalPythonPath="/usr/bin/python3" />, {
    plugins: Object.fromEntries(plugins.map((p) => [p.id, p])),
    pluginSettings: plugins.map(settingFor),
    lastDirectory: '/home/user',
  });
}

describe('PluginsTab', () => {
  beforeEach(() => {
    vi.spyOn(BackendAPI, 'checkPythonPackages').mockResolvedValue({ numpy: false });
  });

  it('labels shared libraries and pipelines distinctly', () => {
    renderTab();
    expect(screen.getByText('Shared Library')).toBeInTheDocument();
    expect(screen.getByText('Pipeline')).toBeInTheDocument();
  });

  it('shows the plugin list in Japanese when the interface language is Japanese', () => {
    renderWithStore(<PluginsTab bundledSdkVersion="1.0.0" globalPythonPath="/usr/bin/python3" />, {
      language: 'ja',
      plugins: { [libPlugin.id]: libPlugin },
      pluginSettings: [settingFor(libPlugin, 0)],
    });
    expect(screen.getByText('インストール済みのプラグイン')).toBeInTheDocument();
    expect(screen.getByText('共有ライブラリ')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('全体の設定: /usr/bin/python3')).toBeInTheDocument();
  });

  it('labels preinstalled plugins, and only those', () => {
    renderWithStore(<PluginsTab bundledSdkVersion="1.0.0" globalPythonPath="/usr/bin/python3" />, {
      plugins: { [pythonPlugin.id]: { ...pythonPlugin, is_builtin: true }, [libPlugin.id]: libPlugin },
      pluginSettings: [{ ...settingFor(pythonPlugin, 0), isBuiltin: true, enabled: false }, settingFor(libPlugin, 1)],
    });
    expect(screen.getAllByText('Preinstalled')).toHaveLength(1);
  });

  it('reports satisfied plugin dependencies', () => {
    renderTab();
    expect(screen.getAllByText('Dependencies OK').length).toBeGreaterThan(0);
  });

  it('explains missing plugin dependencies on demand', () => {
    const brokenPipeline = makePlugin('broken-pipe', {
      name: 'Broken Pipeline',
      type: 'pipeline',
      pipeline: { steps: [{ step_id: 's1', plugin_id: 'non-existent-plugin' }] } as any,
    });
    renderTab([libPlugin, pipelinePlugin, pythonPlugin, brokenPipeline]);

    fireEvent.click(screen.getByRole('button', { name: /Dependency Issues/i }));

    expect(screen.getByText(/Plugin "non-existent-plugin" is required/i)).toBeInTheDocument();
  });

  it('offers virtualenv setup when a required Python package is missing', async () => {
    renderTab();

    await waitFor(() => expect(BackendAPI.checkPythonPackages).toHaveBeenCalledWith('/usr/bin/python3', ['numpy']));

    fireEvent.click(await screen.findByRole('button', { name: /Setup venv/i }));

    expect(screen.getByText(/Virtual Environment Setup - Python Generator/i)).toBeInTheDocument();
  });

  it('stores a Python interpreter override for that plugin only', () => {
    renderTab();

    const overrideInputs = screen.getAllByPlaceholderText('Global: /usr/bin/python3');
    expect(overrideInputs).toHaveLength(2);
    fireEvent.change(overrideInputs[1], { target: { value: '/custom/venv/bin/python' } });

    const byId = Object.fromEntries(getAppState().pluginSettings.map((s) => [s.id, s]));
    expect(byId['py-plugin'].pythonOverridePath).toBe('/custom/venv/bin/python');
    expect(byId['lib-plugin'].pythonOverridePath).toBeUndefined();
  });

  it('checks the Python dependencies of shared libraries too', async () => {
    vi.spyOn(BackendAPI, 'checkPythonPackages').mockResolvedValue({ numpy: true, scipy: false });
    const libWithDeps = makePlugin('lib-plugin', {
      ...libPlugin.manifest,
      python_dependencies: [{ name: 'scipy', version: '1.10.0' }],
    });
    renderTab([libWithDeps, pipelinePlugin, pythonPlugin]);

    await waitFor(() => expect(BackendAPI.checkPythonPackages).toHaveBeenCalledWith('/usr/bin/python3', ['scipy']));
    expect(screen.getByText('scipy@1.10.0')).toBeInTheDocument();
  });

  describe('preinstalled and added plugins', () => {
    const bundledOn = { ...makePlugin('bundled-on', { name: 'Bundled On', default_enabled: true }), is_builtin: true };
    const bundledOff = { ...makePlugin('bundled-off', { name: 'Bundled Off' }), is_builtin: true };
    const userA = makePlugin('user-a', { name: 'User A' });
    const userB = makePlugin('user-b', { name: 'User B' });

    // Stored order interleaves the two kinds.
    function renderSections(enabled: Record<string, boolean> = {}) {
      const order = [bundledOn, userA, bundledOff, userB];
      return renderWithStore(<PluginsTab bundledSdkVersion="1.0.0" globalPythonPath="/usr/bin/python3" />, {
        plugins: Object.fromEntries(order.map((p) => [p.id, p])),
        pluginSettings: order.map((p, i) => ({
          ...settingFor(p, i),
          isBuiltin: p.is_builtin,
          enabled: enabled[p.id] ?? true,
        })),
      });
    }
    const section = (name: string) => screen.getByRole('region', { name });
    const cardNames = (name: string) =>
      within(section(name))
        .getAllByRole('switch')
        .map((s) => s.getAttribute('aria-label'));
    const enabledOf = (id: string) => getAppState().pluginSettings.find((s) => s.id === id)?.enabled;

    beforeEach(() => {
      vi.spyOn(BackendAPI, 'checkPythonPackages').mockResolvedValue({});
    });

    it('lists added plugins and preinstalled plugins in separate sections', () => {
      renderSections({ 'bundled-off': false });

      expect(cardNames('Added Plugins')).toEqual(['Enable User A', 'Enable User B']);
      expect(cardNames('Preinstalled Plugins')).toEqual(['Enable Bundled On', 'Enable Bundled Off']);
      expect(within(section('Preinstalled Plugins')).getByText('1 of 2 enabled')).toBeInTheDocument();
    });

    it('disables and enables every plugin of one section at once', async () => {
      const { user } = renderSections();

      await user.click(within(section('Preinstalled Plugins')).getByRole('button', { name: 'Disable All' }));

      expect([enabledOf('bundled-on'), enabledOf('bundled-off')]).toEqual([false, false]);
      expect([enabledOf('user-a'), enabledOf('user-b')]).toEqual([true, true]);
      expect(within(section('Preinstalled Plugins')).getByRole('button', { name: 'Disable All' })).toBeDisabled();

      await user.click(within(section('Preinstalled Plugins')).getByRole('button', { name: 'Enable All' }));

      expect([enabledOf('bundled-on'), enabledOf('bundled-off')]).toEqual([true, true]);
    });

    it("resets preinstalled plugins to their manifest's default after confirmation", async () => {
      const ask = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);
      const { user } = renderSections({ 'bundled-on': false, 'bundled-off': true, 'user-a': false });

      await user.click(screen.getByRole('button', { name: /Reset to Defaults/ }));

      await waitFor(() => expect(enabledOf('bundled-on')).toBe(true));
      expect(ask).toHaveBeenCalled();
      expect(enabledOf('bundled-off')).toBe(false);
      expect(enabledOf('user-a')).toBe(false);
      expect(screen.getByRole('button', { name: /Reset to Defaults/ })).toBeDisabled();
    });

    it('keeps the choices when the reset is not confirmed', async () => {
      vi.spyOn(DialogAPI, 'ask').mockResolvedValue(false);
      const { user } = renderSections({ 'bundled-on': false });

      await user.click(screen.getByRole('button', { name: /Reset to Defaults/ }));

      await waitFor(() => expect(DialogAPI.ask).toHaveBeenCalled());
      expect(enabledOf('bundled-on')).toBe(false);
    });

    it('moves a plugin only among plugins of its own section', async () => {
      const { user } = renderSections();
      const added = within(section('Added Plugins'));

      expect(added.getAllByRole('button', { name: 'Move up' })[0]).toBeDisabled();
      expect(added.getAllByRole('button', { name: 'Move down' })[1]).toBeDisabled();

      await user.click(added.getAllByRole('button', { name: 'Move down' })[0]);

      expect(cardNames('Added Plugins')).toEqual(['Enable User B', 'Enable User A']);
      expect(cardNames('Preinstalled Plugins')).toEqual(['Enable Bundled On', 'Enable Bundled Off']);
    });
  });

  describe('Add Folder', () => {
    const scanned = (id: string, name: string, folder: string): PluginInstance => ({
      ...makePlugin(id, { name }),
      folder_path: folder,
    });

    beforeEach(() => {
      vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);
    });

    it('imports a single plugin folder', async () => {
      const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
      const open = vi.spyOn(DialogAPI, 'open').mockResolvedValue('/path/to/new_plugin');
      const newPlugin = scanned('new_plugin', 'New Custom Plugin', '/path/to/new_plugin');
      vi.spyOn(BackendAPI, 'scanCustomPlugins').mockResolvedValue([newPlugin]);
      renderTab();

      fireEvent.click(screen.getByRole('button', { name: /Add Folder/i }));

      await waitFor(() => expect(getAppState().plugins.new_plugin).toEqual(newPlugin));
      expect(open).toHaveBeenCalledWith({ multiple: true, directory: true, defaultPath: '/home/user' });
      expect(getAppState().pluginSettings).toContainEqual(
        expect.objectContaining({ id: 'new_plugin', path: '/path/to/new_plugin' }),
      );
      expect(alert).toHaveBeenCalledWith('Imported plugin "New Custom Plugin".');
    });

    it('imports every plugin found under a parent directory', async () => {
      const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
      vi.spyOn(DialogAPI, 'open').mockResolvedValue('/path/to/plugins_parent');
      const pluginA = scanned('plugin_a', 'Plugin A', '/path/to/plugins_parent/plugin_a');
      const pluginB = scanned('plugin_b', 'Plugin B', '/path/to/plugins_parent/plugin_b');
      vi.spyOn(BackendAPI, 'scanCustomPlugins').mockResolvedValue([pluginA, pluginB]);
      renderTab();

      fireEvent.click(screen.getByRole('button', { name: /Add Folder/i }));

      await waitFor(() => expect(getAppState().plugins.plugin_b).toEqual(pluginB));
      expect(getAppState().plugins.plugin_a).toEqual(pluginA);
      expect(getAppState().pluginSettings.map((s) => s.id)).toEqual(expect.arrayContaining(['plugin_a', 'plugin_b']));
      expect(alert).toHaveBeenCalledWith(expect.stringContaining('Imported 2 plugins'));
    });

    it('tells the user when the folder contains no plugins', async () => {
      const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
      vi.spyOn(DialogAPI, 'open').mockResolvedValue('/path/to/empty_dir');
      vi.spyOn(BackendAPI, 'scanCustomPlugins').mockResolvedValue([]);
      renderTab();

      fireEvent.click(screen.getByRole('button', { name: /Add Folder/i }));

      await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('No valid plugin (manifest.json) was found in the selected folder.'),
      );
      expect(Object.keys(getAppState().plugins)).toHaveLength(3);
    });
  });
});
