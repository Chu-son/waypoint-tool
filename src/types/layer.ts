import type { Pose2D } from './geometry';
import type { PipelineMetadata } from './pipeline';

// --- Custom Layers (Manual & Plugin) ---
export type CustomLayerType = 'manual' | 'plugin';

export interface CustomLayerBase {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blend_mode?: MapBlendMode;
  is_reference?: boolean;
  pipeline_metadata?: PipelineMetadata;
}

export type EditObjectType = 'rect' | 'circle' | 'freehand' | 'line' | 'polyline';

/** The two user-defined fill values (0..255) kept with the project; `null` is a slot not yet set. */
export type MapEditPalette = [number | null, number | null];

/** A tool of the hand-drawn layer editor: one that draws a kind of shape, or `select` to pick and edit shapes. */
export type MapEditSubTool = EditObjectType | 'select';

interface EditObjectBase {
  id: string;
  type: EditObjectType;
  fillValue: number; // 0~255 (0=black=obstacle, 255=white=free space)
}

export interface LineEditObject extends EditObjectBase {
  type: 'line';
  x1: number; // Start world coordinate X (meters)
  y1: number; // Start world coordinate Y (meters)
  x2: number; // End world coordinate X (meters)
  y2: number; // End world coordinate Y (meters)
  lineWidth?: number; // Line width in world units (meters, optional)
}

export interface RectEditObject extends EditObjectBase {
  type: 'rect';
  cx: number; // Center world coordinate X (meters)
  cy: number; // Center world coordinate Y (meters)
  width: number; // Width in world units (meters)
  height: number; // Height in world units (meters)
  angle: number; // Radians (relative to center point)
}

export interface CircleEditObject extends EditObjectBase {
  type: 'circle';
  cx: number; // Center world coordinate X (meters)
  cy: number; // Center world coordinate Y (meters)
  radius: number; // Radius in world units (meters)
}

export interface FreehandEditObject extends EditObjectBase {
  type: 'freehand';
  points: Array<{ x: number; y: number }>; // World coordinate point sequence
  brushRadius: number; // Brush radius in world units (meters)
}

/** Straight segments through the points clicked, in order; an open path (not filled). */
export interface PolylineEditObject extends EditObjectBase {
  type: 'polyline';
  points: Array<{ x: number; y: number }>; // World coordinates (meters), at least 2
  lineWidth?: number; // Line width in world units (meters, optional), as for `line`
}

export type EditObject = RectEditObject | CircleEditObject | FreehandEditObject | LineEditObject | PolylineEditObject;

/** Manual Vector Edit Layer */
export interface ManualCustomLayer extends CustomLayerBase {
  type: 'manual';
  editObjects: EditObject[];
}

/** Plugin Generated Overlay Layer */
export interface PluginCustomLayer extends CustomLayerBase {
  type: 'plugin';
  plugin_id: string;
  source_execution_id?: string;
  plugin_data?: Record<string, any>;
  params: Record<string, any>;
  interaction_data?: Record<string, any>;
  image_base64: string;
  info: {
    resolution: number;
    origin: [number, number, number];
    width: number;
    height: number;
    negate?: number;
    occupied_thresh?: number;
    free_thresh?: number;
  };
  pipeline_metadata?: PipelineMetadata;
}

export type CustomLayer = ManualCustomLayer | PluginCustomLayer;

// --- ROS Map Layers ---
export interface MapLayerInfo {
  image?: string;
  resolution?: number;
  origin?: [number, number, number];
  initial_origin?: [number, number, number];
  negate?: number;
  occupied_thresh?: number;
  free_thresh?: number;
  width?: number;
  height?: number;
  [key: string]: any;
}

/**
 * A loaded ROS map: the image and its metadata (resolution, pose in `info.origin`, occupancy
 * thresholds). Held once per loaded file; one or more `ProjectMapLayer` instances draw from it, so
 * pose and threshold edits apply to every instance of the same map.
 */
export interface MapSource {
  id: string;
  name: string;
  info: MapLayerInfo | any;
  image_base64: string;
  width: number;
  height: number;
}

/** World-space rectangle in meters. `x`/`y` is the minimum corner (Y up); covers [x, x+width) × [y, y+height). */
export interface ClipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The part of a map instance that takes part in blending: the union of `rects`. */
export interface MapLayerClip {
  rects: ClipRect[];
}

/**
 * `overwrite` takes the layer's known cells and keeps the cells below where the layer is unknown;
 * `replace` takes every cell the layer has data for, unknown ones included. Pixels the layer has no
 * data for (transparent, outside its image or clip) never take part in blending in any mode.
 */
export type MapBlendMode = 'overwrite' | 'replace' | 'merge_obstacles' | 'merge_free';

/**
 * One use of a `MapSource` in the layer stack (stack order lives in `layerOrder`). Duplicating a map
 * adds another instance of the same source, each with its own clip, opacity and blend mode.
 */
export interface ProjectMapLayer {
  id: string;
  sourceId: string;
  name: string;
  visible: boolean;
  opacity: number;
  blend_mode: MapBlendMode;
  /** `null` uses the whole map. */
  clip: MapLayerClip | null;
  /**
   * Pose of this instance alone. `null` follows the source's `info.origin`, so the pose is shared with
   * every other instance of the map; a value unlinks it, so this instance can be nudged on its own.
   */
  origin_override: [number, number, number] | null;
}

/** A map instance joined with the pixel data and metadata of its source, ready for drawing and export. */
export type ResolvedMapLayer = ProjectMapLayer & Pick<MapSource, 'info' | 'image_base64' | 'width' | 'height'>;

/**
 * A folder in the layer tree. The tree (`rootLayerIds` plus every group's `children_ids`, top of the
 * stack first) is the single source of the stacking order; flattening it gives the compositing order.
 * A group only gathers layers: it never changes how they blend.
 */
export interface LayerGroup {
  id: string;
  name: string;
  /** Own flag only. A layer is shown when it and every group above it are visible. */
  visible: boolean;
  /** Ids of layers (map instances, custom layers) and groups directly inside, top first. */
  children_ids: string[];
  /**
   * What the group's contents have been moved by through the group's pose adjustment, as one rigid
   * transform around the world origin (turn by `yaw`, then shift by `x`, `y`). Absent when never moved.
   */
  pose_offset?: GroupPoseOffset;
}

/** A rigid transform around the world origin: a point `p` goes to `R(yaw)·p + (x, y)`. Meters and radians. */
export type GroupPoseOffset = Pose2D;

/**
 * A named snapshot of which layers are shown. Only on/off is stored: stack order, opacity and
 * blend mode stay with the layers. A layer with no entry (added after the set was saved) is
 * "undecided" and keeps its current visibility when the set is applied.
 */
export interface LayerVisibilitySet {
  id: string;
  name: string;
  /** Visible flag by layer id (map instances and custom layers alike). */
  visibility: Record<string, boolean>;
}

export type ExportRegion = {
  id: string;
  name: string;
  rect: { x: number; y: number; width: number; height: number };
  visible: boolean;
  layerVisibility?: Record<string, boolean>; // Deprecated
};

export interface OccupancySettings {
  defaultOccupiedThresh: number; // 0.0 ~ 1.0 (default 0.65)
  defaultFreeThresh: number; // 0.0 ~ 1.0 (default 0.25)
  defaultNegate: 0 | 1; // 0: normal, 1: inverted
}
