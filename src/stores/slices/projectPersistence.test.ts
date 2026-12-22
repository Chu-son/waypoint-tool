import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../appStore';
import { buildProjectData } from '../serialization/projectSerializer';
import { StrictProjectData } from '../../types/store';
import {
  DEFAULT_ROBOT_FOOTPRINT,
  DEFAULT_OCCUPANCY_SETTINGS,
  DEFAULT_MAP_OPACITY,
  DEFAULT_EXPORT_FORMATS,
} from '../migrations/projectMigration';
import { DEFAULT_GEO_MAP } from '../migrations/geoMapNormalization';

describe('projectPersistence roundtrip & strict validation', () => {
  beforeEach(() => {
    useAppStore.getState().resetProject();
  });

  it('preserves all StrictProjectData fields on setProjectData -> buildProjectData roundtrip', () => {
    const fullProjectData: StrictProjectData = {
      version: 1,
      root_node_ids: ['node-1'],
      nodes: {
        'node-1': {
          id: 'node-1',
          type: 'manual',
          name: 'Node 1',
          transform: { x: 12.3, y: 45.6, qx: 0, qy: 0, qz: 0.707, qw: 0.707 },
          options: {},
          children_ids: [],
        },
      },
      map_sources: [
        {
          id: 'src-1',
          name: 'Main Map',
          info: { resolution: 0.05, origin: [0, 0, 0], initial_origin: [0, 0, 0] },
          image_base64: 'data:image/png;base64,dummy',
          width: 800,
          height: 600,
        },
      ],
      map_layers: [
        {
          id: 'map-1',
          sourceId: 'src-1',
          name: 'Main Map',
          visible: true,
          opacity: 0.85,
          blend_mode: 'overwrite',
          clip: { rects: [{ x: 0, y: 0, width: 20, height: 30 }] },
          origin_override: null,
        },
        {
          id: 'map-2',
          sourceId: 'src-1',
          name: 'Main Map (copy)',
          visible: true,
          opacity: 0.85,
          blend_mode: 'merge_free',
          clip: null,
          origin_override: [1.5, -2, 0.5],
        },
      ],
      layer_order: ['cust-1', 'map-2', 'map-1'],
      layer_root_ids: ['cust-1', 'floor-1'],
      layer_groups: {
        'floor-1': { id: 'floor-1', name: 'Floor 1', visible: false, children_ids: ['map-2', 'map-1'] },
      },
      custom_layers: [
        {
          id: 'cust-1',
          name: 'Manual Layer',
          type: 'manual',
          visible: true,
          opacity: 0.9,
          blend_mode: 'overwrite',
          is_reference: false,
          editObjects: [{ id: 'obj-1', type: 'rect', cx: 10, cy: 10, width: 20, height: 20, angle: 0, fillValue: 0 }],
        },
      ],
      annotation_objects: [
        {
          id: 'ann-1',
          type: 'point',
          name: 'Point Ann',
          x: 5,
          y: 5,
          color: '#ff0000',
          visible: true,
          labelVisible: true,
          group_id: 'grp-1',
          options: {},
        },
      ],
      annotation_groups: {
        'grp-1': {
          id: 'grp-1',
          name: 'Group 1',
          type: 'manual_group',
          visible: true,
          children_ids: ['ann-1'],
        },
      },
      root_annotation_ids: ['grp-1'],
      export_regions: [
        {
          id: 'region-1',
          name: 'Region 1',
          rect: { x: 0, y: 0, width: 100, height: 100 },
          visible: true,
          layerVisibility: {},
        },
      ],
      layer_visibility_sets: [
        { id: 'vis-1', name: 'Localization', visibility: { 'map-1': true, 'cust-1': false, 'floor-1': true } },
        { id: 'vis-2', name: 'Navigation', visibility: { 'map-1': true, 'cust-1': true } },
      ],
      active_layer_visibility_set_id: 'vis-2',
      waypoint_suppression_sets: [{ id: 'sup-1', name: 'Short route', suppressed: { 'node-1': true } }],
      active_waypoint_suppression_set_id: 'sup-1',
      attribute_card_offsets: { 'node-1': { x: 40, y: -60 } },
      visible_attributes: ['index', 'transform'],
      map_edit_palette: [128, null],
      options_schema: {
        options: [],
        globals: [],
        definitions: [],
      },
      export_templates: [
        {
          id: 'local-tmpl-1',
          name: 'Local Template',
          extension: 'json',
          suffix: '_local',
          content: '{{#each waypoints}}{{/each}}',
          scope: 'local',
        },
      ],
      export_template_snapshots: [
        {
          id: 'snap-tmpl-1',
          name: 'Robot JSON',
          extension: 'json',
          suffix: '',
          content: '{{ waypoints | tojson }}',
          engine: 'jinja',
        },
      ],
      default_export_formats: [
        {
          id: '__default_yaml__',
          name: 'YAML Document',
          extension: 'yaml',
          suffix: '_yaml',
          enabled: true,
        },
      ],
      robot_footprint: {
        type: 'rectangular',
        length: 0.8,
        width: 0.6,
      },
      occupancy_settings: {
        defaultOccupiedThresh: 0.7,
        defaultFreeThresh: 0.25,
        defaultNegate: 1,
      },
      default_map_opacity: 0.65,
      geo_map: {
        enabled: true,
        basemapId: 'esri_imagery',
        customBasemap: { urlTemplate: 'https://t.example/{z}/{x}/{y}.png', maxZoom: 16, attribution: 'Example' },
        opacity: 0.4,
        origin: { kind: 'utm', zone: 54, hemisphere: 'N', easting: 388500.5, northing: 3949000.25 },
        alignment: { dx: 3.5, dy: -2, yawDeg: 12.5 },
      },
      active_path_calculator_plugin_id: 'dijkstra-plugin',
      path_calculator_params: { tolerance: 0.05 },
      plugin_param_presets: { 'grid-gen': { properties: { spacing: 1.5, pattern: 'spiral' } } },
      auto_recalculate_path: false,
      path_color: '#3b82f6',
      path_width: 0.25,
      path_opacity: 0.85,
      sync_path_width_with_footprint: true,
      index_start_index: 1,
      export_integers_as_float: false,
      decimal_precision: 4,
      conditional_styles: [],
      conditional_styles_enabled: true,
      export_profiles: [
        {
          id: 'test-profile-1',
          name: 'Test Profile',
          description: 'A test profile',
          outputRootDir: '/tmp/export',
          conflictResolution: 'backup_file',
          items: [
            {
              id: 'item-1',
              type: 'waypoint_default',
              sourceId: '__default_yaml__',
              relativePathPattern: 'waypoints/{{yyyymmdd}}_test.yaml',
              mapFormat: 'ros_standard',
              includeMapImage: false,
              enabled: true,
            },
            {
              id: 'item-2',
              type: 'waypoint_template',
              sourceId: 'snap-tmpl-1',
              relativePathPattern: 'waypoints/robot',
              extensionMode: 'format',
              mapFormat: 'ros_standard',
              includeMapImage: false,
              enabled: true,
            },
            {
              id: 'item-3',
              type: 'waypoint_default',
              sourceId: '__default_yaml__',
              relativePathPattern: 'waypoints/route.v2',
              extensionMode: 'custom',
              customExtension: 'txt',
              mapFormat: 'ros_standard',
              includeMapImage: false,
              enabled: true,
            },
          ],
        },
      ],
      active_export_profile_id: 'test-profile-1',
      custom_ui_data: {
        workflow_state: {
          current_step_index: 3,
          max_reached_step_index: 4,
          workflow_variables: { selectedRoom: 'Kitchen' },
          step_execution_ids: { step3: 'exec-99' },
        },
      },
    };

    useAppStore.getState().setProjectData(fullProjectData);
    const saved = buildProjectData(useAppStore.getState());

    // 1. StrictProjectData has all required top-level keys
    const expectedKeys: (keyof StrictProjectData)[] = [
      'version',
      'root_node_ids',
      'nodes',
      'map_sources',
      'map_layers',
      'layer_order',
      'layer_root_ids',
      'layer_groups',
      'custom_layers',
      'map_edit_palette',
      'annotation_objects',
      'annotation_groups',
      'root_annotation_ids',
      'export_regions',
      'layer_visibility_sets',
      'active_layer_visibility_set_id',
      'waypoint_suppression_sets',
      'active_waypoint_suppression_set_id',
      'attribute_card_offsets',
      'visible_attributes',
      'options_schema',
      'export_templates',
      'export_template_snapshots',
      'default_export_formats',
      'robot_footprint',
      'occupancy_settings',
      'default_map_opacity',
      'active_path_calculator_plugin_id',
      'path_calculator_params',
      'plugin_param_presets',
      'auto_recalculate_path',
      'path_color',
      'path_width',
      'path_opacity',
      'sync_path_width_with_footprint',
      'index_start_index',
      'export_integers_as_float',
      'decimal_precision',
      'conditional_styles',
      'conditional_styles_enabled',
      'export_profiles',
      'active_export_profile_id',
      'geo_map',
      'custom_ui_data',
    ];

    expect(Object.keys(saved).sort()).toEqual(expectedKeys.sort());

    // 2. Exact equality of values
    expect(saved.version).toBe(1);
    expect(saved.root_node_ids).toEqual(fullProjectData.root_node_ids);
    expect(saved.nodes).toEqual(fullProjectData.nodes);
    expect(saved.map_layers).toEqual(fullProjectData.map_layers);
    expect(saved.layer_order).toEqual(fullProjectData.layer_order);
    expect(saved.layer_root_ids).toEqual(fullProjectData.layer_root_ids);
    expect(saved.layer_groups).toEqual(fullProjectData.layer_groups);
    expect(saved.custom_layers).toEqual(fullProjectData.custom_layers);
    expect(saved.annotation_objects).toEqual(fullProjectData.annotation_objects);
    expect(saved.annotation_groups).toEqual(fullProjectData.annotation_groups);
    expect(saved.root_annotation_ids).toEqual(fullProjectData.root_annotation_ids);
    expect(saved.export_regions).toEqual(fullProjectData.export_regions);
    expect(saved.layer_visibility_sets).toEqual(fullProjectData.layer_visibility_sets);
    expect(saved.active_layer_visibility_set_id).toBe('vis-2');
    expect(saved.waypoint_suppression_sets).toEqual(fullProjectData.waypoint_suppression_sets);
    expect(saved.active_waypoint_suppression_set_id).toBe('sup-1');
    expect(saved.attribute_card_offsets).toEqual({ 'node-1': { x: 40, y: -60 } });
    expect(saved.visible_attributes).toEqual(['index', 'transform']);
    expect(saved.map_edit_palette).toEqual([128, null]);
    expect(saved.options_schema).toEqual(fullProjectData.options_schema);
    expect(saved.export_templates).toEqual(fullProjectData.export_templates);
    expect(saved.export_template_snapshots).toEqual(fullProjectData.export_template_snapshots);
    expect(saved.default_export_formats).toEqual(fullProjectData.default_export_formats);
    expect(saved.robot_footprint).toEqual(fullProjectData.robot_footprint);
    expect(saved.occupancy_settings).toEqual(fullProjectData.occupancy_settings);
    expect(saved.default_map_opacity).toBe(0.65);
    expect(saved.geo_map).toEqual(fullProjectData.geo_map);
    expect(saved).not.toHaveProperty('left_panel_view_mode');
    expect(saved).not.toHaveProperty('right_panel_view_mode');
    expect(saved.active_path_calculator_plugin_id).toBe('dijkstra-plugin');
    expect(saved.path_calculator_params).toEqual({ tolerance: 0.05 });
    expect(saved.plugin_param_presets).toEqual(fullProjectData.plugin_param_presets);
    expect(saved.auto_recalculate_path).toBe(false);
    expect(saved.path_color).toBe('#3b82f6');
    expect(saved.path_width).toBe(0.25);
    expect(saved.path_opacity).toBe(0.85);
    expect(saved.sync_path_width_with_footprint).toBe(true);
    expect(saved.index_start_index).toBe(1);
    expect(saved.export_integers_as_float).toBe(false);
    expect(saved.decimal_precision).toBe(4);
    expect(saved.conditional_styles).toEqual(fullProjectData.conditional_styles);
    expect(saved.conditional_styles_enabled).toBe(fullProjectData.conditional_styles_enabled);
    expect(saved.export_profiles).toEqual(fullProjectData.export_profiles);
    expect(saved.active_export_profile_id).toBe(fullProjectData.active_export_profile_id);
    expect(saved.custom_ui_data.workflow_state).toEqual(fullProjectData.custom_ui_data.workflow_state);
  });

  it('prevents workflowVariables leaking between project loads', () => {
    // 1. Set a project with workflow variables
    useAppStore.getState().setProjectData({
      custom_ui_data: {
        workflow_state: {
          current_step_index: 2,
          max_reached_step_index: 2,
          workflow_variables: { token: 'secret-123' },
          step_execution_ids: {},
        },
      },
    });

    expect(useAppStore.getState().workflowVariables).toEqual({ token: 'secret-123' });
    expect(useAppStore.getState().currentStepIndex).toBe(2);

    // 2. Load another project that has no workflow state
    useAppStore.getState().setProjectData({
      root_node_ids: [],
      nodes: {},
    });

    // Workflow variables should have been reset by resetWorkflow() at the start of setProjectData
    expect(useAppStore.getState().workflowVariables).toEqual({});
    expect(useAppStore.getState().currentStepIndex).toBe(0);
    expect(useAppStore.getState().maxReachedStepIndex).toBe(0);
  });

  it('resets all project and UI settings on resetProject', () => {
    // Modify settings away from default
    useAppStore.getState().setProjectData({
      index_start_index: 1,
      export_integers_as_float: false,
      decimal_precision: 2,
      default_map_opacity: 0.9,
      geo_map: { enabled: true, alignment: { dx: 5, dy: 6, yawDeg: 7 } },
      path_color: '#123456',
      auto_recalculate_path: false,
      custom_ui_data: {
        workflow_state: {
          current_step_index: 5,
          workflow_variables: { a: 1 },
        },
      },
    });

    expect(useAppStore.getState().indexStartIndex).toBe(1);
    expect(useAppStore.getState().exportIntegersAsFloat).toBe(false);
    expect(useAppStore.getState().decimalPrecision).toBe(2);
    expect(useAppStore.getState().defaultMapOpacity).toBe(0.9);
    expect(useAppStore.getState().geoMap.enabled).toBe(true);
    expect(useAppStore.getState().autoRecalculatePath).toBe(false);
    expect(useAppStore.getState().currentStepIndex).toBe(5);

    // Call resetProject()
    useAppStore.getState().resetProject();

    const state = useAppStore.getState();
    expect(state.indexStartIndex).toBe(0);
    expect(state.exportIntegersAsFloat).toBe(true);
    expect(state.decimalPrecision).toBe(6);
    expect(state.defaultMapOpacity).toBe(DEFAULT_MAP_OPACITY);
    expect(state.geoMap).toEqual(DEFAULT_GEO_MAP);
    expect(state.defaultExportFormats).toEqual(DEFAULT_EXPORT_FORMATS);
    expect(state.robotFootprint).toEqual(DEFAULT_ROBOT_FOOTPRINT);
    expect(state.occupancySettings).toEqual(DEFAULT_OCCUPANCY_SETTINGS);
    expect(state.autoRecalculatePath).toBe(true);
    expect(state.currentStepIndex).toBe(0);
    expect(state.workflowVariables).toEqual({});
    expect(state.currentProjectPath).toBeNull();
    expect(state.isDirty).toBe(false);
  });

  it('forgets layer visibility sets on resetProject', () => {
    useAppStore.getState().saveLayerVisibilitySet('Localization');
    expect(useAppStore.getState().layerVisibilitySets).toHaveLength(1);

    useAppStore.getState().resetProject();

    expect(useAppStore.getState().layerVisibilitySets).toEqual([]);
    expect(useAppStore.getState().activeLayerVisibilitySetId).toBeNull();
  });

  it('resets autoRecalculatePath to true on resetProject', () => {
    useAppStore.getState().setProjectData({
      auto_recalculate_path: false,
    });
    expect(useAppStore.getState().autoRecalculatePath).toBe(false);

    useAppStore.getState().resetProject();
    expect(useAppStore.getState().autoRecalculatePath).toBe(true);
  });

  it('does not touch the panel layout when an old project with split views is loaded', () => {
    const layout = useAppStore.getState().dockLayout;

    useAppStore.getState().setProjectData({
      left_panel_view_mode: 'split',
      right_panel_view_mode: 'split',
    } as any);

    expect(useAppStore.getState().dockLayout).toBe(layout);
  });

  it('preserves generator node with baseline_waypoints, plugin_id, generator_params, and plugin_data on roundtrip', () => {
    const projectWithGenerator: StrictProjectData = {
      version: 1,
      root_node_ids: ['gen-1'],
      nodes: {
        'gen-1': {
          id: 'gen-1',
          type: 'generator',
          name: 'Sweep Path',
          plugin_id: 'sweep_offset_lines_generator',
          source_execution_id: 'exec-999',
          children_ids: ['child-1'],
          generator_params: {
            properties: { spacing: 1.5, angle: 45 },
            interaction_data: { start_point: { x: 5.0, y: 10.0 } },
          },
          plugin_data: {
            coverage_percentage: 98.4,
            metrics: { steps: 120 },
          },
          baseline_waypoints: [
            {
              name: 'Base WP 1',
              transform: { x: 5.0, y: 10.0, qx: 0, qy: 0, qz: 0, qw: 1 },
              options: { speed: 1.0 },
            },
          ],
          unknown_node_field: {
            deeply: { nested: true },
            arbitrary_list: [1, 2, 3],
          },
        } as any,
        'child-1': {
          id: 'child-1',
          type: 'manual',
          name: 'WP 1',
          transform: { x: 5.0, y: 10.0, qx: 0, qy: 0, qz: 0, qw: 1 },
          options: { speed: 1.0 },
          children_ids: [],
        },
      },
      map_sources: [],
      map_layers: [],
      layer_order: [],
      layer_root_ids: [],
      layer_groups: {},
      custom_layers: [],
      annotation_objects: [],
      annotation_groups: {},
      root_annotation_ids: [],
      export_regions: [],
      layer_visibility_sets: [],
      active_layer_visibility_set_id: null,
      waypoint_suppression_sets: [],
      active_waypoint_suppression_set_id: null,
      attribute_card_offsets: {},
      visible_attributes: [],
      map_edit_palette: [null, null],
      options_schema: null,
      export_templates: [],
      export_template_snapshots: [],
      default_export_formats: DEFAULT_EXPORT_FORMATS,
      robot_footprint: DEFAULT_ROBOT_FOOTPRINT,
      occupancy_settings: DEFAULT_OCCUPANCY_SETTINGS,
      default_map_opacity: DEFAULT_MAP_OPACITY,
      geo_map: DEFAULT_GEO_MAP,
      active_path_calculator_plugin_id: null,
      path_calculator_params: {},
      plugin_param_presets: {},
      auto_recalculate_path: true,
      path_color: '#3b82f6',
      path_width: 0.1,
      path_opacity: 0.7,
      sync_path_width_with_footprint: false,
      index_start_index: 0,
      export_integers_as_float: true,
      decimal_precision: 6,
      conditional_styles: [],
      conditional_styles_enabled: true,
      export_profiles: [],
      active_export_profile_id: null,
      custom_ui_data: {
        workflow_state: {
          current_step_index: 0,
          max_reached_step_index: 0,
          workflow_variables: {},
          step_execution_ids: {},
        },
      },
    };

    useAppStore.getState().setProjectData(projectWithGenerator);
    const roundtrip = buildProjectData(useAppStore.getState());

    const genNode = roundtrip.nodes['gen-1'] as any;
    expect(genNode).toBeDefined();
    expect(genNode.type).toBe('generator');
    expect(genNode.plugin_id).toBe('sweep_offset_lines_generator');
    expect(genNode.source_execution_id).toBe('exec-999');
    expect(genNode.generator_params).toEqual({
      properties: { spacing: 1.5, angle: 45 },
      interaction_data: { start_point: { x: 5.0, y: 10.0 } },
    });
    expect(genNode.plugin_data).toEqual({
      coverage_percentage: 98.4,
      metrics: { steps: 120 },
    });
    expect(genNode.baseline_waypoints).toEqual([
      {
        name: 'Base WP 1',
        transform: { x: 5.0, y: 10.0, qx: 0, qy: 0, qz: 0, qw: 1 },
        options: { speed: 1.0 },
      },
    ]);
    expect(genNode.unknown_node_field).toEqual({
      deeply: { nested: true },
      arbitrary_list: [1, 2, 3],
    });
  });
});
