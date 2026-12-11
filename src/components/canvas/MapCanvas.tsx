import { useMeasureAltSnap } from './hooks/useMeasureAltSnap';
import { memo, useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Application, extend, useApplication } from '@pixi/react';
import {
  Container,
  CullerPlugin,
  extensions,
  Sprite,
  Graphics,
  Texture,
  Text,
  TextStyle,
  type FederatedPointerEvent,
} from 'pixi.js';
import type { ClipHandle } from '../../utils/mapClip';
import { useAppStore } from '../../stores/appStore';
import { wholeGroupSelected } from '../../utils/waypointGroupTransform';
import { useResolvedMapLayers } from '../../hooks/useResolvedMapLayers';
import { v4 as uuidv4 } from 'uuid';
import { AttributeCardOffset, ManualCustomLayer, EditObject, WaypointNode } from '../../types/store';
import { GridLayer } from './layers/GridLayer';
import { PathLayer } from './layers/PathLayer';
import { FootprintLayer } from './layers/FootprintLayer';
import { WaypointLayer } from './layers/WaypointLayer';
import { PluginLayer } from './layers/PluginLayer';
import { SnappingGuideLayer } from './layers/SnappingGuideLayer';
import { ExportRegionLayer } from './layers/ExportRegionLayer';
import { MapEditToolOverlay } from './layers/MapEditLayer';
import { LayerStack } from './layers/LayerStack';
import { AnnotationLayer } from './layers/AnnotationLayer';
import { MeasureLayer } from './layers/MeasureLayer';
import { GeoTileLayer } from './layers/GeoTileLayer';
import { GeoAlignMarkerLayer } from './layers/GeoAlignMarkerLayer';
import { BasePoseMarkerLayer } from './layers/BasePoseMarkerLayer';
import { useHistoryGesture } from './hooks/useHistoryGesture';
import { useGeoMapAlign } from './hooks/useGeoMapAlign';
import { useMapClipEdit } from './hooks/useMapClipEdit';
import { useAttributeCardDrag } from './hooks/useAttributeCardDrag';
import { MapClipEditLayer } from './layers/MapClipEditLayer';
import { GeoAttribution } from '../ui/overlays/GeoAttribution';
import { getAnnotationCenter } from '../../stores/slices/measureSlice';
import { useSnapping } from './hooks/useSnapping';
import { useMapEditRect } from './hooks/useMapEditRect';
import { useMapEditCircle } from './hooks/useMapEditCircle';
import { useMapEditFreehand } from './hooks/useMapEditFreehand';
import { useMapEditLine } from './hooks/useMapEditLine';
import { useMapEditPolyline } from './hooks/useMapEditPolyline';
import { useAnnotationEdit } from './hooks/useAnnotationEdit';
import { useBlendedPreview } from './hooks/useBlendedPreview';
import { useCanvasTheme } from './hooks/useCanvasTheme';
import { isCornerHandle, resizeFreehandFromCorner, resizeRectFromCorner } from '../../utils/editObjectResize';
import { getPrecedingManualWaypoint, findNodeParentId, getFlattenedNodeIds } from '../../utils/treeUtils';
import {
  contentBounds,
  fitViewport,
  screenToWorld as viewportScreenToWorld,
  VIEWPORT_ORIGIN_OFFSET,
  zoomAt,
  type Viewport,
} from './utils/viewport';
import { createViewportStore } from './utils/viewportStore';
import { registerCanvasCapture } from './canvasCapture';
import { CanvasTickerPause } from './CanvasTickerPause';
import { useStableCallback } from '../../hooks/useStableCallback';
import { quaternionToYaw } from '../../utils/transformUtils';
import { CanvasContextMenu, CanvasContextMenuTarget } from './CanvasContextMenu';
import { getFallbackGridColors } from './utils/canvasTheme';
import { findNearestObjectCenter, hitTestRectHandles } from './utils/hitTest';
import { waypointCanvasSelectableTest, waypointDrawnTest } from '../../utils/waypointFlags';
import { CANVAS_ACCENT_COLOR } from './canvasConstants';

/** Screen distance within which the second press of a double-click adds no polyline vertex of its own. */
const POLYLINE_DOUBLE_CLICK_SLOP_PX = 4;
/** A waypoint this close to the pointer shows its card while only hovered cards are shown. */
const HOVER_RADIUS_PX = 20;
/** How long a hovered card stays after the pointer has left its waypoint and card. */
const HOVER_RELEASE_MS = 300;
/** Two clicks on the same attribute card this close together are a double-click. */
const DOUBLE_CLICK_MS = 400;

// Skips drawing what is off screen: cards, leader lines and number badges say how much room they take
// (`cullable`, `cullArea`), so a thousand cards cost little while most of them are out of view.
extensions.add(CullerPlugin);

extend({
  Container,
  Sprite,
  Graphics,
  Text,
});

/** Lets exports capture the canvas (see `canvasCapture.ts`). Must be rendered inside `<Application>`. */
function CanvasCaptureRegistration() {
  const { app } = useApplication();
  useEffect(
    () =>
      registerCanvasCapture(() => {
        app.renderer.render(app.stage);
        return app.canvas.toDataURL('image/png');
      }),
    [app],
  );
  return null;
}

/** Calls `run` in every commit of the PixiJS tree, after the display objects before it got their props. */
function AfterPixiCommit({ run }: { run: () => void }) {
  useLayoutEffect(run);
  return null;
}

