import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ExportModal } from './ExportModal';
import { LoadingOverlay } from '../common/LoadingOverlay';
import { BackendAPI, DialogAPI } from '../../../api';
import { resetAppStore } from '../../../test/store';
import { useAppStore } from '../../../stores/appStore';
import { layerStackState, makeMap } from '../../../test/fixtures';
import { registerCanvasCapture } from '../../canvas/canvasCapture';
import { buildProjectData } from '../../../stores/serialization/projectSerializer';
import type { ExportMapList, LayerVisibilitySet } from '../../../types/store';

describe('ExportModal UI', () => {
  beforeEach(() => {
    vi.spyOn(BackendAPI, 'checkExportConflicts').mockResolvedValue([]);
    vi.spyOn(BackendAPI, 'executeExportPackage').mockResolvedValue({
      exported_files_count: 2,
      backed_up_files: [],
    } as any);
    vi.spyOn(DialogAPI, 'message').mockResolvedValue();
    resetAppStore({
      nodes: {
        wp1: { id: 'wp1', type: 'manual', transform: { x: 1, y: 2, qx: 0, qy: 0, qz: 0, qw: 1 } },
      },
      rootNodeIds: ['wp1'],
      selectedNodeIds: [],
      exportRegions: [{ id: 'reg1', name: 'area_1', rect: { x: 0, y: 0, width: 10, height: 10 }, visible: true }],
      exportTemplates: [],
      defaultExportFormats: [
        { id: '__default_yaml__', name: 'YAML Document', extension: 'yaml', suffix: '_yaml', enabled: true },
      ],
      exportProfiles: [
        {
          id: 'test_prof',
          name: '標準エクスポート',
          conflictResolution: 'backup_file',
          outputRootDir: '/mock/export/dir',
          items: [
            {
              id: 'item1',
              type: 'waypoint_default',
              sourceId: '__default_yaml__',
              relativePathPattern: 'waypoints/{{yyyymmdd}}_waypoints.yaml',
              enabled: true,
            },
            {
              id: 'item2',
              type: 'map_all_regions',
              sourceId: 'all',
              relativePathPattern: 'Map/{{name}}.pgm',
              mapFormat: 'ros_standard',
              enabled: true,
            },
          ],
        },
      ],
      activeExportProfileId: 'test_prof',
    });
  });

  it('sets aside an output folder saved on another OS and writes next to the project instead', async () => {
    // The tests run as Linux (jsdom's user agent); the profile's folder is a Windows one.
    useAppStore.setState({
      currentProjectPath: '/home/me/work/site.wptroj',
      exportProfiles: useAppStore.getState().exportProfiles.map((p) => ({ ...p, outputRootDir: 'C:\\Users\\me\\out' })),
    });
    const onClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={onClose} />);

    expect(screen.getByText('The output folder was set on another OS')).toBeInTheDocument();
    expect(screen.getByDisplayValue('/home/me/work')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const request = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
    expect(request.waypoint_items.every((i) => i.path.startsWith('/home/me/work/'))).toBe(true);
  });

  it('renders integrated export modal with profile name, virtual directory tree, and variable chips', () => {
    render(<ExportModal isOpen={true} onClose={vi.fn()} />);

    // Header title
    expect(screen.getByText('Integrated Export')).toBeInTheDocument();

    // Profile selector and name input
    expect(screen.getAllByDisplayValue('標準エクスポート').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByPlaceholderText('Profile name')).toHaveValue('標準エクスポート');

    // Tree view title
    expect(screen.getByText('Output Tree Preview')).toBeInTheDocument();

    // Virtual directory folders
    expect(screen.getByText('waypoints/')).toBeInTheDocument();
    expect(screen.getByText('Map/')).toBeInTheDocument();

    // Variable chips in the inspector
    expect(screen.getByText('{{YYYYMMDD}}')).toBeInTheDocument();
    expect(screen.getByText('{{MM}}')).toBeInTheDocument();
    expect(screen.getByText('{{mm}}')).toBeInTheDocument();
    expect(screen.getByText('{{HH}}')).toBeInTheDocument();
    expect(screen.getByText('{{project_name}}')).toBeInTheDocument();
    expect(screen.getByText('{{name}}')).toBeInTheDocument();

    // Conflict resolution options
    expect(screen.getByText('Rename to backup (.bak)')).toBeInTheDocument();
    expect(screen.getByText('Overwrite')).toBeInTheDocument();
  });

  it('shows the dialog in Japanese when the language is Japanese', () => {
    useAppStore.setState({ language: 'ja' });
    render(<ExportModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('統合エクスポート')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /保存してエクスポート \(2 件\)/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'ファイル名' })).toBeInTheDocument();
    expect(screen.getByText('ウェイポイント出力の設定')).toBeInTheDocument();
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(<ExportModal isOpen={false} onClose={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('shows a progress overlay over the modal while the export runs, then clears it', async () => {
    let finishExport: (value: any) => void = () => {};
    vi.spyOn(BackendAPI, 'executeExportPackage').mockReturnValue(
      new Promise((resolve) => {
        finishExport = resolve;
      }),
    );
    const mockOnClose = vi.fn();
    render(
      <>
        <ExportModal isOpen={true} onClose={mockOnClose} />
        <LoadingOverlay />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

    const overlay = await screen.findByRole('status', { name: 'Exporting...' });
    await waitFor(() => expect(overlay).toHaveTextContent('Writing files...'));
    expect(mockOnClose).not.toHaveBeenCalled();

    finishExport({ exported_files_count: 1, backed_up_files: [] });

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('triggers executeExportPackage when clicking the export button', async () => {
    const mockOnClose = vi.fn();

    render(<ExportModal isOpen={true} onClose={mockOnClose} />);

    const exportBtn = screen.getByRole('button', { name: /Save and Export/ });
    expect(exportBtn).not.toBeDisabled();

    fireEvent.click(exportBtn);

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(BackendAPI.executeExportPackage).toHaveBeenCalledWith({
      root_dir: '/mock/export/dir',
      conflict_resolution: 'backup_file',
      session_timestamp: expect.stringMatching(/^\d{8}_\d{6}$/),
      globals: {},
      geo: expect.objectContaining({ lat: expect.any(Number), lon: expect.any(Number) }),
      float_numbers: true,
      integer_keys: [],
      waypoints: [expect.objectContaining({ id: 'wp1', x: 1, y: 2 })],
      waypoint_variants: [],
      map_image_b64: undefined,
      layers: [],
      waypoint_items: [
        expect.objectContaining({
          path: expect.stringMatching(/^\/mock\/export\/dir\/waypoints\/\d{8}_waypoints\.yaml$/),
          include_map_image: false,
        }),
      ],
      map_items: [
        expect.objectContaining({
          save_path: '/mock/export/dir/Map/area_1',
          region: expect.objectContaining({ name: 'area_1' }),
        }),
      ],
      map_lists: [],
    });
    expect(DialogAPI.message).toHaveBeenCalledWith(expect.stringContaining('Files written: 2'), undefined);
  });

  it('attaches the map canvas to a waypoint item that asks for the map image', async () => {
    const [profile] = useAppStore.getState().exportProfiles;
    useAppStore.setState({
      exportProfiles: [{ ...profile, items: [{ ...profile.items[0], includeMapImage: true }] }],
    });
    const unregister = registerCanvasCapture(() => 'data:image/png;base64,Q0FOVkFT');
    try {
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 3000 });
      expect(BackendAPI.executeExportPackage).toHaveBeenCalledWith(
        expect.objectContaining({
          map_image_b64: 'Q0FOVkFT',
          waypoint_items: [expect.objectContaining({ include_map_image: true })],
        }),
      );
    } finally {
      unregister();
    }
  });

  it('passes the aligned map origin to templates as geo, even when the background map is hidden', async () => {
    useAppStore.setState({
      geoMap: {
        ...useAppStore.getState().geoMap,
        enabled: false,
        origin: { kind: 'utm', zone: 54, hemisphere: 'N', easting: 500000, northing: 3950000 },
        alignment: { dx: 0, dy: 0, yawDeg: 90 },
      },
    });
    const mockOnClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={mockOnClose} />);
    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());

    expect(BackendAPI.executeExportPackage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        geo: expect.objectContaining({
          utm: { zone: 54, hemisphere: 'N', easting: 500000, northing: 3950000 },
          heading_deg: -90,
        }),
      }),
    );
  });

  it('asks the backend to write integers as floats unless the setting is turned off', async () => {
    const mockOnClose = vi.fn();
    const { unmount } = render(<ExportModal isOpen={true} onClose={mockOnClose} />);
    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(BackendAPI.executeExportPackage).toHaveBeenLastCalledWith(expect.objectContaining({ float_numbers: true }));
    unmount();

    useAppStore.setState({ exportIntegersAsFloat: false });
    const secondClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={secondClose} />);
    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
    await waitFor(() => expect(secondClose).toHaveBeenCalled());
    expect(BackendAPI.executeExportPackage).toHaveBeenLastCalledWith(expect.objectContaining({ float_numbers: false }));
  });

  it('tells the backend which schema options are integers so they stay integers', async () => {
    useAppStore.setState({
      optionsSchema: {
        options: [
          { name: 'countdown_ms', label: 'Countdown', type: 'integer' },
          { name: 'speed', label: 'Speed', type: 'float' },
        ],
        globals: [],
      },
    });
    const mockOnClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={mockOnClose} />);

    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(BackendAPI.executeExportPackage).toHaveBeenCalledWith(
      expect.objectContaining({ integer_keys: ['countdown_ms'] }),
    );
  });

  it('hands the project global fields to the backend so templates can use them', async () => {
    useAppStore.setState({
      optionsSchema: {
        options: [],
        globals: [
          { name: 'default_speed', label: 'Default Speed', type: 'float', value: 0.5 },
          { name: 'unset', label: 'Unset', type: 'string' },
        ],
      },
    });
    const mockOnClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={mockOnClose} />);

    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(BackendAPI.executeExportPackage).toHaveBeenCalledWith(
      expect.objectContaining({ globals: { default_speed: 0.5 } }),
    );
  });

  it('asks for confirmation before exporting when a required option is missing, and exports on confirm', async () => {
    useAppStore.setState({
      optionsSchema: { options: [{ name: 'service', label: 'Service', type: 'string', required: true }], globals: [] },
    });
    const ask = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);
    const mockOnClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={mockOnClose} />);

    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

    await waitFor(() =>
      expect(ask).toHaveBeenCalledWith(expect.stringContaining('schema type: 1.'), expect.anything()),
    );
    await waitFor(() => expect(BackendAPI.executeExportPackage).toHaveBeenCalled());
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('cancels the export when the user declines the missing-required-option confirmation', async () => {
    useAppStore.setState({
      optionsSchema: { options: [{ name: 'service', label: 'Service', type: 'string', required: true }], globals: [] },
    });
    vi.spyOn(DialogAPI, 'ask').mockResolvedValue(false);
    const mockOnClose = vi.fn();
    render(<ExportModal isOpen={true} onClose={mockOnClose} />);

    fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

    await waitFor(() => expect(DialogAPI.ask).toHaveBeenCalled());
    expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  describe('layer visibility sets', () => {
    const mapItem = (id: string, visibilitySetId: string | undefined, pattern = 'Map/{{name}}_{{set}}.pgm') => ({
      id,
      type: 'map_region' as const,
      sourceId: 'reg1',
      relativePathPattern: pattern,
      mapFormat: 'ros_standard' as const,
      ...(visibilitySetId ? { visibilitySetId } : {}),
      enabled: true,
    });
    const setUp = (items: ReturnType<typeof mapItem>[], sets: LayerVisibilitySet[] = [localization, navigation]) =>
      useAppStore.setState({
        ...layerStackState(makeMap('base'), makeMap('obstacles')),
        layerVisibilitySets: sets,
        exportProfiles: [
          {
            id: 'test_prof',
            name: '標準エクスポート',
            conflictResolution: 'backup_file',
            outputRootDir: '/mock/export/dir',
            items,
          },
        ],
      });
    const localization = { id: 'loc', name: 'Localization', visibility: { base: true, obstacles: false } };
    const navigation = { id: 'nav', name: 'Navigation', visibility: { base: true, obstacles: true } };
    const exportNow = async () => {
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);
      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
      return onClose;
    };

    it('exports one region under two sets to separate files, each with its own layers', async () => {
      setUp([mapItem('m1', 'loc'), mapItem('m2', 'nav')]);

      const onClose = await exportNow();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const { map_items, layers } = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
      expect(map_items.map((m) => [m.save_path, m.region.layerVisibility])).toEqual([
        ['/mock/export/dir/Map/area_1_Localization', { base: true, obstacles: false }],
        ['/mock/export/dir/Map/area_1_Navigation', { base: true, obstacles: true }],
      ]);
      // Layers hidden on the canvas are still handed over for the items whose set shows them.
      expect(layers.map((l) => l.id).sort()).toEqual(['base', 'obstacles']);
    });

    it('draws the layers shown on the canvas for an item that names no set', async () => {
      setUp([mapItem('m1', undefined)]);
      useAppStore.getState().updateMapLayer('obstacles', { visible: false });

      const onClose = await exportNow();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const { map_items } = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
      expect(map_items[0].save_path).toBe('/mock/export/dir/Map/area_1_current');
      expect(map_items[0].region.layerVisibility).toEqual({ base: true, obstacles: false });
    });

    it('refuses to export when two maps would be written to the same file', async () => {
      setUp([mapItem('m1', 'loc', 'Map/{{name}}.pgm'), mapItem('m2', 'nav', 'Map/{{name}}.pgm')]);

      await exportNow();

      await waitFor(() =>
        expect(DialogAPI.message).toHaveBeenCalledWith(
          expect.stringContaining('/mock/export/dir/Map/area_1.pgm'),
          undefined,
        ),
      );
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('refuses to export when the set an item uses has been deleted', async () => {
      setUp([mapItem('m1', 'gone')]);

      await exportNow();

      await waitFor(() =>
        expect(DialogAPI.message).toHaveBeenCalledWith(
          expect.stringContaining('visibility set used by a map output was deleted'),
          undefined,
        ),
      );
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('asks before exporting a set that does not cover a layer added later, and exports on confirm', async () => {
      setUp([mapItem('m1', 'loc')], [{ ...localization, visibility: { base: true } }]);
      const ask = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);

      const onClose = await exportNow();

      await waitFor(() => expect(ask).toHaveBeenCalledWith(expect.stringContaining('Localization'), expect.anything()));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(BackendAPI.executeExportPackage).toHaveBeenCalled();
    });

    it('does not export when that confirmation is declined', async () => {
      setUp([mapItem('m1', 'loc')], [{ ...localization, visibility: { base: true } }]);
      vi.spyOn(DialogAPI, 'ask').mockResolvedValue(false);

      await exportNow();

      await waitFor(() => expect(DialogAPI.ask).toHaveBeenCalled());
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('lets a map item be assigned to a set, and keeps it once saved', () => {
      setUp([mapItem('m1', undefined)]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.change(screen.getByRole('combobox', { name: 'Layer Visibility Set' }), { target: { value: 'nav' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Only' }));

      expect(useAppStore.getState().exportProfiles[0].items[0].visibilitySetId).toBe('nav');
    });

    it('does not offer a set for a waypoint item', () => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      expect(screen.queryByRole('combobox', { name: 'Layer Visibility Set' })).not.toBeInTheDocument();
    });
  });

  describe('waypoint suppression sets', () => {
    const waypointItem = (id: string, suppressionSetId: string | undefined, pattern = 'wp/{{set}}.yaml') => ({
      id,
      type: 'waypoint_default' as const,
      sourceId: '__default_yaml__',
      relativePathPattern: pattern,
      ...(suppressionSetId ? { suppressionSetId } : {}),
      enabled: true,
    });
    const pose = { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
    const setUp = (items: ReturnType<typeof waypointItem>[]) =>
      useAppStore.setState({
        nodes: {
          a: { id: 'a', type: 'manual', transform: pose },
          detour: { id: 'detour', type: 'manual', transform: pose },
          b: { id: 'b', type: 'manual', transform: pose },
        },
        rootNodeIds: ['a', 'detour', 'b'],
        waypointSuppressionSets: [
          { id: 'direct', name: 'Direct', suppressed: { a: false, detour: true, b: false } },
          { id: 'full', name: 'Full', suppressed: { a: false, detour: false, b: false } },
        ],
        exportProfiles: [
          { id: 'test_prof', name: 'P', conflictResolution: 'backup_file', outputRootDir: '/out', items },
        ],
      });
    const exportNow = async () => {
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);
      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
      return onClose;
    };

    it('writes the same profile under two sets to separate files, each without the waypoints its set suppresses', async () => {
      setUp([waypointItem('w1', 'direct'), waypointItem('w2', 'full'), waypointItem('w3', undefined)]);
      useAppStore.getState().setNodesSuppressed(['b'], true);

      const onClose = await exportNow();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const request = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
      const idsOf = (list: Record<string, any>[]) => list.map((w) => [w.id, w.index]);
      expect(request.waypoint_items.map((i) => [i.path, i.waypoint_variant])).toEqual([
        ['/out/wp/Direct.yaml', 0],
        ['/out/wp/Full.yaml', 1],
        ['/out/wp/current.yaml', undefined],
      ]);
      // Numbers are compacted over each variant's own route.
      expect(idsOf(request.waypoint_variants![0])).toEqual([
        ['a', 0],
        ['b', 1],
      ]);
      expect(idsOf(request.waypoint_variants![1])).toEqual([
        ['a', 0],
        ['detour', 1],
        ['b', 2],
      ]);
      expect(idsOf(request.waypoints)).toEqual([
        ['a', 0],
        ['detour', 1],
      ]);
      // Exporting does not change the tree.
      expect(useAppStore.getState().nodes['b'].suppressed).toBe(true);
      expect(useAppStore.getState().nodes['detour'].suppressed).toBeUndefined();
    });

    it('refuses to export when the suppression set an item uses has been deleted', async () => {
      setUp([waypointItem('w1', 'gone')]);

      await exportNow();

      await waitFor(() =>
        expect(DialogAPI.message).toHaveBeenCalledWith(
          expect.stringContaining('suppression set used by a waypoint output was deleted'),
          undefined,
        ),
      );
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('refuses to export when two waypoint files would be written to the same path', async () => {
      setUp([waypointItem('w1', 'direct', 'wp/route.yaml'), waypointItem('w2', 'full', 'wp/route.yaml')]);

      await exportNow();

      await waitFor(() =>
        expect(DialogAPI.message).toHaveBeenCalledWith(expect.stringContaining('/out/wp/route.yaml'), undefined),
      );
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('lets a waypoint item be assigned to a suppression set, and keeps it once saved', () => {
      setUp([waypointItem('w1', undefined)]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.change(screen.getByRole('combobox', { name: 'Suppression Set' }), { target: { value: 'direct' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Only' }));

      expect(useAppStore.getState().exportProfiles[0].items[0].suppressionSetId).toBe('direct');
    });
  });

  describe('map list file', () => {
    const mapItem = (id: string, pattern: string, mapList?: ExportMapList) => ({
      id,
      type: 'map_region' as const,
      sourceId: 'reg1',
      relativePathPattern: pattern,
      mapFormat: 'ros_standard' as const,
      ...(mapList ? { mapList } : {}),
      enabled: true,
    });
    const setUp = (items: ReturnType<typeof mapItem>[]) =>
      useAppStore.setState({
        exportProfiles: [
          {
            id: 'test_prof',
            name: '標準エクスポート',
            conflictResolution: 'backup_file',
            outputRootDir: '/mock/export/dir',
            items,
          },
        ],
      });
    const exportNow = () => {
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);
      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
      return onClose;
    };
    const list = (existing: 'append' | 'conflict_setting' = 'append'): ExportMapList => ({
      fileName: 'map_list.txt',
      existing,
    });

    it('hands the backend one list holding the maps of every item that shares a folder', async () => {
      setUp([mapItem('m1', 'Map/a_{{name}}.pgm', list()), mapItem('m2', 'Map/b_{{name}}.pgm', list())]);

      const onClose = exportNow();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0].map_lists).toEqual([
        { path: '/mock/export/dir/Map/map_list.txt', entries: ['a_area_1.yaml', 'b_area_1.yaml'], append: true },
      ]);
    });

    it('shows the list file in the output tree', () => {
      setUp([mapItem('m1', 'Map/{{name}}.pgm', list())]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      expect(screen.getByText('map_list.txt')).toBeInTheDocument();
    });

    it('writes no list for an item that does not ask for one', async () => {
      setUp([mapItem('m1', 'Map/{{name}}.pgm')]);

      const onClose = exportNow();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0].map_lists).toEqual([]);
    });

    it('refuses to export when items sharing a list disagree on how to treat an existing one', async () => {
      setUp([
        mapItem('m1', 'Map/a_{{name}}.pgm', list('append')),
        mapItem('m2', 'Map/b_{{name}}.pgm', list('conflict_setting')),
      ]);

      exportNow();

      await waitFor(() =>
        expect(DialogAPI.message).toHaveBeenCalledWith(
          expect.stringContaining('/mock/export/dir/Map/map_list.txt'),
          undefined,
        ),
      );
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('does not flag an existing list as a conflict when it is appended to, but does when it is replaced', async () => {
      vi.mocked(BackendAPI.checkExportConflicts).mockImplementation(async (files) =>
        files.filter((f) => f.endsWith('map_list.txt')),
      );

      setUp([mapItem('m1', 'Map/{{name}}.pgm', list('append'))]);
      const { unmount } = render(<ExportModal isOpen={true} onClose={vi.fn()} />);
      await waitFor(() => expect(BackendAPI.checkExportConflicts).toHaveBeenCalled());
      expect(screen.queryByText(/Files that already exist/)).not.toBeInTheDocument();
      unmount();

      setUp([mapItem('m1', 'Map/{{name}}.pgm', list('conflict_setting'))]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);
      expect(await screen.findByText(/Files that already exist: 1\b/)).toBeInTheDocument();
    });

    it('shows the conflicts of the current paths even when an older check answers last', async () => {
      let answerFirstCheck: () => void = () => {};
      vi.mocked(BackendAPI.checkExportConflicts).mockImplementationOnce(
        (files) =>
          new Promise((resolve) => {
            answerFirstCheck = () => resolve(files); // every file of the old paths "exists"
          }),
      );
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);
      await waitFor(() => expect(BackendAPI.checkExportConflicts).toHaveBeenCalledTimes(1));

      fireEvent.change(screen.getByRole('textbox', { name: 'Folder' }), { target: { value: 'renamed' } });
      await waitFor(() => expect(BackendAPI.checkExportConflicts).toHaveBeenCalledTimes(2));
      await act(async () => answerFirstCheck());

      expect(screen.queryByText(/Files that already exist/)).not.toBeInTheDocument();
    });

    it('lets a map item turn the list on, rename it and choose how an existing one is treated, and keeps it once saved', () => {
      setUp([mapItem('m1', 'Map/{{name}}.pgm')]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.click(screen.getByRole('checkbox', { name: 'Write a map list file' }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Map list file name' }), {
        target: { value: 'maps.txt' },
      });
      fireEvent.click(screen.getByRole('radio', { name: 'Recreate per the existing-files setting' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save Only' }));

      expect(useAppStore.getState().exportProfiles[0].items[0].mapList).toEqual({
        fileName: 'maps.txt',
        existing: 'conflict_setting',
      });
    });

    it('does not offer a list for a waypoint item', () => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      expect(screen.queryByRole('checkbox', { name: 'Write a map list file' })).not.toBeInTheDocument();
    });
  });

  describe('reopening', () => {
    const exportOnce = async (onClose: () => void) => {
      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    };

    it('shows the item that was selected when the dialog was closed', () => {
      const onClose = vi.fn();
      const fileName = () => screen.getByRole('textbox', { name: 'File name' });
      const { rerender } = render(<ExportModal isOpen={true} onClose={onClose} />);
      expect(fileName()).toHaveValue('{{yyyymmdd}}_waypoints');

      fireEvent.click(screen.getByText('area_1.pgm'));
      expect(fileName()).toHaveValue('{{name}}');

      rerender(<ExportModal isOpen={false} onClose={onClose} />);
      rerender(<ExportModal isOpen={true} onClose={onClose} />);
      expect(fileName()).toHaveValue('{{name}}');
    });

    const exportedPaths = () =>
      vi.mocked(BackendAPI.executeExportPackage).mock.calls.map(([options]) => ({
        timestamp: options.session_timestamp,
        path: options.waypoint_items[0].path,
      }));

    it('uses the time the dialog was opened for file names, however long ago the app started', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(2026, 0, 2, 3, 4, 5));
        const onClose = vi.fn();
        const { rerender } = render(<ExportModal isOpen={true} onClose={onClose} />);
        await exportOnce(onClose);
        rerender(<ExportModal isOpen={false} onClose={onClose} />);

        vi.setSystemTime(new Date(2026, 0, 3, 9, 0, 0));
        onClose.mockClear();
        rerender(<ExportModal isOpen={true} onClose={onClose} />);
        await exportOnce(onClose);

        expect(exportedPaths()).toEqual([
          { timestamp: '20260102_030405', path: '/mock/export/dir/waypoints/20260102_waypoints.yaml' },
          { timestamp: '20260103_090000', path: '/mock/export/dir/waypoints/20260103_waypoints.yaml' },
        ]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the opening time until it is refreshed, so the preview and the written files agree', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(2026, 0, 2, 3, 4, 5));
        const onClose = vi.fn();
        render(<ExportModal isOpen={true} onClose={onClose} />);
        expect(screen.getByText('20260102_waypoints.yaml')).toBeInTheDocument();

        vi.setSystemTime(new Date(2026, 0, 3, 9, 0, 0));
        await exportOnce(onClose);
        expect(exportedPaths()).toEqual([
          { timestamp: '20260102_030405', path: '/mock/export/dir/waypoints/20260102_waypoints.yaml' },
        ]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('takes the current time when the reference time is refreshed', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(2026, 0, 2, 3, 4, 5));
        const onClose = vi.fn();
        render(<ExportModal isOpen={true} onClose={onClose} />);

        vi.setSystemTime(new Date(2026, 0, 3, 9, 0, 0));
        fireEvent.click(screen.getByRole('button', { name: 'Update the base time to now' }));

        expect(screen.getByText('20260103_waypoints.yaml')).toBeInTheDocument();
        await exportOnce(onClose);
        expect(exportedPaths()).toEqual([
          { timestamp: '20260103_090000', path: '/mock/export/dir/waypoints/20260103_waypoints.yaml' },
        ]);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('path editing', () => {
    // The fixture's waypoint item was saved as one path, `waypoints/{{yyyymmdd}}_waypoints.yaml`.
    const FILE_NAME = '{{yyyymmdd}}_waypoints';
    const folderInput = () => screen.getByRole('textbox', { name: 'Folder' }) as HTMLInputElement;
    const fileNameInput = () => screen.getByRole('textbox', { name: 'File name' }) as HTMLInputElement;
    const extensionInput = () => screen.getByRole('textbox', { name: 'Extension' }) as HTMLInputElement;
    const linkCheckbox = () => screen.getByRole('checkbox', { name: 'Match the extension to the export format' });
    const storedItem = () => useAppStore.getState().exportProfiles[0].items[0];
    const exportedWaypointPath = async (onClose: () => void) => {
      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      return vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0].waypoint_items[0].path;
    };

    it('shows a path saved as one string as folder, file name and an extension that follows the format', () => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      expect(folderInput()).toHaveValue('waypoints');
      expect(fileNameInput()).toHaveValue(FILE_NAME);
      expect(extensionInput()).toHaveValue('yaml');
      expect(extensionInput()).toBeDisabled();
      expect(linkCheckbox()).toBeChecked();
    });

    it.each([
      ['the start', 0, `{{name}}${FILE_NAME}`],
      ['the middle', 4, `${FILE_NAME.slice(0, 4)}{{name}}${FILE_NAME.slice(4)}`],
      ['the end', FILE_NAME.length, `${FILE_NAME}{{name}}`],
    ])('inserts a variable chip at the caret placed at %s of the file name', (_label, caret, expected) => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fileNameInput().setSelectionRange(caret, caret);
      fireEvent.select(fileNameInput());
      fireEvent.click(screen.getByText('{{name}}'));

      expect(fileNameInput()).toHaveValue(expected);
    });

    it('inserts a chip into the folder when the folder had the caret last', () => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      folderInput().setSelectionRange(9, 9);
      fireEvent.select(folderInput());
      fireEvent.click(screen.getByText('{{YYYYMMDD}}'));

      expect(folderInput()).toHaveValue('waypoints{{YYYYMMDD}}');
      expect(fileNameInput()).toHaveValue(FILE_NAME);
    });

    it('replaces the selected text when a chip is inserted over a selection', () => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fileNameInput().setSelectionRange(0, 12);
      fireEvent.select(fileNameInput());
      fireEvent.click(screen.getByText('{{name}}'));

      expect(fileNameInput()).toHaveValue(`{{name}}${FILE_NAME.slice(12)}`);
    });

    it('does not change the project until saved, and discards edits on cancel', () => {
      const onClose = vi.fn();
      const { rerender } = render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.change(fileNameInput(), { target: { value: 'edited' } });
      expect(storedItem().relativePathPattern).toBe('waypoints/{{yyyymmdd}}_waypoints.yaml');

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onClose).toHaveBeenCalled();
      expect(storedItem().relativePathPattern).toBe('waypoints/{{yyyymmdd}}_waypoints.yaml');

      // Reopening starts again from the saved state
      rerender(<ExportModal isOpen={false} onClose={onClose} />);
      rerender(<ExportModal isOpen={true} onClose={onClose} />);
      expect(fileNameInput()).toHaveValue(FILE_NAME);
    });

    it('saves edits without exporting when clicking Save Only', () => {
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.change(fileNameInput(), { target: { value: 'edited' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Only' }));

      expect(storedItem()).toMatchObject({ relativePathPattern: 'waypoints/edited', extensionMode: 'format' });
      expect(useAppStore.getState().isDirty).toBe(true);
      expect(onClose).toHaveBeenCalled();
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('writes the edited folder and file name with the format’s extension', async () => {
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.change(folderInput(), { target: { value: 'out/{{set}}' } });
      fireEvent.change(fileNameInput(), { target: { value: 'route' } });

      expect(await exportedWaypointPath(onClose)).toBe('/mock/export/dir/out/current/route.yaml');
    });

    it('follows the format’s extension when the format changes, including for a path saved with its extension', async () => {
      useAppStore.setState({
        exportTemplates: [
          { id: 'json', name: 'Robot JSON', extension: 'json', suffix: '', content: '{{ waypoints }}' },
        ],
      });
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.change(screen.getByRole('combobox', { name: 'Output source' }), { target: { value: 'tmpl:json' } });

      expect(extensionInput()).toHaveValue('json');
      expect(await exportedWaypointPath(onClose)).toMatch(/\/waypoints\/\d{8}_waypoints\.json$/);
    });

    it('keeps an unlinked extension when the format changes, and writes the one typed', async () => {
      useAppStore.setState({
        exportTemplates: [
          { id: 'json', name: 'Robot JSON', extension: 'json', suffix: '', content: '{{ waypoints }}' },
        ],
      });
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.click(linkCheckbox());
      expect(extensionInput()).toBeEnabled();
      expect(extensionInput()).toHaveValue('yaml');

      fireEvent.change(screen.getByRole('combobox', { name: 'Output source' }), { target: { value: 'tmpl:json' } });
      expect(extensionInput()).toHaveValue('yaml');

      fireEvent.change(extensionInput(), { target: { value: 'txt' } });
      expect(await exportedWaypointPath(onClose)).toMatch(/\/waypoints\/\d{8}_waypoints\.txt$/);
    });

    it('shows a map item’s extensions from its map format, without a field to change them', () => {
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.click(screen.getByText('area_1.pgm'));

      expect(folderInput()).toHaveValue('Map');
      expect(fileNameInput()).toHaveValue('{{name}}');
      expect(screen.getByText('.pgm + .yaml')).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Extension' })).not.toBeInTheDocument();
    });

    describe('folder from the tree', () => {
      const setFolderButton = (name: string | RegExp) =>
        screen.getByRole('button', {
          name: typeof name === 'string' ? `Use folder "${name}" for the selected item` : name,
        });

      it('puts the selected item in a folder of the tree, keeping its file name', () => {
        render(<ExportModal isOpen={true} onClose={vi.fn()} />);

        fireEvent.click(setFolderButton('Map'));

        expect(folderInput()).toHaveValue('Map');
        expect(fileNameInput()).toHaveValue(FILE_NAME);
        expect(screen.getByText('Map/')).toBeInTheDocument();
      });

      it('gives the folder’s variables, not the name they expand to today', () => {
        render(<ExportModal isOpen={true} onClose={vi.fn()} />);
        fireEvent.change(folderInput(), { target: { value: 'runs/{{YYYYMMDD}}' } });
        fireEvent.click(screen.getByText('area_1.pgm'));

        fireEvent.click(setFolderButton(/^Use folder "\d{8}" for the selected item$/));

        expect(folderInput()).toHaveValue('runs/{{YYYYMMDD}}');
        expect(fileNameInput()).toHaveValue('{{name}}');
      });

      it('lets the user choose when different patterns write the same folder', () => {
        const year = String(new Date().getFullYear());
        useAppStore.setState({
          exportProfiles: [
            {
              id: 'test_prof',
              name: 'P',
              conflictResolution: 'backup_file',
              outputRootDir: '/out',
              items: [
                { ...waypointOf('a', `${year}/a`) },
                { ...waypointOf('b', '{{YYYY}}/b') },
                { ...waypointOf('c', 'other/c') },
              ],
            },
          ],
        });
        render(<ExportModal isOpen={true} onClose={vi.fn()} />);
        fireEvent.click(screen.getByText('c.yaml'));

        fireEvent.click(setFolderButton(year));
        fireEvent.click(screen.getByRole('menuitem', { name: '{{YYYY}}' }));

        expect(folderInput()).toHaveValue('{{YYYY}}');
        expect(fileNameInput()).toHaveValue('c');
      });

      it('closes only the pattern menu on Escape, keeping the dialog and its edits', () => {
        const year = String(new Date().getFullYear());
        useAppStore.setState({
          exportProfiles: [
            {
              id: 'test_prof',
              name: 'P',
              conflictResolution: 'backup_file',
              outputRootDir: '/out',
              items: [waypointOf('a', `${year}/a`), waypointOf('b', '{{YYYY}}/b')],
            },
          ],
        });
        const onClose = vi.fn();
        render(<ExportModal isOpen={true} onClose={onClose} />);
        fireEvent.change(fileNameInput(), { target: { value: 'edited' } });

        fireEvent.click(setFolderButton(year));
        fireEvent.keyDown(window, { key: 'Escape' });

        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
        expect(fileNameInput()).toHaveValue('edited');
      });

      const waypointOf = (id: string, pattern: string) => ({
        id,
        type: 'waypoint_default' as const,
        sourceId: '__default_yaml__',
        relativePathPattern: pattern,
        extensionMode: 'format' as const,
        enabled: true,
      });
    });
  });

  describe('output root folder', () => {
    const exportedRoot = async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));
      await waitFor(() => expect(BackendAPI.executeExportPackage).toHaveBeenCalled());
      return vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0].root_dir;
    };

    it('sets the output root to the folder holding the project file', async () => {
      useAppStore.setState({ currentProjectPath: '/home/me/projects/site.wptroj' });
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Project Folder' }));

      expect(screen.getByDisplayValue('/home/me/projects')).toBeInTheDocument();
      expect(await exportedRoot()).toBe('/home/me/projects');
    });

    it('cannot use the project folder before the project has been saved', () => {
      useAppStore.setState({ currentProjectPath: null });
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      expect(screen.getByRole('button', { name: 'Project Folder' })).toBeDisabled();
    });

    it('opens the folder dialog at the path already entered', async () => {
      const open = vi.spyOn(DialogAPI, 'open').mockResolvedValue('/picked/dir');
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Browse' }));

      await waitFor(() => expect(screen.getByDisplayValue('/picked/dir')).toBeInTheDocument());
      expect(open).toHaveBeenCalledWith(expect.objectContaining({ directory: true, defaultPath: '/mock/export/dir' }));
    });
  });

  describe('custom templates', () => {
    const templateItem = (id: string, templateId: string, enabled = true) => ({
      id,
      type: 'waypoint_template' as const,
      sourceId: templateId,
      relativePathPattern: `wp/${id}.json`,
      enabled,
    });
    const template = {
      id: 'tmpl_json',
      name: 'Robot JSON',
      extension: 'json',
      suffix: '',
      content: '{{ waypoints }}',
      engine: 'jinja' as const,
    };
    const setUp = (items: ReturnType<typeof templateItem>[]) =>
      useAppStore.setState({
        exportTemplates: [template],
        exportProfiles: [
          { id: 'test_prof', name: 'P', conflictResolution: 'backup_file', outputRootDir: '/out', items },
        ],
      });

    it('writes an item with the content of the template it names', async () => {
      setUp([templateItem('w1', 'tmpl_json')]);
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const { waypoint_items } = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
      expect(waypoint_items[0]).toMatchObject({
        path: '/out/wp/w1.json',
        template: '{{ waypoints }}',
        engine: 'jinja',
      });
    });

    it('shows a template that does not exist on this PC as missing instead of as the default format', () => {
      setUp([templateItem('w1', 'tmpl_of_other_pc')]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      const source = screen.getByRole('combobox', { name: 'Output source' });
      expect(source).toHaveDisplayValue('(missing template)');
      expect(screen.getByRole('alert')).toHaveTextContent('not on this PC');
      expect(screen.getByRole('img', { name: 'Custom template not found' })).toBeInTheDocument();
    });

    it('refuses to export while an enabled item names a template that does not exist', async () => {
      setUp([templateItem('w1', 'tmpl_json'), templateItem('w2', 'tmpl_of_other_pc')]);
      render(<ExportModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

      await waitFor(() =>
        expect(DialogAPI.message).toHaveBeenCalledWith(
          expect.stringContaining('custom template used by a waypoint output was not found'),
          undefined,
        ),
      );
      expect(DialogAPI.message).toHaveBeenCalledWith(expect.stringContaining('wp/w2.json'), undefined);
      expect(BackendAPI.executeExportPackage).not.toHaveBeenCalled();
    });

    it('exports when the item naming a missing template is disabled', async () => {
      setUp([templateItem('w1', 'tmpl_json'), templateItem('w2', 'tmpl_of_other_pc', false)]);
      const onClose = vi.fn();
      render(<ExportModal isOpen={true} onClose={onClose} />);

      fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const { waypoint_items } = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
      expect(waypoint_items.map((i) => i.path)).toEqual(['/out/wp/w1.json']);
    });

    describe('copy saved with the project', () => {
      const setUpWithSnapshot = () => {
        setUp([templateItem('w1', 'tmpl_json')]);
        useAppStore.setState({ exportTemplates: [{ ...template, scope: 'snapshot' }] });
      };
      const persistedTemplateIds = () =>
        (
          useAppStore.persist.getOptions().partialize!(useAppStore.getState()) as { exportTemplates: { id: string }[] }
        ).exportTemplates.map((t) => t.id);

      it('warns that the item uses the copy, and still exports with it', async () => {
        setUpWithSnapshot();
        const onClose = vi.fn();
        render(<ExportModal isOpen={true} onClose={onClose} />);

        expect(screen.getByRole('combobox', { name: 'Output source' })).toHaveDisplayValue(
          'Robot JSON (.json) [Snapshot]',
        );
        expect(screen.getByRole('status')).toHaveTextContent('the copy saved in the project is used');
        expect(
          screen.getByRole('img', { name: 'Uses the template snapshot saved in the project' }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Save and Export/ }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        const { waypoint_items } = vi.mocked(BackendAPI.executeExportPackage).mock.calls[0][0];
        expect(waypoint_items[0].template).toBe('{{ waypoints }}');
      });

      it('registers the copy as a global template of this PC', () => {
        setUpWithSnapshot();
        render(<ExportModal isOpen={true} onClose={vi.fn()} />);

        fireEvent.click(screen.getByRole('button', { name: 'Register as global on this PC' }));

        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        expect(persistedTemplateIds()).toEqual(['tmpl_json']);
        expect(buildProjectData(useAppStore.getState()).export_template_snapshots.map((t) => t.id)).toEqual([
          'tmpl_json',
        ]);
      });

      it('keeps the copy as a template of the project only', () => {
        setUpWithSnapshot();
        render(<ExportModal isOpen={true} onClose={vi.fn()} />);

        fireEvent.click(screen.getByRole('button', { name: 'Keep in this project only' }));

        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        expect(persistedTemplateIds()).toEqual([]);
        const saved = buildProjectData(useAppStore.getState());
        expect(saved.export_templates.map((t) => t.id)).toEqual(['tmpl_json']);
        expect(saved.export_template_snapshots).toEqual([]);
      });

      it("notes when this PC's template differs from the one the project was saved with", () => {
        setUp([templateItem('w1', 'tmpl_json')]);
        useAppStore.setState({ exportTemplateSnapshotMismatchIds: ['tmpl_json'] });
        render(<ExportModal isOpen={true} onClose={vi.fn()} />);

        expect(screen.getByRole('note')).toHaveTextContent('differs from the one the project was saved with');
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
      });
    });
  });
});
