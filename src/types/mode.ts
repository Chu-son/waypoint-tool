import type { AnnotationToolType, ElementCopyField, ElementCopyCoordSystem } from './ui';
import type { MapEditSubTool } from './layer';

export type AppModeState =
  | { mode: 'select' }
  | {
      mode: 'waypoint_add';
      snapInput: string;
      lockedWaypointId: string | null;
      forcedAxis: 'X' | 'Y' | null;
      forcedSign: 1 | -1 | null;
    }
  | {
      mode: 'generator_add';
      pluginId: string | null;
    }
  | {
      mode: 'annotation_edit';
      subTool: AnnotationToolType;
      targetGroupId: string | null;
    }
  | {
      mode: 'custom_layer_edit';
      subTool: MapEditSubTool;
      targetLayerId: string;
      fillValue: number;
      brushSize: number;
    }
  | { mode: 'export_region_edit' }
  | {
      /** Editing the coordinate inputs of a generator on the canvas; `inputKey` is the one a press on empty space places. */
      mode: 'generator_input_edit';
      nodeId: string;
      inputKey: string;
    }
  | {
      mode: 'element_paste';
      field: ElementCopyField;
      value: number;
      coordSystem: ElementCopyCoordSystem;
      previewNodeId: string | null;
    }
  | { mode: 'measure' }
  | { mode: 'geo_map_align' }
  | { mode: 'map_clip_edit'; layerId: string };

export type AppModeTransition =
  | { mode: 'select' }
  | {
      mode: 'waypoint_add';
      snapInput?: string;
      lockedWaypointId?: string | null;
      forcedAxis?: 'X' | 'Y' | null;
      forcedSign?: 1 | -1 | null;
    }
  | {
      mode: 'generator_add';
      pluginId?: string | null;
    }
  | {
      mode: 'annotation_edit';
      subTool?: AnnotationToolType;
      targetGroupId?: string | null;
    }
  | {
      mode: 'custom_layer_edit';
      targetLayerId: string;
      subTool?: MapEditSubTool;
      fillValue?: number;
      brushSize?: number;
    }
  | { mode: 'export_region_edit' }
  | {
      /** Editing the coordinate inputs of a generator on the canvas; `inputKey` is the one a press on empty space places. */
      mode: 'generator_input_edit';
      nodeId: string;
      inputKey: string;
    }
  | {
      mode: 'element_paste';
      field: ElementCopyField;
      value: number;
      coordSystem: ElementCopyCoordSystem;
      previewNodeId?: string | null;
    }
  | { mode: 'measure' }
  | { mode: 'geo_map_align' }
  | { mode: 'map_clip_edit'; layerId: string };