function MapCanvasView() {
  const isPixiHandledRef = useRef(false);
  const lastWorldPosRef = useRef<{ x: number; y: number } | null>(null);

  const activeTool = useAppStore((state) => state.activeTool);
  const appMode = useAppStore((state) => state.appMode);
  const registerCanvasAbortHandler = useAppStore((state) => state.registerCanvasAbortHandler);
  const addNode = useAppStore((state) => state.addNode);
  const selectNodes = useAppStore((state) => state.selectNodes);
  // Waypoints and annotations are read from the store when an event needs them, not subscribed to: they change
  // on every pointer move of a drag, and the canvas would re-render as a whole each time.
  const updateNode = useAppStore((state) => state.updateNode);
  const updateNodes = useAppStore((state) => state.updateNodes);

  const showPaths = useAppStore((state) => state.showPaths);
  const showGrid = useAppStore((state) => state.showGrid);

  const shouldFitToMaps = useAppStore((state) => state.shouldFitToMaps);

  const activePluginId = useAppStore((state) => state.activePluginId);
  const triggerFitToMaps = useAppStore((state) => state.triggerFitToMaps);
  const plugins = useAppStore((state) => state.plugins);

  const activeInputIndex = useAppStore((state) => state.activeInputIndex);
  const activePipelineInputRef = useAppStore((state) => state.activePipelineInputRef);
  const setCursorPosition = useAppStore((state) => state.setCursorPosition);
  const setMapScale = useAppStore((state) => state.setMapScale);

  const mapLayers = useResolvedMapLayers();
  const enableSnapping = useAppStore((state) => state.enableSnapping);
  const isExportPreview = useAppStore((state) => state.isExportPreview);

  const isMapEditMode = useAppStore((state) => state.isMapEditMode);
  const mapEditSubTool = useAppStore((state) => state.mapEditSubTool);
  const selectedEditObjectId = useAppStore((state) => state.selectedEditObjectId);
  const setSelectedEditObjectId = useAppStore((state) => state.setSelectedEditObjectId);
  const updateEditObject = useAppStore((state) => state.updateEditObject);
  const commitMeasurePoint = useAppStore((state) => state.commitMeasurePoint);
  const setMeasureHoverPoint = useAppStore((state) => state.setMeasureHoverPoint);
  const resetMeasure = useAppStore((state) => state.resetMeasure);
  const syncMeasureFromSelection = useAppStore((state) => state.syncMeasureFromSelection);

  // Panning moves the world container directly instead of re-rendering the canvas on every
  // pointer move; only the subscribers of `viewportStore` (the geo tile layer) re-render.
  const positionRef = useRef({ x: 0, y: 0 });
  const worldContainerRef = useRef<Container | null>(null);
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const [viewportStore] = useState(() => createViewportStore({ scale: 1, position: { x: 0, y: 0 } }));
  const [canvasContextMenu, setCanvasContextMenu] = useState<{
    x: number;
    y: number;
    target: CanvasContextMenuTarget;
  } | null>(null);
  const lastContextMenuTime = useRef(0);

  const screenToWorld = useCallback(
    (screenX: number, screenY: number) =>
      viewportScreenToWorld(screenX, screenY, { scale, position: positionRef.current }),
    [scale],
  );

  /** World coordinates under a pointer / mouse event on the viewport. */
  const eventToWorld = (e: { clientX: number; clientY: number }) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  };

  const placeWorldContainer = useCallback(() => {
    const container = worldContainerRef.current;
    if (!container) return;
    container.x = positionRef.current.x + VIEWPORT_ORIGIN_OFFSET;
    container.y = positionRef.current.y + VIEWPORT_ORIGIN_OFFSET;
  }, []);

  const panTo = useCallback(
    (position: { x: number; y: number }) => {
      positionRef.current = position;
      placeWorldContainer();
      viewportStore.set({ scale: scaleRef.current, position });
    },
    [placeWorldContainer, viewportStore],
  );

  const panBy = (dx: number, dy: number) => {
    const { x, y } = positionRef.current;
    panTo({ x: x + dx, y: y + dy });
  };

  const applyViewport = useCallback(
    (viewport: Viewport) => {
      setMapScale(viewport.scale);
      if (viewport.scale === scaleRef.current) {
        panTo(viewport.position);
        return;
      }
      // A new scale re-renders the canvas, and the commit that applies it also moves the container
      // (`syncWorldContainer`), so the position and the scale never show up a frame apart.
      positionRef.current = viewport.position;
      scaleRef.current = viewport.scale;
      setScale(viewport.scale);
    },
    [setMapScale, panTo],
  );

  // Runs in every commit of the PixiJS tree (its own React root, which commits after this
  // component): the first mount and each new scale. The container then gets its position in the
  // same commit that gives it the scale, and the geo tile layer follows before the next frame.
  const syncWorldContainer = useCallback(() => {
    placeWorldContainer();
    viewportStore.set({ scale: scaleRef.current, position: positionRef.current });
  }, [placeWorldContainer, viewportStore]);

  const occupancySettings = useAppStore((state) => state.occupancySettings);
  const { shouldShowBlendedPreview, previewTexture, previewInfo, previewError } = useBlendedPreview();
  const { resolvedTheme, hasExplicitCustomSurface, canvasBackgroundColor } = useCanvasTheme();

  const interactionMode = useRef<
    | 'none'
    | 'pan_map'
    | 'drag_node'
    | 'set_yaw'
    | 'set_yaw_plugin'
    | 'draw_rect'
    | 'drag_rect_corner'
    | 'set_rect_rotation'
    | 'draw_export_region'
    | 'move_export_region'
    | 'resize_export_region'
    | 'drag_points_item'
    | 'set_yaw_points_item'
    | 'marquee_select'
    | 'geo_align_drag'
    | 'map_clip_drag'
    | 'drag_attribute_card'
  >('none');
  const lastMiddleClickTime = useRef<number>(0);
  const activeNodeId = useRef<string | null>(null);
  const movingNodesState = useRef<{
    activeId: string;
    startWorldPos: { x: number; y: number };
    initialTransforms: Record<
      string,
      { x: number; y: number; z?: number; qx: number; qy: number; qz: number; qw: number }
    >;
    /**
     * Set when the selection is a whole group or generator: the drag moves it as one body (reference pose,
     * generator inputs and other outputs of the same run included). `applied` is the shift done so far.
     */
    group?: { id: string; applied: { dx: number; dy: number } };
  } | null>(null);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const latestMousePos = useRef({ x: 0, y: 0 }); // Track screen mouse pos constantly
  const containerRef = useRef<HTMLDivElement>(null);
  const rectInputKey = useRef<string>(''); // The input ID being drawn (e.g. 'sweep_rect')
  const rectDragCorner = useRef<
    'min' | 'max' | 'topRight' | 'bottomLeft' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w'
  >('max');
  const pointsInputKey = useRef<string>('');
  const pointsItemIndex = useRef<number>(-1);
  const regionDragOffset = useRef({ x: 0, y: 0 });
  const justAbortedRef = useRef<boolean>(false);

  const [marqueeBox, setMarqueeBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const marqueeOrigin = useRef<{ x: number; y: number } | null>(null);

  const drawMarquee = useCallback(
    (g: Graphics) => {
      g.clear();
      if (!marqueeBox) return;
      const minX = Math.min(marqueeBox.x1, marqueeBox.x2);
      const maxX = Math.max(marqueeBox.x1, marqueeBox.x2);
      const minY = Math.min(marqueeBox.y1, marqueeBox.y2);
      const maxY = Math.max(marqueeBox.y1, marqueeBox.y2);
      const w = maxX - minX;
      const h = maxY - minY;

      g.fillStyle = { color: CANVAS_ACCENT_COLOR, alpha: 0.15 };
      g.strokeStyle = { width: 1.5 / scale, color: CANVAS_ACCENT_COLOR, alpha: 0.8 };
      g.rect(minX, minY, w, h);
      g.fill();
      g.stroke();
    },
    [marqueeBox, scale],
  );

  const { snapInput, snapState, setSnapState, applySnapping, useSnappingKeyboardEvents, getRenderableNodesList } =
    useSnapping({ scale, enableSnapping });
  useSnappingKeyboardEvents(interactionMode, activeNodeId);

  const abortRef = useRef<() => boolean>(() => false);
  const gesture = useHistoryGesture();
  const geoAlign = useGeoMapAlign();
  const mapClipEdit = useMapClipEdit();
  const cardDrag = useAttributeCardDrag();
  const { isAltPressed, snappedMeasureTarget, setSnappedMeasureTarget } = useMeasureAltSnap({
    lastWorldPosRef,
    scaleRef,
    abortRef,
  });

  const abort = useCallback((): boolean => {
    // Gestures that change the store run in a `useHistoryGesture`, an abort handler of its own that puts the
    // store back. The branches below only reset what the canvas tracks.
    // 1. Dragging node(s)
    if (interactionMode.current === 'drag_node' && movingNodesState.current) {
      movingNodesState.current = null;
      activeNodeId.current = null;
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 2. Setting yaw (of a waypoint just placed, which the abort removes again, or of an existing one)
    if (interactionMode.current === 'set_yaw' && activeNodeId.current) {
      activeNodeId.current = null;
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 3. Marquee selection: cancel marquee
    if (interactionMode.current === 'marquee_select') {
      interactionMode.current = 'none';
      setMarqueeBox(null);
      marqueeOrigin.current = null;
      justAbortedRef.current = true;
      return true;
    }
    // 4. Export region drawing / moving / resizing
    if (interactionMode.current === 'draw_export_region' && activeNodeId.current) {
      activeNodeId.current = null;
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    if (interactionMode.current === 'move_export_region' || interactionMode.current === 'resize_export_region') {
      regionDragOffset.current = { x: 0, y: 0 };
      rectDragCorner.current = 'max';
      activeNodeId.current = null;
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 5. Plugin parameter gestures
    if (
      interactionMode.current === 'draw_rect' ||
      interactionMode.current === 'drag_rect_corner' ||
      interactionMode.current === 'set_rect_rotation' ||
      interactionMode.current === 'drag_points_item' ||
      interactionMode.current === 'set_yaw_points_item' ||
      interactionMode.current === 'set_yaw_plugin'
    ) {
      interactionMode.current = 'none';
      activeNodeId.current = null;
      pointsInputKey.current = '';
      pointsItemIndex.current = -1;
      justAbortedRef.current = true;
      return true;
    }
    // 6. Annotation drawing
    if (interactionMode.current === ('draw_annotation' as any)) {
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 7. Annotation move / transform
    if (
      interactionMode.current === ('move_annotation' as any) ||
      interactionMode.current === ('transform_annotation' as any)
    ) {
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 8. Map edit draw / move / resize
    if (
      interactionMode.current === ('edit_map_draw_rect' as any) ||
      interactionMode.current === ('edit_map_draw_circle' as any) ||
      interactionMode.current === ('edit_map_freehand' as any) ||
      interactionMode.current === ('edit_map_draw_line' as any) ||
      interactionMode.current === ('edit_map_move_object' as any) ||
      interactionMode.current === ('edit_map_resize_object' as any) ||
      interactionMode.current === ('edit_map_set_rect_rotation' as any)
    ) {
      movingEditObject.current = null;
      resizingEditObject.current = null;
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 9. Pan map
    if (interactionMode.current === 'pan_map') {
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 9b. Geo base map alignment drag
    if (interactionMode.current === 'geo_align_drag') {
      geoAlign.abort();
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 9c. Map use-area drag
    if (interactionMode.current === 'map_clip_drag') {
      mapClipEdit.abort();
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 9d. Attribute card drag
    if (interactionMode.current === 'drag_attribute_card') {
      cardDrag.abort();
      interactionMode.current = 'none';
      justAbortedRef.current = true;
      return true;
    }
    // 10. Measure tool transient point abort
    if (activeTool === 'measure') {
      const state = useAppStore.getState();
      if (state.measureStartPoint && !state.measureEndPoint) {
        resetMeasure();
        justAbortedRef.current = true;
        return true;
      }
    }
    return false;
  }, [activeTool, resetMeasure, geoAlign, mapClipEdit, cardDrag]);

  abortRef.current = abort;

  useEffect(() => {
    return registerCanvasAbortHandler(abort);
  }, [registerCanvasAbortHandler, abort]);

  useEffect(() => {
    if (activeTool === 'measure') {
      syncMeasureFromSelection();
    } else {
      setSnappedMeasureTarget(null);
    }
  }, [activeTool, syncMeasureFromSelection]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const preventContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    el.addEventListener('contextmenu', preventContextMenu, true);
    return () => {
      el.removeEventListener('contextmenu', preventContextMenu, true);
    };
  }, []);

  // Map Edit hooks
  const {
    rectPreview,
    handleRectDrawStart,
    handleRectDrawMove,
    handleRectDrawEnd,
    handleRotateStart,
    handleRotateMove,
    handleRotateEnd,
  } = useMapEditRect();

  const { circlePreview, handleCircleDrawStart, handleCircleDrawMove, handleCircleDrawEnd } = useMapEditCircle();

  const {
    freehandPreview,
    brushPreviewPos,
    brushRadiusWorld,
    setBrushPreviewPos,
    handleFreehandDrawStart,
    handleFreehandDrawMove,
    handleFreehandDrawEnd,
  } = useMapEditFreehand();

  const { linePreview, handleLineDrawStart, handleLineDrawMove, handleLineDrawEnd } = useMapEditLine();
  const { polylinePreview, isPolylineDrawing, addPolylinePoint, movePolylineCursor, finishPolyline } =
    useMapEditPolyline();

  // Annotation Edit hooks & state
  const isAnnotationEditMode = useAppStore((state) => state.isAnnotationEditMode);
  const activeAnnotationSubTool = useAppStore((state) => state.activeAnnotationSubTool);
  const selectAnnotationObjects = useAppStore((state) => state.selectAnnotationObjects);
  const clearAnnotationSelection = useAppStore((state) => state.clearAnnotationSelection);

  const {
    annotationPreview,
    handleAnnotationDrawStart,
    handleAnnotationDrawMove,
    handleAnnotationDrawEnd,
    handleStartMoveAnnotation,
    handleMoveAnnotationMove,
    handleMoveAnnotationEnd,
    handleStartTransformAnnotation,
    handleTransformAnnotationMove,
    handleTransformAnnotationEnd,
  } = useAnnotationEdit();

  const handleAnnotationPointerDown = useStableCallback((e: import('pixi.js').FederatedPointerEvent, id: string) => {
    if (useAppStore.getState().isMapEditMode) return;
    if (e.button === 2) return;
    if (activeTool === 'measure') {
      const isAlt = (e.nativeEvent as any)?.altKey;
      if (isAlt) {
        isPixiHandledRef.current = true;
        if (e.nativeEvent && typeof (e.nativeEvent as any).stopPropagation === 'function') {
          (e.nativeEvent as any).stopPropagation();
        }
        e.stopPropagation();
        const annot = useAppStore.getState().annotationObjects[id];
        if (annot) {
          const center = getAnnotationCenter(annot);
          commitMeasurePoint({
            x: center.x,
            y: center.y,
            objectId: id,
            objectName: annot.name || id,
            objectType: 'annotation',
          });
        }
        return;
      }
      // When Alt is not pressed, do not capture so the canvas pointer down records the exact clicked location
      return;
    }
    e.stopPropagation();
    selectAnnotationObjects([id], (e.nativeEvent as any)?.shiftKey || (e.nativeEvent as any)?.metaKey);
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect && e.nativeEvent instanceof PointerEvent) {
      const mouseX = e.nativeEvent.clientX - rect.left;
      const mouseY = e.nativeEvent.clientY - rect.top;
      const worldPos = screenToWorld(mouseX, mouseY);
      handleStartMoveAnnotation(id, worldPos);
      interactionMode.current = 'move_annotation' as any;
      containerRef.current?.setPointerCapture(e.nativeEvent.pointerId);
    }
  });

  const handleAnnotationContextMenu = useStableCallback((e: import('pixi.js').FederatedPointerEvent, id: string) => {
    if (useAppStore.getState().isMapEditMode) return;
    e.stopPropagation();
    (e.nativeEvent as Event)?.stopPropagation?.();

    const now = Date.now();
    if (now - lastContextMenuTime.current < 100) return;
    lastContextMenuTime.current = now;

    const currentSelected = useAppStore.getState().selectedAnnotationIds;
    if (!currentSelected.includes(id)) {
      selectAnnotationObjects([id]);
    }

    const objects = useAppStore.getState().annotationObjects;
    const groups = useAppStore.getState().annotationGroups;
    const targetObj = objects[id];
    const parentId = targetObj?.group_id ?? null;
    const parentGroup = parentId ? groups[parentId] : null;

    let clientX = (e.nativeEvent as MouseEvent)?.clientX ?? e.clientX;
    let clientY = (e.nativeEvent as MouseEvent)?.clientY ?? e.clientY;
    if ((clientX === undefined || clientY === undefined || (clientX === 0 && clientY === 0)) && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      clientX = rect.left + (e.global?.x ?? 0);
      clientY = rect.top + (e.global?.y ?? 0);
    }

    setCanvasContextMenu({
      x: clientX ?? 0,
      y: clientY ?? 0,
      target: {
        type: 'annotation',
        id,
        name: targetObj?.name || undefined,
        parentContainerId: parentId,
        parentContainerKind: parentGroup ? 'group' : null,
        parentContainerName: parentGroup?.name || 'Group',
      },
    });
  });

  const handleNodeContextMenu = useStableCallback((e: import('pixi.js').FederatedPointerEvent, nodeId: string) => {
    if (isMapEditMode) return;
    e.stopPropagation();
    (e.nativeEvent as Event)?.stopPropagation?.();

    const now = Date.now();
    if (now - lastContextMenuTime.current < 100) return;
    lastContextMenuTime.current = now;

    const currentSelected = useAppStore.getState().selectedNodeIds;
    if (!currentSelected.includes(nodeId)) {
      selectNodes([nodeId]);
    }

    const allNodes = useAppStore.getState().nodes;
    const targetNode = allNodes[nodeId];
    const rootIds = useAppStore.getState().rootNodeIds;
    const parentId = findNodeParentId(nodeId, rootIds, allNodes);
    const parentNode = parentId ? allNodes[parentId] : null;

    let parentContainerKind: 'generator' | 'group' | null = null;
    if (parentNode) {
      parentContainerKind = parentNode.type === 'generator' ? 'generator' : 'group';
    }

    let clientX = (e.nativeEvent as MouseEvent)?.clientX ?? e.clientX;
    let clientY = (e.nativeEvent as MouseEvent)?.clientY ?? e.clientY;
    if ((clientX === undefined || clientY === undefined || (clientX === 0 && clientY === 0)) && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      clientX = rect.left + (e.global?.x ?? 0);
      clientY = rect.top + (e.global?.y ?? 0);
    }

    setCanvasContextMenu({
      x: clientX ?? 0,
      y: clientY ?? 0,
      target: {
        type: 'node',
        id: nodeId,
        name: targetNode?.name || undefined,
        parentContainerId: parentId,
        parentContainerKind,
        parentContainerName: parentNode?.name || (parentContainerKind === 'generator' ? 'Generator' : 'Group'),
      },
    });
  });

  const handleAnnotationHandlePointerDown = useStableCallback(
    (e: import('pixi.js').FederatedPointerEvent, id: string, handleType: string) => {
      if (useAppStore.getState().isMapEditMode) return;
      e.stopPropagation();
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect && e.nativeEvent instanceof PointerEvent) {
        const mouseX = e.nativeEvent.clientX - rect.left;
        const mouseY = e.nativeEvent.clientY - rect.top;
        const worldPos = screenToWorld(mouseX, mouseY);
        handleStartTransformAnnotation(id, handleType, worldPos);
        interactionMode.current = 'transform_annotation' as any;
        containerRef.current?.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  const movingEditObject = useRef<{
    layerId: string;
    objId: string;
    startWorldPos: { x: number; y: number };
    initialCenterOrPoints: any;
  } | null>(null);

  const resizingEditObject = useRef<{
    layerId: string;
    objId: string;
    handle: string;
    initialObject: EditObject;
    startWorldPos: { x: number; y: number };
  } | null>(null);

  /** Only the layer being edited reacts to the pointer; shapes on other hand-drawn layers are left alone. */
  const isEditTargetLayer = (layerId: string) => {
    const { isMapEditMode, activeCustomLayerId } = useAppStore.getState();
    return isMapEditMode && layerId === activeCustomLayerId;
  };

  const handleEditObjectPointerDown = useStableCallback(
    (e: import('pixi.js').FederatedPointerEvent, layerId: string, objId: string) => {
      if (!isEditTargetLayer(layerId)) return;
      e.stopPropagation();
      setSelectedEditObjectId(objId);

      const targetLayer = useAppStore.getState().customLayers.find((l) => l.id === layerId && l.type === 'manual') as
        ManualCustomLayer | undefined;
      const targetObj = targetLayer?.editObjects.find((o) => o.id === objId);
      if (!targetObj) return;

      const screenX = e.nativeEvent.clientX;
      const screenY = e.nativeEvent.clientY;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const worldPos = screenToWorld(screenX - rect.left, screenY - rect.top);

      movingEditObject.current = {
        layerId,
        objId,
        startWorldPos: worldPos,
        initialCenterOrPoints: structuredClone(
          targetObj.type === 'freehand' || targetObj.type === 'polyline'
            ? targetObj.points
            : targetObj.type === 'line'
              ? { x1: targetObj.x1, y1: targetObj.y1, x2: targetObj.x2, y2: targetObj.y2 }
              : { cx: targetObj.cx, cy: targetObj.cy },
        ),
      };

      interactionMode.current = 'edit_map_move_object' as any;
      gesture.begin();
      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  const handleEditObjectHandlePointerDown = useStableCallback(
    (e: import('pixi.js').FederatedPointerEvent, layerId: string, objId: string) => {
      if (!isEditTargetLayer(layerId)) return;
      e.stopPropagation();
      const targetLayer = useAppStore.getState().customLayers.find((l) => l.id === layerId && l.type === 'manual') as
        ManualCustomLayer | undefined;
      const targetObj = targetLayer?.editObjects.find((o) => o.id === objId);
      if (!targetObj || targetObj.type !== 'rect') return;

      handleRotateStart(layerId, objId, { cx: targetObj.cx, cy: targetObj.cy });
      interactionMode.current = 'edit_map_set_rect_rotation' as any;
      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  const handleEditObjectResizeHandlePointerDown = useStableCallback(
    (e: import('pixi.js').FederatedPointerEvent, layerId: string, objId: string, handle: string) => {
      if (!isEditTargetLayer(layerId)) return;
      e.stopPropagation();
      const targetLayer = useAppStore.getState().customLayers.find((l) => l.id === layerId && l.type === 'manual') as
        ManualCustomLayer | undefined;
      const targetObj = targetLayer?.editObjects.find((o) => o.id === objId);
      if (!targetObj) return;

      const screenX = e.nativeEvent.clientX;
      const screenY = e.nativeEvent.clientY;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const worldPos = screenToWorld(screenX - rect.left, screenY - rect.top);

      resizingEditObject.current = {
        layerId,
        objId,
        handle,
        initialObject: structuredClone(targetObj),
        startWorldPos: worldPos,
      };

      interactionMode.current = 'edit_map_resize_object' as any;
      gesture.begin();
      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  // Fallback grid texture if no maps are loaded
  const fallbackTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const { bg, grid, text } = getFallbackGridColors(resolvedTheme, hasExplicitCustomSurface);

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1000, 1000);
      ctx.strokeStyle = grid;
      for (let i = 0; i < 100; i += 50) {
        ctx.beginPath();
        ctx.moveTo(i * 10, 0);
        ctx.lineTo(i * 10, 1000);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * 10);
        ctx.lineTo(1000, i * 10);
        ctx.stroke();
      }
      ctx.fillStyle = text;
      ctx.font = '24px Arial';
      ctx.fillText('No Map Loaded. Use Load Map button.', 50, 50);
    }
    return Texture.from(canvas);
  }, [resolvedTheme, hasExplicitCustomSurface]);

  const fitToMaps = useCallback(() => {
    if (!containerRef.current) return;
    // Read the latest waypoints at call time so waypoints added after the maps are framed too.
    const { nodes: currentNodes, rootNodeIds: currentRoots } = useAppStore.getState();
    const waypointPositions = getFlattenedNodeIds(currentRoots, currentNodes)
      .map((id) => currentNodes[id]?.transform)
      .filter((t): t is NonNullable<typeof t> => !!t);

    const bounds = contentBounds(mapLayers, waypointPositions);
    if (!bounds) return;

    const rect = containerRef.current.getBoundingClientRect();
    const viewport = fitViewport(bounds, rect.width || window.innerWidth, rect.height || window.innerHeight);
    if (viewport) applyViewport(viewport);
  }, [mapLayers, applyViewport]);

  const prevMapCount = useRef(0);
  useEffect(() => {
    if (prevMapCount.current === 0 && mapLayers.length > 0) {
      // Small delay to ensure container has dimensions
      setTimeout(fitToMaps, 50);
    }
    prevMapCount.current = mapLayers.length;
  }, [mapLayers.length, fitToMaps]);

  // `fitToMaps` is rebuilt whenever a layer changes (e.g. while its pose is adjusted), so remember
  // which request was served: only a new request may move the view.
  const handledFitRequest = useRef(0);
  useEffect(() => {
    if (shouldFitToMaps > handledFitRequest.current) {
      handledFitRequest.current = shouldFitToMaps;
      fitToMaps();
    }
  }, [shouldFitToMaps, fitToMaps]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;

    if (isPixiHandledRef.current) {
      isPixiHandledRef.current = false;
      return;
    }

    // Geo base map alignment: left drag moves the map, Shift+left drag rotates it about its origin
    if (appMode?.mode === 'geo_map_align') {
      if (e.button === 1) {
        interactionMode.current = 'pan_map';
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (e.button === 0 && interactionMode.current === 'none') {
        geoAlign.start(eventToWorld(e), e.shiftKey);
        interactionMode.current = 'geo_align_drag';
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    // Map use area: a drag on the empty canvas draws a new area (Shift adds it to the existing ones)
    if (appMode?.mode === 'map_clip_edit') {
      if (e.button === 1) {
        interactionMode.current = 'pan_map';
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (e.button === 0 && interactionMode.current === 'none') {
        mapClipEdit.startDraw(appMode.layerId, eventToWorld(e), e.shiftKey);
        interactionMode.current = 'map_clip_drag';
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    if (isMapEditMode) {
      if (e.button === 1) {
        // Middle click = Pan map
        interactionMode.current = 'pan_map';
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        // A polyline being drawn is a gesture spanning many clicks, and losing a pointer capture aborts the
        // canvas gestures: panning in the middle of one must not capture the pointer.
        if (!isPolylineDrawing) e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button === 0 && interactionMode.current === 'none') {
        if (mapEditSubTool === 'select') {
          // Nothing picked under the pointer: let go of the selected shape and pan.
          setSelectedEditObjectId(null);
          interactionMode.current = 'pan_map';
          lastMousePos.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        const worldPos = eventToWorld(e);

        if (mapEditSubTool === 'polyline') {
          // Each click adds a vertex (a double-click finishes, see onDoubleClick). The pointer is not captured:
          // the polyline spans many clicks, and losing a capture would abort it.
          addPolylinePoint(worldPos, POLYLINE_DOUBLE_CLICK_SLOP_PX / scaleRef.current);
          return;
        }
        if (mapEditSubTool === 'rect') {
          handleRectDrawStart(worldPos);
          interactionMode.current = 'edit_map_draw_rect' as any;
        } else if (mapEditSubTool === 'circle') {
          handleCircleDrawStart(worldPos);
          interactionMode.current = 'edit_map_draw_circle' as any;
        } else if (mapEditSubTool === 'freehand') {
          handleFreehandDrawStart(worldPos);
          interactionMode.current = 'edit_map_freehand' as any;
        } else if (mapEditSubTool === 'line') {
          handleLineDrawStart(worldPos);
          interactionMode.current = 'edit_map_draw_line' as any;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      return;
    }

    if (isAnnotationEditMode) {
      if (e.button === 1) {
        interactionMode.current = 'pan_map';
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button === 0 && interactionMode.current === 'none') {
        const worldPos = eventToWorld(e);

        if (activeAnnotationSubTool !== 'select') {
          handleAnnotationDrawStart(worldPos);
          interactionMode.current = 'draw_annotation' as any;
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        } else {
          interactionMode.current = 'pan_map';
          lastMousePos.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
          clearAnnotationSelection();
          return;
        }
      }
      return;
    }

    // Left click + (Select Tool OR Add Generator Tool) -> Check rectangle handle hits FIRST (before pan_map or point generation)
    if (e.button === 0 && (activeTool === 'select' || activeTool === 'add_generator')) {
      const hit = hitTestRectHandles(useAppStore.getState().pluginInteractionData, eventToWorld(e), scale);
      if (hit) {
        rectInputKey.current = hit.key;
        if (hit.handle === 'corner') {
          rectDragCorner.current = hit.corner;
          interactionMode.current = 'drag_rect_corner';
        } else {
          interactionMode.current = 'set_rect_rotation';
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Double click on middle button (wheel) -> Fit to Maps
    if (e.button === 1) {
      const now = Date.now();
      if (now - lastMiddleClickTime.current < 300) {
        triggerFitToMaps();
        lastMiddleClickTime.current = 0;
        return;
      }
      lastMiddleClickTime.current = now;
    }

    // Shift + Left Click on canvas background -> Start marquee selection
    if (
      e.button === 0 &&
      e.shiftKey &&
      (activeTool === 'select' || appMode?.mode === 'select') &&
      interactionMode.current === 'none'
    ) {
      const worldPos = eventToWorld(e);

      marqueeOrigin.current = worldPos;
      setMarqueeBox({ x1: worldPos.x, y1: worldPos.y, x2: worldPos.x, y2: worldPos.y });
      interactionMode.current = 'marquee_select';
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Middle click or (Left click + Select Mode + Not hovering over node) -> Pan Map
    if (e.button === 1 || (e.button === 0 && activeTool === 'select' && interactionMode.current === 'none')) {
      interactionMode.current = 'pan_map';
      lastMousePos.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // Left click + Add Point Tool -> Create Node and start setting Yaw
    else if (e.button === 0 && activeTool === 'add_point') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const id = uuidv4();
      gesture.begin();
      addNode(
        {
          id,
          type: 'manual',
          transform: { x: worldX, y: worldY, qx: 0, qy: 0, qz: 0, qw: 1 },
          options: {},
        },
        undefined,
        { skipRecalculate: true },
      );
      selectNodes([id]);

      interactionMode.current = 'set_yaw';
      activeNodeId.current = id;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // Left click + Measure Tool -> Commit measure point (with Alt snap support)
    else if (e.button === 0 && activeTool === 'measure') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      if (e.altKey || isAltPressed) {
        const state = useAppStore.getState();
        const nearest = findNearestObjectCenter(
          worldX,
          worldY,
          state.nodes,
          state.annotationObjects || {},
          scale,
          state.annotationGroups || {},
          waypointDrawnTest(state),
        );
        if (nearest) {
          commitMeasurePoint(nearest);
          return;
        }
      }

      commitMeasurePoint({
        x: worldX,
        y: worldY,
        objectType: 'point',
      });
    }
    // Left click + Add Export Region Tool
    else if (e.button === 0 && activeTool === 'add_export_region' && interactionMode.current === 'none') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const id = uuidv4();

      // Default select all visible map layers
      const layerVisibility: Record<string, boolean> = {};
      useAppStore.getState().mapLayers.forEach((layer) => {
        if (layer.visible) {
          layerVisibility[layer.id] = true;
        }
      });

      gesture.begin();
      useAppStore.getState().addExportRegion({
        id,
        name: `Region ${useAppStore.getState().exportRegions.length + 1}`,
        rect: { x: worldX, y: worldY, width: 0, height: 0 },
        visible: true,
        layerVisibility,
      });

      interactionMode.current = 'draw_export_region';
      activeNodeId.current = id; // Store the ID we're currently drawing
      // We will need to store origin to compute proper width/height. We can use pluginInteractionData temporarily or another ref.
      useAppStore.getState().updatePluginInteractionData('__export_region_origin', { x: worldX, y: worldY });
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // Click (Left or Right) + Add Generator Tool -> Define interaction input based on active plugin type
    else if ((e.button === 0 || e.button === 2) && activeTool === 'add_generator') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const activePlugin = activePluginId ? plugins[activePluginId] : null;
      let allInputs = activePlugin?.manifest?.inputs || [];
      if (activePlugin?.manifest?.type === 'pipeline' && activePlugin.manifest?.pipeline?.steps) {
        const pipelineInputs: any[] = [];
        for (const step of activePlugin.manifest.pipeline.steps) {
          const sp = plugins[step.plugin_id];
          if (sp?.manifest?.inputs) {
            for (const inp of sp.manifest.inputs) {
              const k = inp.name || inp.id;
              const isBound =
                step.bindings && (step.bindings[k] !== undefined || step.bindings[`inputs.${k}`] !== undefined);
              if (!isBound) {
                pipelineInputs.push(inp);
              }
            }
          }
        }
        allInputs = pipelineInputs;
      }
      // Rectangle handles were already hit-tested above for left clicks.
      const hitRadius = 12 / scale;

      // Check ALL existing points in pluginInteractionData for point hits (Move on Left, Remove on Right)
      for (const inp of allInputs) {
        if (inp.type !== 'points' && inp.type !== 'point_list') continue;
        const pKey = inp.name || inp.id;
        if (!pKey) continue;
        const rawList = useAppStore.getState().pluginInteractionData[pKey];
        if (!Array.isArray(rawList)) continue;

        for (let i = 0; i < rawList.length; i++) {
          const pt = rawList[i];
          if (!pt || typeof pt.x !== 'number' || typeof pt.y !== 'number') continue;
          const dx = worldX - pt.x;
          const dy = worldY - pt.y;
          if (Math.sqrt(dx * dx + dy * dy) < hitRadius) {
            if (e.button === 2) {
              // Right click -> Remove this point
              e.preventDefault();
              const next = rawList.filter((_, idx) => idx !== i);
              useAppStore.getState().updatePluginInteractionData(pKey, next);
              return;
            } else if (e.button === 0) {
              // Left click -> Drag this point
              pointsInputKey.current = pKey;
              pointsItemIndex.current = i;
              interactionMode.current = 'drag_points_item';
              e.currentTarget.setPointerCapture(e.pointerId);
              return;
            }
          }
        }
      }

      if (e.button === 2) {
        // Right click not on any point: do nothing
        return;
      }

      // THEN: Process the current activeInputIndex input for new interactions (Left click only)
      let currentInput = allInputs[activeInputIndex];
      if (activePlugin?.manifest?.type === 'pipeline') {
        const recipeSteps = activePlugin.manifest?.pipeline?.steps || [];
        if (activePipelineInputRef) {
          const step = recipeSteps.find((s) => s.step_id === activePipelineInputRef.stepId);
          const stepPlugin = step ? plugins[step.plugin_id] : null;
          const matching = stepPlugin?.manifest?.inputs?.find(
            (i) => (i.name || i.id) === activePipelineInputRef.inputId,
          );
          if (matching) {
            currentInput = matching;
          }
        } else {
          // Fallback: search across pipeline steps for the first unbound input
          for (const step of recipeSteps) {
            const stepPlugin = plugins[step.plugin_id];
            for (const inp of stepPlugin?.manifest?.inputs || []) {
              const k = inp.name || inp.id;
              if (!step.bindings || !Object.keys(step.bindings).some((b) => b === k || b === `inputs.${k}`)) {
                currentInput = inp;
                useAppStore.getState().setActivePipelineInputRef({ stepId: step.step_id, inputId: k });
                break;
              }
            }
            if (currentInput) break;
          }
        }
      }

      if (activePlugin?.manifest?.type === 'pipeline' && !currentInput) {
        return;
      }

      const inputKey = currentInput?.name || currentInput?.id || 'start_point';
      const inputType = currentInput?.type || 'point';

      if (inputType === 'rectangle') {
        // Draw a new rectangle (store the initial click as 'origin' temporarily)
        rectInputKey.current = inputKey;
        useAppStore.getState().updatePluginInteractionData(inputKey, {
          origin: { x: worldX, y: worldY },
          center: { x: worldX, y: worldY },
          width: 0,
          height: 0,
          yaw: 0,
        });
        interactionMode.current = 'draw_rect';
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (inputType === 'points' || inputType === 'point_list') {
        // Add a new point to the points list
        const rawList = useAppStore.getState().pluginInteractionData[inputKey];
        const currentList = Array.isArray(rawList) ? [...rawList] : [];
        const maxPoints = currentInput.max_points ?? 50;

        if (currentList.length < maxPoints) {
          const newPoint = {
            id: uuidv4(),
            x: worldX,
            y: worldY,
            qx: 0,
            qy: 0,
            qz: 0,
            qw: 1,
          };
          currentList.push(newPoint);
          useAppStore.getState().updatePluginInteractionData(inputKey, currentList);

          pointsInputKey.current = inputKey;
          pointsItemIndex.current = currentList.length - 1;
          interactionMode.current = currentInput.allow_yaw ? 'set_yaw_points_item' : 'drag_points_item';
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      } else {
        // Single Point input (existing behavior)
        useAppStore.getState().updatePluginInteractionData(inputKey, {
          x: worldX,
          y: worldY,
          qx: 0,
          qy: 0,
          qz: 0,
          qw: 1,
        });
        interactionMode.current = 'set_yaw_plugin';
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;

    // Track cursor position globally
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    latestMousePos.current = { x: mouseX, y: mouseY };
    let { x: worldX, y: worldY } = screenToWorld(mouseX, mouseY);

    // Snapping logic
    const list = getRenderableNodesList();
    let currentLockedId = snapState.lockedWaypointId;

    if (activeTool === 'add_point' && !currentLockedId && interactionMode.current === 'none') {
      const { rootNodeIds, nodes, insertionTarget } = useAppStore.getState();
      const precedingNode = getPrecedingManualWaypoint(rootNodeIds, nodes, insertionTarget);
      if (precedingNode) currentLockedId = precedingNode.id;
    }

    const hoverRadius = 30 / scale;
    let closestId = currentLockedId;
    let minDist = Infinity;

    for (const item of list) {
      if (!item.node.transform) continue;
      if (interactionMode.current === 'drag_node' && item.id === activeNodeId.current) continue;
      const dist = Math.hypot(item.node.transform.x - worldX, item.node.transform.y - worldY);
      if (dist < hoverRadius && dist < minDist) {
        minDist = dist;
        closestId = item.id;
      }
    }

    if (closestId !== currentLockedId) {
      currentLockedId = closestId;
    }

    const lockedNode = currentLockedId ? list.find((r) => r.id === currentLockedId)?.node : null;
    const prev = lockedNode?.transform || null;

    if (activeTool === 'add_point' && interactionMode.current === 'none') {
      const snapped = applySnapping(worldX, worldY, prev, currentLockedId);
      worldX = snapped.x;
      worldY = snapped.y;
    } else if (interactionMode.current === 'drag_node') {
      const snapped = applySnapping(worldX, worldY, prev, currentLockedId);
      worldX = snapped.x;
      worldY = snapped.y;
    } else {
      if (snapState.isSnapped) {
        setSnapState((prev) => ({ ...prev, isSnapped: false, axis: null, origin: null, snappedWorldPos: null }));
      }
    }

    setCursorPosition({ x: worldX, y: worldY });
    lastWorldPosRef.current = { x: worldX, y: worldY };
    trackHoveredWaypoint(worldX, worldY);

    if (interactionMode.current === 'geo_align_drag') {
      geoAlign.update({ x: worldX, y: worldY });
      return;
    }

    if (interactionMode.current === 'map_clip_drag') {
      mapClipEdit.update({ x: worldX, y: worldY });
      return;
    }

    if (interactionMode.current === 'drag_attribute_card') {
      cardDrag.update({ x: e.clientX, y: e.clientY });
      return;
    }

    if (activeTool === 'measure') {
      const state = useAppStore.getState();
      const isAlt = e.altKey || isAltPressed;
      const nearest = isAlt
        ? findNearestObjectCenter(
            worldX,
            worldY,
            state.nodes,
            state.annotationObjects || {},
            scale,
            state.annotationGroups || {},
            waypointDrawnTest(state),
          )
        : null;
      setSnappedMeasureTarget(nearest ? { x: nearest.x, y: nearest.y, objectName: nearest.objectName } : null);

      if (state.measureStartPoint && !state.measureEndPoint) {
        if (nearest) {
          setMeasureHoverPoint({ x: nearest.x, y: nearest.y });
        } else {
          setMeasureHoverPoint({ x: worldX, y: worldY });
        }
      }
    }

    if (isMapEditMode) {
      setBrushPreviewPos({ x: worldX, y: worldY });
      movePolylineCursor({ x: worldX, y: worldY });
      if (interactionMode.current === 'pan_map') {
        // A pan without pointer capture (while a polyline is drawn) never sees a button let go outside the
        // canvas: the first move with no button down ends it.
        if (e.buttons === 0) {
          interactionMode.current = 'none';
          return;
        }
        const dx = e.clientX - lastMousePos.current.x;
        const dy = e.clientY - lastMousePos.current.y;
        panBy(dx, dy);
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        return;
      }
      if (interactionMode.current === ('edit_map_draw_rect' as any)) {
        handleRectDrawMove({ x: worldX, y: worldY });
        return;
      }
      if (interactionMode.current === ('edit_map_set_rect_rotation' as any)) {
        handleRotateMove({ x: worldX, y: worldY });
        return;
      }
      if (interactionMode.current === ('edit_map_draw_circle' as any)) {
        handleCircleDrawMove({ x: worldX, y: worldY });
        return;
      }
      if (interactionMode.current === ('edit_map_freehand' as any)) {
        handleFreehandDrawMove({ x: worldX, y: worldY });
        return;
      }
      if (interactionMode.current === ('edit_map_draw_line' as any)) {
        handleLineDrawMove({ x: worldX, y: worldY });
        return;
      }
      if (interactionMode.current === ('edit_map_move_object' as any) && movingEditObject.current) {
        const { layerId, objId, startWorldPos, initialCenterOrPoints } = movingEditObject.current;
        const dx = worldX - startWorldPos.x;
        const dy = worldY - startWorldPos.y;

        if (Array.isArray(initialCenterOrPoints)) {
          const newPoints = initialCenterOrPoints.map((p: any) => ({ x: p.x + dx, y: p.y + dy }));
          updateEditObject(layerId, objId, { points: newPoints });
        } else if ('x1' in initialCenterOrPoints) {
          updateEditObject(layerId, objId, {
            x1: initialCenterOrPoints.x1 + dx,
            y1: initialCenterOrPoints.y1 + dy,
            x2: initialCenterOrPoints.x2 + dx,
            y2: initialCenterOrPoints.y2 + dy,
          });
        } else {
          updateEditObject(layerId, objId, {
            cx: initialCenterOrPoints.cx + dx,
            cy: initialCenterOrPoints.cy + dy,
          });
        }
        return;
      }
      if (interactionMode.current === ('edit_map_resize_object' as any) && resizingEditObject.current) {
        const { layerId, objId, handle, initialObject, startWorldPos } = resizingEditObject.current;
        const curWorldPos = { x: worldX, y: worldY };

        if (initialObject.type === 'rect') {
          if (isCornerHandle(handle)) {
            updateEditObject(layerId, objId, resizeRectFromCorner(initialObject, handle, curWorldPos));
          }
        } else if (initialObject.type === 'circle') {
          const dx = curWorldPos.x - initialObject.cx;
          const dy = curWorldPos.y - initialObject.cy;
          const newRadius = Math.max(0.05, Math.hypot(dx, dy));

          updateEditObject(layerId, objId, {
            radius: newRadius,
          });
        } else if (initialObject.type === 'line') {
          if (handle === 'start') {
            updateEditObject(layerId, objId, {
              x1: curWorldPos.x,
              y1: curWorldPos.y,
            });
          } else if (handle === 'end') {
            updateEditObject(layerId, objId, {
              x2: curWorldPos.x,
              y2: curWorldPos.y,
            });
          } else if (handle === 'midpoint') {
            const dx = curWorldPos.x - startWorldPos.x;
            const dy = curWorldPos.y - startWorldPos.y;
            updateEditObject(layerId, objId, {
              x1: initialObject.x1 + dx,
              y1: initialObject.y1 + dy,
              x2: initialObject.x2 + dx,
              y2: initialObject.y2 + dy,
            });
          }
        } else if (initialObject.type === 'polyline') {
          // Handle `v<i>` is the i-th vertex.
          const index = Number(handle.slice(1));
          if (handle.startsWith('v') && Number.isInteger(index) && index < initialObject.points.length) {
            const points = initialObject.points.map((p, i) => (i === index ? curWorldPos : p));
            updateEditObject(layerId, objId, { points });
          }
        } else if (initialObject.type === 'freehand') {
          if (isCornerHandle(handle)) {
            updateEditObject(layerId, objId, {
              points: resizeFreehandFromCorner(initialObject, handle, curWorldPos),
            });
          }
        }
        return;
      }
      return;
    }

    if (interactionMode.current === ('draw_annotation' as any)) {
      const curWorldPos = eventToWorld(e);
      handleAnnotationDrawMove(curWorldPos);
      return;
    }
    if (interactionMode.current === ('move_annotation' as any)) {
      const curWorldPos = eventToWorld(e);
      handleMoveAnnotationMove(curWorldPos);
      return;
    }
    if (interactionMode.current === ('transform_annotation' as any)) {
      const curWorldPos = eventToWorld(e);
      handleTransformAnnotationMove(curWorldPos);
      return;
    }

    if (interactionMode.current === 'marquee_select' && marqueeOrigin.current) {
      setMarqueeBox({
        x1: marqueeOrigin.current.x,
        y1: marqueeOrigin.current.y,
        x2: worldX,
        y2: worldY,
      });
      return;
    }

    if (interactionMode.current === 'pan_map') {
      const dx = e.clientX - lastMousePos.current.x;
      const dy = e.clientY - lastMousePos.current.y;
      panBy(dx, dy);
      lastMousePos.current = { x: e.clientX, y: e.clientY };
    } else if (interactionMode.current === 'drag_node') {
      if (movingNodesState.current) {
        const { activeId, startWorldPos, initialTransforms, group } = movingNodesState.current;
        const activeInitial = initialTransforms[activeId];
        const dx = activeInitial ? worldX - activeInitial.x : worldX - startWorldPos.x;
        const dy = activeInitial ? worldY - activeInitial.y : worldY - startWorldPos.y;

        if (group) {
          // The path is recalculated when the drag ends.
          useAppStore
            .getState()
            .transformNodeGroup(
              group.id,
              { dx: dx - group.applied.dx, dy: dy - group.applied.dy, dyaw: 0, pivot: { x: 0, y: 0 } },
              { skipRecalculate: true },
            );
          group.applied = { dx, dy };
          return;
        }

        const updates: Record<string, Partial<WaypointNode>> = {};
        Object.entries(initialTransforms).forEach(([id, initTr]) => {
          updates[id] = {
            transform: {
              ...initTr,
              x: initTr.x + dx,
              y: initTr.y + dy,
            },
          };
        });

        updateNodes(updates, { skipRecalculate: true });
      } else if (activeNodeId.current) {
        const node = useAppStore.getState().nodes[activeNodeId.current];
        if (node) {
          updateNode(
            activeNodeId.current,
            {
              transform: {
                x: worldX,
                y: worldY,
                z: node.transform?.z,
                qx: node.transform?.qx || 0,
                qy: node.transform?.qy || 0,
                qz: node.transform?.qz || 0,
                qw: node.transform?.qw ?? 1,
              },
            },
            { skipRecalculate: true },
          );
        }
      }
    } else if (interactionMode.current === 'set_yaw' && activeNodeId.current) {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const node = useAppStore.getState().nodes[activeNodeId.current];
      if (node && node.transform) {
        // Calculate angle from node center to mouse cursor
        const dx = worldX - node.transform.x;
        const dy = worldY - node.transform.y;
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          const yaw = Math.atan2(dy, dx);
          const halfYaw = yaw / 2.0;
          updateNode(
            activeNodeId.current,
            {
              transform: {
                ...node.transform,
                qx: 0,
                qy: 0,
                qz: Math.sin(halfYaw),
                qw: Math.cos(halfYaw),
              },
            },
            { skipRecalculate: true },
          );
        }
      }
    } else if (interactionMode.current === 'drag_points_item') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const key = pointsInputKey.current;
      const idx = pointsItemIndex.current;
      const rawList = useAppStore.getState().pluginInteractionData[key];
      if (Array.isArray(rawList) && idx >= 0 && idx < rawList.length) {
        const next = [...rawList];
        next[idx] = { ...next[idx], x: worldX, y: worldY };
        useAppStore.getState().updatePluginInteractionData(key, next);
      }
    } else if (interactionMode.current === 'set_yaw_points_item') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const key = pointsInputKey.current;
      const idx = pointsItemIndex.current;
      const rawList = useAppStore.getState().pluginInteractionData[key];
      if (Array.isArray(rawList) && idx >= 0 && idx < rawList.length) {
        const pt = rawList[idx];
        const dx = worldX - pt.x;
        const dy = worldY - pt.y;
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          const yaw = Math.atan2(dy, dx);
          const halfYaw = yaw / 2.0;
          const next = [...rawList];
          next[idx] = {
            ...pt,
            qx: 0,
            qy: 0,
            qz: Math.sin(halfYaw),
            qw: Math.cos(halfYaw),
          };
          useAppStore.getState().updatePluginInteractionData(key, next);
        }
      }
    } else if (interactionMode.current === 'set_yaw_plugin') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      // Find the active point input key
      const activePlugin = activePluginId ? plugins[activePluginId] : null;
      let firstInput = activePlugin?.manifest?.inputs?.[activeInputIndex];
      if (activePlugin?.manifest?.type === 'pipeline') {
        const recipeSteps = activePlugin.manifest?.pipeline?.steps || [];
        if (activePipelineInputRef) {
          const step = recipeSteps.find((s) => s.step_id === activePipelineInputRef.stepId);
          const stepPlugin = step ? plugins[step.plugin_id] : null;
          firstInput = stepPlugin?.manifest?.inputs?.find((i) => (i.name || i.id) === activePipelineInputRef.inputId);
        } else {
          for (const step of recipeSteps) {
            const stepPlugin = plugins[step.plugin_id];
            for (const inp of stepPlugin?.manifest?.inputs || []) {
              const k = inp.name || inp.id;
              if (!step.bindings || !Object.keys(step.bindings).some((b) => b === k || b === `inputs.${k}`)) {
                firstInput = inp;
                break;
              }
            }
            if (firstInput) break;
          }
        }
      }
      const inputKey = firstInput?.name || firstInput?.id || 'start_point';

      const pData = useAppStore.getState().pluginInteractionData[inputKey];
      if (pData) {
        const dx = worldX - pData.x;
        const dy = worldY - pData.y;
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          const yaw = Math.atan2(dy, dx);
          const halfYaw = yaw / 2.0;
          useAppStore.getState().updatePluginInteractionData(inputKey, {
            ...pData,
            qx: 0,
            qy: 0,
            qz: Math.sin(halfYaw),
            qw: Math.cos(halfYaw),
          });
        }
      }
    } else if (interactionMode.current === 'draw_rect') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const key = rectInputKey.current;
      const current = useAppStore.getState().pluginInteractionData[key];
      if (current && current.origin) {
        const ox = current.origin.x;
        const oy = current.origin.y;
        useAppStore.getState().updatePluginInteractionData(key, {
          ...current,
          center: { x: (ox + worldX) / 2, y: (oy + worldY) / 2 },
          width: Math.abs(worldX - ox),
          height: Math.abs(worldY - oy),
          // Yaw stays 0 during initial draw
        });
      }
    } else if (interactionMode.current === 'draw_export_region' && activeNodeId.current) {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const current = useAppStore.getState().pluginInteractionData['__export_region_origin'];
      if (current && current.x !== undefined) {
        const ox = current.x;
        const oy = current.y;

        // Calculate min/max x and y to support drawing in any direction
        const minX = Math.min(ox, worldX);
        const minY = Math.min(oy, worldY);
        const maxX = Math.max(ox, worldX);
        const maxY = Math.max(oy, worldY);

        useAppStore.getState().updateExportRegion(activeNodeId.current, {
          rect: {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY,
          },
        });
      }
    } else if (interactionMode.current === 'move_export_region' && activeNodeId.current) {
      const region = useAppStore.getState().exportRegions.find((r) => r.id === activeNodeId.current);
      if (region) {
        useAppStore.getState().updateExportRegion(region.id, {
          rect: {
            ...region.rect,
            x: worldX - regionDragOffset.current.x,
            y: worldY - regionDragOffset.current.y,
          },
        });
      }
    } else if (interactionMode.current === 'resize_export_region' && activeNodeId.current) {
      const region = useAppStore.getState().exportRegions.find((r) => r.id === activeNodeId.current);
      if (region) {
        let { x, y, width, height } = region.rect;
        const handle = rectDragCorner.current;

        const originalOppositeX = handle.includes('w') ? x + width : x;
        const originalOppositeY = handle.includes('s') ? y : y + height;

        let newX = x;
        let newY = y;
        let newWidth = width;
        let newHeight = height;

        if (handle === 'nw' || handle === 'sw' || handle === 'w') {
          newX = Math.min(worldX, originalOppositeX);
          newWidth = Math.abs(originalOppositeX - worldX);
        } else if (handle === 'ne' || handle === 'se' || handle === 'e') {
          newX = Math.min(worldX, originalOppositeX);
          newWidth = Math.abs(worldX - originalOppositeX);
        }

        if (handle === 'nw' || handle === 'ne' || handle === 'n') {
          newY = Math.min(worldY, originalOppositeY);
          newHeight = Math.abs(originalOppositeY - worldY);
        } else if (handle === 'sw' || handle === 'se' || handle === 's') {
          newY = Math.min(worldY, originalOppositeY);
          newHeight = Math.abs(worldY - originalOppositeY);
        }

        useAppStore.getState().updateExportRegion(region.id, {
          rect: { x: newX, y: newY, width: newWidth, height: newHeight },
        });
      }
    } else if (interactionMode.current === 'drag_rect_corner') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const key = rectInputKey.current;
      const current = useAppStore.getState().pluginInteractionData[key];
      if (current && current.center) {
        const corner = rectDragCorner.current;
        const { center, width, height, yaw = 0 } = current;
        const halfW = width / 2;
        const halfH = height / 2;

        // Current corner coordinates in local space BEFORE drag
        let origLocalCx = 0,
          origLocalCy = 0;
        if (corner === 'min') {
          origLocalCx = -halfW;
          origLocalCy = halfH;
        } else if (corner === 'max') {
          origLocalCx = halfW;
          origLocalCy = -halfH;
        } else if (corner === 'topRight') {
          origLocalCx = halfW;
          origLocalCy = halfH;
        } else if (corner === 'bottomLeft') {
          origLocalCx = -halfW;
          origLocalCy = -halfH;
        }

        // The *opposite* corner remains perfectly fixed during this drag.
        const oppLocalX = -origLocalCx;
        const oppLocalY = -origLocalCy;
        const oppWorldX = center.x + (oppLocalX * Math.cos(yaw) - oppLocalY * Math.sin(yaw));
        const oppWorldY = center.y + (oppLocalX * Math.sin(yaw) + oppLocalY * Math.cos(yaw));

        // Let's project the NEW mouse position into a local space defined relative to the OPPOSITE corner
        const dx = worldX - oppWorldX;
        const dy = worldY - oppWorldY;
        const mouseLocalFromOppX = dx * Math.cos(-yaw) - dy * Math.sin(-yaw);
        const mouseLocalFromOppY = dx * Math.sin(-yaw) + dy * Math.cos(-yaw);

        // The new width and height are just the absolute distance from the opposite corner
        const newWidth = Math.abs(mouseLocalFromOppX);
        const newHeight = Math.abs(mouseLocalFromOppY);

        // The new local center is halfway between the opposite corner and the new mouse position
        const newCenterLocalFromOppX = mouseLocalFromOppX / 2;
        const newCenterLocalFromOppY = mouseLocalFromOppY / 2;

        // Convert the new center back to world coordinates
        const newWorldCx =
          oppWorldX + (newCenterLocalFromOppX * Math.cos(yaw) - newCenterLocalFromOppY * Math.sin(yaw));
        const newWorldCy =
          oppWorldY + (newCenterLocalFromOppX * Math.sin(yaw) + newCenterLocalFromOppY * Math.cos(yaw));

        useAppStore.getState().updatePluginInteractionData(key, {
          ...current,
          center: { x: newWorldCx, y: newWorldCy },
          width: newWidth,
          height: newHeight,
        });
      }
    } else if (interactionMode.current === 'set_rect_rotation') {
      const { x: worldX, y: worldY } = eventToWorld(e);

      const key = rectInputKey.current;
      const current = useAppStore.getState().pluginInteractionData[key];
      if (current && current.center) {
        const cx = current.center.x;
        const cy = current.center.y;
        const dx = worldX - cx;
        const dy = worldY - cy;
        // Require a tiny bit of drag radius to avoid snapping to 0/0 error
        if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
          // Handle points UP on screen = +Y in world.
          // Dragging straight up: dy>0, dx=0 → atan2 = PI/2.
          // We want yaw=0 when handle points up, so offset by -PI/2.
          let yaw = Math.atan2(dy, dx) - Math.PI / 2;

          useAppStore.getState().updatePluginInteractionData(key, {
            ...current,
            yaw,
          });
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (justAbortedRef.current) {
      justAbortedRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
      return;
    }

    if (interactionMode.current === 'geo_align_drag') {
      geoAlign.end();
      interactionMode.current = 'none';
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
      return;
    }

    if (interactionMode.current === 'map_clip_drag') {
      mapClipEdit.end();
      interactionMode.current = 'none';
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
      return;
    }

    if (interactionMode.current === 'drag_attribute_card') {
      const clicked = cardDrag.end();
      if (clicked) handleCardClick(clicked);
      interactionMode.current = 'none';
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
      return;
    }

    if (isMapEditMode) {
      if (interactionMode.current === ('edit_map_draw_rect' as any)) {
        handleRectDrawEnd();
      } else if (interactionMode.current === ('edit_map_set_rect_rotation' as any)) {
        handleRotateEnd();
      } else if (interactionMode.current === ('edit_map_draw_circle' as any)) {
        handleCircleDrawEnd();
      } else if (interactionMode.current === ('edit_map_freehand' as any)) {
        handleFreehandDrawEnd();
      } else if (interactionMode.current === ('edit_map_draw_line' as any)) {
        handleLineDrawEnd();
      } else if (interactionMode.current === ('edit_map_move_object' as any) && movingEditObject.current) {
        movingEditObject.current = null;
        gesture.end();
      } else if (interactionMode.current === ('edit_map_resize_object' as any) && resizingEditObject.current) {
        resizingEditObject.current = null;
        gesture.end();
      }
      if (interactionMode.current !== 'none') {
        e.currentTarget.releasePointerCapture(e.pointerId);
        interactionMode.current = 'none';
      }
      return;
    }

    if (interactionMode.current === ('draw_annotation' as any)) {
      const rect = containerRef.current?.getBoundingClientRect();
      const mouseX = rect ? e.clientX - rect.left : e.clientX;
      const mouseY = rect ? e.clientY - rect.top : e.clientY;
      const worldPos = screenToWorld(mouseX, mouseY);
      handleAnnotationDrawEnd(worldPos);
      e.currentTarget.releasePointerCapture(e.pointerId);
      interactionMode.current = 'none';
      return;
    }

    if (interactionMode.current === ('move_annotation' as any)) {
      handleMoveAnnotationEnd();
      e.currentTarget.releasePointerCapture(e.pointerId);
      interactionMode.current = 'none';
      return;
    }

    if (interactionMode.current === ('transform_annotation' as any)) {
      handleTransformAnnotationEnd();
      e.currentTarget.releasePointerCapture(e.pointerId);
      interactionMode.current = 'none';
      return;
    }

    if (interactionMode.current === 'marquee_select') {
      if (marqueeBox) {
        const minX = Math.min(marqueeBox.x1, marqueeBox.x2);
        const maxX = Math.max(marqueeBox.x1, marqueeBox.x2);
        const minY = Math.min(marqueeBox.y1, marqueeBox.y2);
        const maxY = Math.max(marqueeBox.y1, marqueeBox.y2);

        const allNodes = useAppStore.getState().nodes;
        const selectable = waypointCanvasSelectableTest(useAppStore.getState());
        const hitNodeIds: string[] = [];
        Object.values(allNodes).forEach((node) => {
          if (node.transform && selectable(node.id)) {
            const nx = node.transform.x;
            const ny = node.transform.y;
            if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY) {
              hitNodeIds.push(node.id);
            }
          }
        });

        const isCumulative = e.shiftKey || e.metaKey || e.ctrlKey;
        if (isCumulative) {
          const currentSelected = useAppStore.getState().selectedNodeIds;
          const merged = Array.from(new Set([...currentSelected, ...hitNodeIds]));
          selectNodes(merged);
        } else {
          selectNodes(hitNodeIds);
        }
      }
      setMarqueeBox(null);
      marqueeOrigin.current = null;
      interactionMode.current = 'none';
      e.currentTarget.releasePointerCapture(e.pointerId);
      return;
    }

    if (interactionMode.current !== 'none') {
      gesture.end();
      if (interactionMode.current === 'drag_node' || interactionMode.current === 'set_yaw') {
        if (useAppStore.getState().autoRecalculatePath && useAppStore.getState().activePathCalculatorPluginId) {
          useAppStore.getState().recalculatePath({ immediate: true });
        }
      }
      if (interactionMode.current === 'set_yaw' && activeNodeId.current) {
        const node = useAppStore.getState().nodes[activeNodeId.current];
        if (node && node.transform) {
          const { x, y } = node.transform;
          const yaw = quaternionToYaw(node.transform);
          setSnapState((prev) => ({
            ...prev,
            isSnapped: false,
            axis: null,
            origin: { x, y, yaw },
            snappedWorldPos: null,
            lockedWaypointId: activeNodeId.current,
            forcedAxis: null,
            forcedSign: null,
          }));
        }
      }
      e.currentTarget.releasePointerCapture(e.pointerId);
      interactionMode.current = 'none';
      activeNodeId.current = null;
      movingNodesState.current = null;
      pointsInputKey.current = '';
      pointsItemIndex.current = -1;
    } else {
      // If we weren't doing anything else, clicking empty space clears selection
      if (activeTool === 'select') {
        selectNodes([]);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;

    // Determine cursor position in screen space
    const rect = containerRef.current.getBoundingClientRect();
    const zoomFactor = 1 - e.deltaY * 0.001;
    const viewport = { scale: scaleRef.current, position: positionRef.current };
    applyViewport(zoomAt(viewport, e.clientX - rect.left, e.clientY - rect.top, zoomFactor));
  };

  // Stable while the preview is unchanged, so the memoized preview sprite is not re-rendered by each drag move.
  const blendedPreviewLayer = useMemo(
    () => ({
      id: '__blended_preview__',
      name: isExportPreview ? 'Export Preview' : 'Occupancy Highlight Preview',
      visible: true,
      opacity: 1,
      image_base64: '',
      info: {
        ...previewInfo,
        occupied_thresh: occupancySettings.defaultOccupiedThresh,
        free_thresh: occupancySettings.defaultFreeThresh,
        negate: occupancySettings.defaultNegate,
      },
      width: previewTexture?.width ?? 0,
      height: previewTexture?.height ?? 0,
    }),
    [
      isExportPreview,
      previewInfo,
      occupancySettings.defaultOccupiedThresh,
      occupancySettings.defaultFreeThresh,
      occupancySettings.defaultNegate,
      previewTexture,
    ],
  );

  const textStyle = useMemo(
    () =>
      new TextStyle({
        fill: '#ffffff',
        fontSize: 14,
        fontFamily: 'Arial',
        fontWeight: 'bold',
        stroke: { color: '#000000', width: 3 },
        dropShadow: {
          color: '#000000',
          blur: 2,
          distance: 1,
          angle: Math.PI / 4,
          alpha: 1,
        },
      }),
    [],
  );

  /** Selects a pressed waypoint (modifier keys add or remove it) and returns the selection. */
  const selectPressedNode = (e: FederatedPointerEvent, nodeId: string): string[] => {
    const isModifier =
      (e.nativeEvent as any)?.shiftKey || (e.nativeEvent as any)?.metaKey || (e.nativeEvent as any)?.ctrlKey;
    const currentSelected = useAppStore.getState().selectedNodeIds;
    let targetIds = currentSelected;
    if (isModifier) {
      targetIds = currentSelected.includes(nodeId)
        ? currentSelected.filter((id) => id !== nodeId)
        : [...currentSelected, nodeId];
    } else if (!currentSelected.includes(nodeId)) {
      targetIds = [nodeId];
    }
    if (targetIds !== currentSelected) selectNodes(targetIds);
    return targetIds;
  };

  // Handlers for the canvas layers. Stable, so the memoized layers do not re-render for them.
  const handleNodePointerDown = useStableCallback((e: FederatedPointerEvent, nodeId: string) => {
    if (isMapEditMode) return;
    if (e.button === 2) return;
    if (activeTool === 'measure') {
      const isAlt = (e.nativeEvent as any)?.altKey;
      if (isAlt) {
        isPixiHandledRef.current = true;
        if (e.nativeEvent && typeof (e.nativeEvent as any).stopPropagation === 'function') {
          (e.nativeEvent as any).stopPropagation();
        }
        e.stopPropagation();
        const node = useAppStore.getState().nodes[nodeId];
        if (node?.transform) {
          commitMeasurePoint({
            x: node.transform.x,
            y: node.transform.y,
            objectId: nodeId,
            objectName: node.name || nodeId,
            objectType: 'node',
          });
        }
        return;
      }
      // When Alt is not pressed, do not capture so the canvas pointer down records the exact clicked location
      return;
    }
    if (activeTool === 'select') {
      e.stopPropagation();
      const targetIds = selectPressedNode(e, nodeId);

      gesture.begin();
      interactionMode.current = 'drag_node';
      activeNodeId.current = nodeId;

      const rect = containerRef.current?.getBoundingClientRect();
      const mouseX = rect ? e.nativeEvent.clientX - rect.left : e.nativeEvent.clientX;
      const mouseY = rect ? e.nativeEvent.clientY - rect.top : e.nativeEvent.clientY;
      const worldPos = screenToWorld(mouseX, mouseY);

      const initialTransforms: Record<string, any> = {};
      const allNodes = useAppStore.getState().nodes;
      const collectTransforms = (id: string) => {
        const n = allNodes[id];
        if (!n) return;
        if (n.transform) {
          initialTransforms[id] = { ...n.transform };
        }
        if (n.children_ids) {
          n.children_ids.forEach(collectTransforms);
        }
      };
      targetIds.forEach(collectTransforms);

      if (!initialTransforms[nodeId] && allNodes[nodeId]?.transform) {
        initialTransforms[nodeId] = { ...allNodes[nodeId].transform };
      }

      const groupId = wholeGroupSelected(allNodes, useAppStore.getState().selectedNodeIds);
      movingNodesState.current = {
        activeId: nodeId,
        startWorldPos: worldPos,
        initialTransforms,
        group: groupId ? { id: groupId, applied: { dx: 0, dy: 0 } } : undefined,
      };

      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    }
  });

  /** Card under the pointer. Its waypoint stays hovered, so that the pointer can go from a marker to its card. */
  const hoveredCardRef = useRef<string | null>(null);

  /** Keeps `hoveredWaypointId` on the waypoint near the pointer, while only hovered cards are shown. */
  const trackHoveredWaypoint = (worldX: number, worldY: number) => {
    const { attributeCardTarget, showProperties, hoveredWaypointId, setHoveredWaypointId } = useAppStore.getState();
    if (attributeCardTarget !== 'selected_hover' || !showProperties) {
      cancelHoverRelease();
      setHoveredWaypointId(null);
      return;
    }
    if (interactionMode.current !== 'none') return;
    if (hoveredCardRef.current) {
      cancelHoverRelease();
      setHoveredWaypointId(hoveredCardRef.current);
      return;
    }
    const radius = HOVER_RADIUS_PX / scaleRef.current;
    let closest: string | null = null;
    let minDist = radius;
    for (const item of getRenderableNodesList()) {
      const t = item.node.transform;
      if (!t) continue;
      const dist = Math.hypot(t.x - worldX, t.y - worldY);
      if (dist < minDist) {
        minDist = dist;
        closest = item.id;
      }
    }
    if (closest) {
      cancelHoverRelease();
      setHoveredWaypointId(closest);
    } else if (hoveredWaypointId !== null && hoverReleaseTimer.current === null) {
      // Not at once: the pointer may be on its way from the marker to the card.
      hoverReleaseTimer.current = window.setTimeout(() => {
        hoverReleaseTimer.current = null;
        if (!hoveredCardRef.current) useAppStore.getState().setHoveredWaypointId(null);
      }, HOVER_RELEASE_MS);
    }
  };

  const hoverReleaseTimer = useRef<number | null>(null);
  const cancelHoverRelease = () => {
    if (hoverReleaseTimer.current === null) return;
    window.clearTimeout(hoverReleaseTimer.current);
    hoverReleaseTimer.current = null;
  };
  useEffect(() => cancelHoverRelease, []);

  const handleCardHover = useStableCallback((nodeId: string, entered: boolean) => {
    if (entered) {
      hoveredCardRef.current = nodeId;
      cancelHoverRelease();
    } else if (hoveredCardRef.current === nodeId) {
      hoveredCardRef.current = null;
    }
  });

  /** Last click on an attribute card, to tell a double-click. */
  const lastCardClick = useRef<{ nodeId: string; at: number } | null>(null);

  /** A click on a card brings the Inspector forward; a second one soon after shows or hides all its rows. */
  const handleCardClick = (nodeId: string) => {
    const now = performance.now();
    const last = lastCardClick.current;
    if (last && last.nodeId === nodeId && now - last.at < DOUBLE_CLICK_MS) {
      lastCardClick.current = null;
      useAppStore.getState().toggleAttributeCardExpanded(nodeId);
      return;
    }
    lastCardClick.current = { nodeId, at: now };
    useAppStore.getState().activateTab('inspector');
  };

  /** Pressing an attribute card picks its waypoint; dragging it moves the card, not the waypoint. */
  const handleCardPointerDown = useStableCallback(
    (e: FederatedPointerEvent, nodeId: string, offset: AttributeCardOffset) => {
      if (isMapEditMode || activeTool !== 'select') {
        handleNodePointerDown(e, nodeId);
        return;
      }
      // Let the canvas pan with the middle button.
      if (e.button !== 0) return;
      e.stopPropagation();
      selectPressedNode(e, nodeId);
      cardDrag.start(nodeId, offset, { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
      interactionMode.current = 'drag_attribute_card';
      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  const handleNodeHandlePointerDown = useStableCallback((e: FederatedPointerEvent, nodeId: string) => {
    if (isMapEditMode) return;
    e.stopPropagation();
    gesture.begin();
    interactionMode.current = 'set_yaw';
    activeNodeId.current = nodeId;
    if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
      containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
    }
  });

  const handleRectDragCornerDown = useStableCallback(
    (e: FederatedPointerEvent, key: string, corner: 'min' | 'max' | 'topRight' | 'bottomLeft') => {
      e.stopPropagation();
      rectInputKey.current = key;
      rectDragCorner.current = corner;
      interactionMode.current = 'drag_rect_corner';
      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  const handleRectRotationDown = useStableCallback((e: FederatedPointerEvent, key: string) => {
    e.stopPropagation();
    rectInputKey.current = key;
    interactionMode.current = 'set_rect_rotation';
    if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
      containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
    }
  });

  const handleRegionDragDown = useStableCallback((e: FederatedPointerEvent, regionId: string) => {
    if (activeTool === 'add_export_region') {
      e.stopPropagation();
      if (e.nativeEvent && typeof (e.nativeEvent as any).stopPropagation === 'function') {
        (e.nativeEvent as any).stopPropagation();
      }
      const region = useAppStore.getState().exportRegions.find((r) => r.id === regionId);
      if (region) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect && e.nativeEvent instanceof PointerEvent) {
          const mouseX = e.nativeEvent.clientX - rect.left;
          const mouseY = e.nativeEvent.clientY - rect.top;
          const { x: worldX, y: worldY } = screenToWorld(mouseX, mouseY);
          regionDragOffset.current = { x: worldX - region.rect.x, y: worldY - region.rect.y };
          gesture.begin();
          interactionMode.current = 'move_export_region';
          activeNodeId.current = regionId;
          containerRef.current?.setPointerCapture(e.nativeEvent.pointerId);
        }
      }
    }
  });

  const handleRegionResizeDown = useStableCallback(
    (e: FederatedPointerEvent, regionId: string, handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w') => {
      if (activeTool === 'add_export_region') {
        e.stopPropagation();
        if (e.nativeEvent && typeof (e.nativeEvent as any).stopPropagation === 'function') {
          (e.nativeEvent as any).stopPropagation();
        }
        gesture.begin();
        interactionMode.current = 'resize_export_region';
        activeNodeId.current = regionId;
        rectDragCorner.current = handle;
        if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
          containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
        }
      }
    },
  );

  const handleClipHandleDown = useStableCallback(
    (e: FederatedPointerEvent, layerId: string, index: number, handle: ClipHandle) => {
      e.stopPropagation();
      if (e.nativeEvent && typeof (e.nativeEvent as any).stopPropagation === 'function') {
        (e.nativeEvent as any).stopPropagation();
      }
      if (interactionMode.current !== 'none') return;
      mapClipEdit.startResize(layerId, index, handle);
      interactionMode.current = 'map_clip_drag';
      if (containerRef.current && e.nativeEvent instanceof PointerEvent) {
        containerRef.current.setPointerCapture(e.nativeEvent.pointerId);
      }
    },
  );

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 w-full h-full ${
        appMode?.mode === 'geo_map_align'
          ? 'cursor-move'
          : (isAnnotationEditMode && activeAnnotationSubTool !== 'select') ||
              (isMapEditMode && mapEditSubTool !== 'select') ||
              activeTool !== 'select'
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={(e) => {
        if (e.button === 0 && isMapEditMode && mapEditSubTool === 'polyline') finishPolyline();
      }}
      onPointerCancel={(e) => {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch (_) {}
        // Every gesture in progress is aborted, including those of the hooks (annotations) with their own.
        useAppStore.getState().abortCanvasGestures();
        setCursorPosition(null);
      }}
      onLostPointerCapture={() => {
        useAppStore.getState().abortCanvasGestures();
        setCursorPosition(null);
      }}
      onPointerLeave={() => {
        setCursorPosition(null);
        hoveredCardRef.current = null;
        cancelHoverRelease();
        useAppStore.getState().setHoveredWaypointId(null);
      }}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Application background={canvasBackgroundColor} resolution={1} resizeTo={window}>
        {/* Container is explicitly Y-inverted to exactly match ROS coordinates (X right, Y up) */}
        {/* x/y are set by `placeWorldContainer`, never by props, so a render cannot undo a pan */}
        <pixiContainer ref={worldContainerRef} scale={{ x: scale, y: -scale }}>
          {/* 0. Geographic base map (OSM / satellite tiles) at the very back */}
          <GeoTileLayer viewport={viewportStore} />

          {/* 1. Layer stack: map instances and custom layers in the user's order, bottom to top */}
          <LayerStack
            scale={scale}
            textStyle={textStyle}
            fallbackTexture={fallbackTexture}
            blendedPreview={
              shouldShowBlendedPreview
                ? { texture: previewTexture, error: previewError, layer: blendedPreviewLayer }
                : null
            }
            editHandlers={{
              selectedEditObjectId,
              onObjectPointerDown: handleEditObjectPointerDown,
              onObjectHandlePointerDown: handleEditObjectHandlePointerDown,
              onObjectResizeHandlePointerDown: handleEditObjectResizeHandlePointerDown,
            }}
          >
            {/* Transient editing tool previews and brush cursor overlay */}
            <MapEditToolOverlay
              scale={scale}
              previewObject={rectPreview || circlePreview || freehandPreview || linePreview || polylinePreview}
              brushPreviewPos={isMapEditMode && mapEditSubTool === 'freehand' ? brushPreviewPos : null}
              brushPreviewRadius={brushRadiusWorld}
              isExportPreview={shouldShowBlendedPreview}
            />
          </LayerStack>
          {showGrid && <GridLayer scale={scale} />}

          {/* Render Path (Lines connecting all waypoints in sequential order, continuous across groups) */}
          {showPaths && <PathLayer scale={scale} />}

          {/* Render Robot Footprints (Selected waypoints always, all waypoints if toggled) */}
          <FootprintLayer scale={scale} />

          {/* Render Annotation Layer */}
          <AnnotationLayer
            scale={scale}
            textStyle={textStyle}
            previewObject={annotationPreview}
            onAnnotationPointerDown={handleAnnotationPointerDown}
            onAnnotationHandlePointerDown={handleAnnotationHandlePointerDown}
            onAnnotationContextMenu={handleAnnotationContextMenu}
          />

          {/* Render Waypoints (manual root nodes and children of generator nodes) */}
          <WaypointLayer
            scale={scale}
            lockedWaypointId={snapState.lockedWaypointId}
            onCardPointerDown={handleCardPointerDown}
            onCardHover={handleCardHover}
            onNodeContextMenu={handleNodeContextMenu}
            onNodePointerDown={handleNodePointerDown}
            onNodeHandlePointerDown={handleNodeHandlePointerDown}
          />

          {/* Render Active Plugin Interaction Previews (Points + Rectangles) */}
          <PluginLayer
            scale={scale}
            onRectDragCornerDown={handleRectDragCornerDown}
            onRectRotationDown={handleRectRotationDown}
          />

          <ExportRegionLayer
            scale={scale}
            textStyle={textStyle}
            onRegionDragDown={handleRegionDragDown}
            onRegionResizeDown={handleRegionResizeDown}
          />

          {/* Use area of the map layer being edited, with resize handles */}
          <MapClipEditLayer scale={scale} onHandleDown={handleClipHandleDown} />

          {/* Render Measure Layer */}
          <MeasureLayer scale={scale} snappedTarget={snappedMeasureTarget} isAltPressed={isAltPressed} />

          {/* Origin marker of the geo base map while aligning it */}
          <GeoAlignMarkerLayer scale={scale} />

          {/* Reference pose of the group in the inspector */}
          <BasePoseMarkerLayer scale={scale} />

          {/* Render Snapping Guide */}
          <SnappingGuideLayer scale={scale} snapState={snapState} snapInput={snapInput} />

          {/* Marquee Selection Rectangle */}
          {marqueeBox && <pixiGraphics draw={drawMarquee} zIndex={10000} />}
        </pixiContainer>
        <AfterPixiCommit run={syncWorldContainer} />
        <CanvasCaptureRegistration />
        <CanvasTickerPause />
      </Application>

      <GeoAttribution />

      {canvasContextMenu && (
        <CanvasContextMenu
          x={canvasContextMenu.x}
          y={canvasContextMenu.y}
          target={canvasContextMenu.target}
          onClose={() => setCanvasContextMenu(null)}
        />
      )}
    </div>
  );
}

/** Takes no props, so re-rendering the app around it (e.g. resizing a side panel) skips the canvas. */
export const MapCanvas = memo(MapCanvasView);
