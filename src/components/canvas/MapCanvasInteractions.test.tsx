/**
 * Behaviour of the canvas tools, driven through pointer events on the viewport.
 *
 * With the default viewport (no pan, scale 1) the world origin sits at screen (400, 400)
 * and world +Y points up, so screen (500, 300) is world (100, 100).
 */
import { act, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MapCanvas } from './MapCanvas';
import { ShortcutManager } from '../common/ShortcutManager';
import { renderWithStore } from '../../test/render';
import { getAppState, getEditObjects, getVisibleTabs, PAST_WELCOME } from '../../test/store';
import {
  layerStackState,
  makeGenerator,
  makeGroup,
  makeManualCustomLayer,
  makeMap,
  makePointAnnotation,
  makeRectAnnotation,
  makePlugin,
  makeTransform,
  makeWaypoint,
  waypointTree,
} from '../../test/fixtures';
import { useAppStore } from '../../stores/appStore';
import { DialogAPI } from '../../api';
import { DEFAULT_GEO_MAP } from '../../stores/migrations/geoMapNormalization';
import { quaternionToYaw } from '../../utils/transformUtils';
import { detectGeneratorModifications } from '../../utils/generatorStashUtils';
import { CLIP_HANDLES } from '../../utils/mapClip';
import type { AppState } from '../../stores/appStore';
import type { PolylineEditObject } from '../../types/layer';
import type { PluginInputDef } from '../../types/plugin';
import { MAX_FOCUSED_CARDS, ZOOM_SETTLE_MS } from './layers/WaypointLayer';

vi.mock('@pixi/react', () => import('../../test/mocks/pixi').then((m) => m.pixiReactMock));
vi.mock('pixi.js', () => import('../../test/mocks/pixi').then((m) => m.pixiJsMock));

const toScreen = (x: number, y: number) => ({ clientX: 400 + x, clientY: 400 - y });

/** `withShortcuts` also mounts the global keyboard shortcuts, to check what a key reaches. */
function renderCanvas(state: Partial<AppState> = {}, { withShortcuts = false } = {}) {
  const utils = renderWithStore(
    <>
      <MapCanvas />
      {withShortcuts && <ShortcutManager />}
    </>,
    { ...PAST_WELCOME, ...state },
  );
  const viewport = screen.getByTestId('pixi-app').parentElement!;
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 800,
    height: 800,
    right: 800,
    bottom: 800,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);

  const pointer = {
    down: (x: number, y: number, init: PointerEventInit = {}) =>
      fireEvent.pointerDown(viewport, { button: 0, pointerId: 1, ...toScreen(x, y), ...init }),
    move: (x: number, y: number, init: PointerEventInit = {}) =>
      fireEvent.pointerMove(viewport, { button: 0, buttons: 1, pointerId: 1, ...toScreen(x, y), ...init }),
    up: (x: number, y: number, init: PointerEventInit = {}) =>
      fireEvent.pointerUp(viewport, { button: 0, pointerId: 1, ...toScreen(x, y), ...init }),
  };
  return { ...utils, viewport, pointer };
}

/**
 * The pickable shape of the waypoint drawn at world (x, y). Under jsdom the PixiJS scene renders
 * as inert elements whose attributes mirror the display-object props, so this is "whatever is
 * under the pointer at that waypoint".
 */
const waypointAt = (container: HTMLElement, x: number, y: number) => {
  const el = container.querySelector(`pixicontainer[x="${x}"][y="${y}"] > pixigraphics[eventmode="dynamic"]`);
  if (!el) throw new Error(`No waypoint drawn at (${x}, ${y})`);
  return el;
};

const selectTool = (tool: AppState['activeTool']) => act(() => getAppState().setActiveTool(tool));
const escape = () => act(() => void getAppState().handleGlobalEscape());

describe('MapCanvas tools', () => {
  describe('add waypoint', () => {
    it('places a waypoint where clicked and selects it', () => {
      const { pointer } = renderCanvas();
      selectTool('add_point');

      pointer.down(100, 100);
      pointer.up(100, 100);

      const { rootNodeIds, nodes, selectedNodeIds } = getAppState();
      expect(rootNodeIds).toHaveLength(1);
      expect(nodes[rootNodeIds[0]].transform).toMatchObject({ x: 100, y: 100 });
      expect(selectedNodeIds).toEqual(rootNodeIds);
    });

    it('sets the heading by dragging from the placed point', () => {
      const { pointer } = renderCanvas();
      selectTool('add_point');

      pointer.down(100, 100);
      pointer.move(100, 150); // straight "up" in world space
      pointer.up(100, 150);

      const [id] = getAppState().rootNodeIds;
      expect(quaternionToYaw(getAppState().nodes[id].transform)).toBeCloseTo(Math.PI / 2, 5);
    });

    it('undoes placement and heading together in one step', () => {
      const { pointer } = renderCanvas();
      selectTool('add_point');

      pointer.down(100, 100);
      pointer.move(150, 100);
      pointer.up(150, 100);
      expect(getAppState().rootNodeIds).toHaveLength(1);

      act(() => getAppState().undo());

      expect(getAppState().rootNodeIds).toEqual([]);
    });

    it('rolls back a half-finished placement on Escape', () => {
      const { pointer } = renderCanvas();
      selectTool('add_point');

      pointer.down(100, 100);
      pointer.move(150, 100);
      escape();

      expect(getAppState().rootNodeIds).toEqual([]);
    });
  });

  describe('measure', () => {
    it('measures between two clicked points', () => {
      const { pointer } = renderCanvas();
      selectTool('measure');

      pointer.down(0, 0);
      pointer.up(0, 0);
      pointer.down(30, 40);
      pointer.up(30, 40);

      const { measureStartPoint, measureEndPoint } = getAppState();
      expect(measureStartPoint).toMatchObject({ x: 0, y: 0 });
      expect(measureEndPoint).toMatchObject({ x: 30, y: 40 });
    });

    it('snaps an Alt+click to the waypoint and the annotation where they are now, after they moved', () => {
      const { pointer } = renderCanvas({
        ...waypointTree([makeWaypoint('a', { transform: makeTransform(0, 0) })]),
        annotationObjects: { p: makePointAnnotation('p', { x: -200, y: -200 }) },
        annotationOrder: ['p'],
        rootAnnotationIds: ['p'],
      });
      act(() =>
        useAppStore.setState((s) => ({
          nodes: { ...s.nodes, a: { ...s.nodes.a, transform: makeTransform(100, 0) } },
          annotationObjects: { p: { ...s.annotationObjects.p, x: 0, y: 100 } as typeof s.annotationObjects.p },
        })),
      );
      selectTool('measure');

      pointer.down(103, 2, { altKey: true });
      pointer.up(103, 2, { altKey: true });
      pointer.move(2, 97, { altKey: true, buttons: 0 });
      pointer.down(2, 97, { altKey: true });
      pointer.up(2, 97, { altKey: true });

      const { measureStartPoint, measureEndPoint } = getAppState();
      expect(measureStartPoint).toMatchObject({ x: 100, y: 0 });
      expect(measureEndPoint).toMatchObject({ x: 0, y: 100 });
    });
  });

  describe('snapping a new waypoint', () => {
    it('lines the pointer up with the previous waypoint where it is now, after it moved', () => {
      const { pointer } = renderCanvas({
        enableSnapping: true,
        ...waypointTree([makeWaypoint('a', { transform: makeTransform(0, 0) })]),
      });
      act(() =>
        useAppStore.setState((s) => ({
          nodes: { ...s.nodes, a: { ...s.nodes.a, transform: makeTransform(100, 100) } },
        })),
      );
      selectTool('add_point');

      pointer.move(150, 105, { buttons: 0 });

      expect(getAppState().cursorPosition).toEqual({ x: 150, y: 100 });
    });
  });

  describe('export region', () => {
    it('creates a region spanning the dragged rectangle', () => {
      const { pointer } = renderCanvas();
      selectTool('add_export_region');

      pointer.down(100, 100);
      pointer.move(200, 0);
      pointer.up(200, 0);

      const regions = getAppState().exportRegions;
      expect(regions).toHaveLength(1);
      expect(regions[0].name).toBe('Region 1');
      const { x, y, width, height } = regions[0].rect;
      expect({ x, y, width: Math.abs(width), height: Math.abs(height) }).toMatchObject({ width: 100, height: 100 });
      expect(Math.min(x, x + width)).toBeCloseTo(100);
      expect(Math.min(y, y + height)).toBeCloseTo(0);
    });

    it('discards a region that is still being drawn on Escape', () => {
      const { pointer } = renderCanvas();
      selectTool('add_export_region');

      pointer.down(100, 100);
      pointer.move(200, 0);
      escape();

      expect(getAppState().exportRegions).toEqual([]);
    });
  });

  describe('geo base map alignment', () => {
    const aligning = () => ({
      geoMap: { ...DEFAULT_GEO_MAP, enabled: true, alignment: { dx: 10, dy: 20, yawDeg: 0 } },
      ...waypointTree([makeWaypoint('a', { transform: makeTransform(50, 50) })]),
    });
    const startAligning = () => selectTool('geo_align');

    it('moves the map by the dragged distance', () => {
      const { pointer } = renderCanvas(aligning());
      startAligning();

      pointer.down(100, 100);
      pointer.move(130, 60);
      pointer.up(130, 60);

      expect(getAppState().geoMap.alignment).toEqual({ dx: 40, dy: -20, yawDeg: 0 });
    });

    it('rotates the map about its origin with Shift+drag and leaves the origin in place', () => {
      const { pointer } = renderCanvas(aligning());
      startAligning();

      // pointer circles the map origin (10, 20) from its east to its north
      pointer.down(110, 20, { shiftKey: true });
      pointer.move(10, 120, { shiftKey: true });
      pointer.up(10, 120, { shiftKey: true });

      const { alignment } = getAppState().geoMap;
      expect(alignment.yawDeg).toBeCloseTo(90, 5);
      expect(alignment.dx).toBe(10);
      expect(alignment.dy).toBe(20);
    });

    it('does not select or move waypoints while aligning', () => {
      const { pointer, container } = renderCanvas(aligning());
      startAligning();

      fireEvent.pointerDown(waypointAt(container, 50, 50), { button: 0, pointerId: 1, ...toScreen(50, 50) });
      pointer.move(80, 80);
      pointer.up(80, 80);

      expect(getAppState().selectedNodeIds).toEqual([]);
      expect(getAppState().nodes.a.transform).toMatchObject({ x: 50, y: 50 });
    });

    it('undoes a whole drag in one step', () => {
      const { pointer } = renderCanvas(aligning());
      startAligning();

      pointer.down(100, 100);
      pointer.move(120, 110);
      pointer.move(160, 140);
      pointer.up(160, 140);
      act(() => getAppState().undo());

      expect(getAppState().geoMap.alignment).toEqual({ dx: 10, dy: 20, yawDeg: 0 });
    });

    it('puts the map back where it was when Escape is pressed mid-drag', () => {
      const { pointer } = renderCanvas(aligning());
      startAligning();

      pointer.down(100, 100);
      pointer.move(200, 200);
      escape();
      pointer.up(200, 200);

      expect(getAppState().geoMap.alignment).toEqual({ dx: 10, dy: 20, yawDeg: 0 });
      expect(getAppState().historyPast).toHaveLength(0);
    });

    it('returns to the select tool on a second Escape', () => {
      renderCanvas(aligning());
      startAligning();
      expect(getAppState().appMode.mode).toBe('geo_map_align');

      escape();

      expect(getAppState().appMode.mode).toBe('select');
    });

    it('a plain click without moving leaves the map and the undo history untouched', () => {
      const { pointer } = renderCanvas(aligning());
      startAligning();

      pointer.down(100, 100);
      pointer.up(100, 100);

      expect(getAppState().geoMap.alignment).toEqual({ dx: 10, dy: 20, yawDeg: 0 });
      expect(getAppState().historyPast).toHaveLength(0);
    });
  });

  describe('drawing the use area of a map', () => {
    const initialArea = { x: 0, y: 0, width: 50, height: 50 };
    const withArea = () => layerStackState(makeMap('a', { clip: { rects: [initialArea] } }));
    const startDrawing = () => act(() => getAppState().transitionToMode({ mode: 'map_clip_edit', layerId: 'a' }));
    const rectsOf = () => getAppState().mapLayers[0].clip?.rects;

    it('replaces the area with the rectangle dragged out, in any direction', () => {
      const { pointer } = renderCanvas(withArea());
      startDrawing();

      pointer.down(200, 150);
      pointer.move(120, 90);
      pointer.up(120, 90);

      expect(rectsOf()).toEqual([{ x: 120, y: 90, width: 80, height: 60 }]);
    });

    it('adds another area to the existing ones with Shift+drag, e.g. for an L shape', () => {
      const { pointer } = renderCanvas(withArea());
      startDrawing();

      pointer.down(50, 0, { shiftKey: true });
      pointer.move(90, 20, { shiftKey: true });
      pointer.up(90, 20, { shiftKey: true });

      expect(rectsOf()).toEqual([initialArea, { x: 50, y: 0, width: 40, height: 20 }]);
    });

    it('undoes a whole drag in one step', () => {
      const { pointer } = renderCanvas(withArea());
      startDrawing();

      pointer.down(100, 100);
      pointer.move(150, 130);
      pointer.move(200, 180);
      pointer.up(200, 180);
      act(() => getAppState().undo());

      expect(rectsOf()).toEqual([initialArea]);
    });

    it('puts the area back when Escape is pressed mid-drag', () => {
      const { pointer } = renderCanvas(withArea());
      startDrawing();

      pointer.down(100, 100);
      pointer.move(200, 200);
      escape();
      pointer.up(200, 200);

      expect(rectsOf()).toEqual([initialArea]);
      expect(getAppState().historyPast).toHaveLength(0);
    });

    it('ignores a plain click, leaving the area and the undo history untouched', () => {
      const { pointer } = renderCanvas(withArea());
      startDrawing();

      pointer.down(100, 100);
      pointer.up(100, 100);

      expect(rectsOf()).toEqual([initialArea]);
      expect(getAppState().historyPast).toHaveLength(0);
    });

    it('resizes an area by dragging a handle, moving only that edge', () => {
      const { pointer, container } = renderCanvas(withArea());
      startDrawing();
      const rightEdge = CLIP_HANDLES.findIndex((h) => h.hx === 1 && h.hy === 0);
      const handles = container.querySelectorAll(
        'pixicontainer[label="map-clip-edit-layer"] > pixigraphics[eventmode="dynamic"]',
      );

      fireEvent.pointerDown(handles[rightEdge], { button: 0, pointerId: 1, ...toScreen(50, 25) });
      pointer.move(80, 40);
      pointer.up(80, 40);

      expect(rectsOf()).toEqual([{ x: 0, y: 0, width: 80, height: 50 }]);
    });

    it('does not select or move waypoints while drawing', () => {
      const { pointer, container } = renderCanvas({
        ...withArea(),
        ...waypointTree([makeWaypoint('w', { transform: makeTransform(50, 50) })]),
      });
      startDrawing();

      fireEvent.pointerDown(waypointAt(container, 50, 50), { button: 0, pointerId: 1, ...toScreen(50, 50) });
      pointer.move(80, 80);
      pointer.up(80, 80);

      expect(getAppState().selectedNodeIds).toEqual([]);
      expect(getAppState().nodes.w.transform).toMatchObject({ x: 50, y: 50 });
    });

    it('returns to the select tool on a second Escape', () => {
      renderCanvas(withArea());
      startDrawing();

      escape();

      expect(getAppState().appMode.mode).toBe('select');
    });
  });

  describe('marquee selection', () => {
    it('selects the waypoints inside a Shift+drag rectangle', () => {
      const { pointer } = renderCanvas(
        waypointTree([
          makeWaypoint('inside-1', { transform: makeTransform(10, 10) }),
          makeWaypoint('inside-2', { transform: makeTransform(90, 50) }),
          makeWaypoint('outside', { transform: makeTransform(300, 300) }),
        ]),
      );

      pointer.down(0, 100, { shiftKey: true });
      pointer.move(100, 0, { shiftKey: true });
      pointer.up(100, 0, { shiftKey: true });

      expect(getAppState().selectedNodeIds.sort()).toEqual(['inside-1', 'inside-2']);
    });
  });

  describe('suppressed and hidden waypoints', () => {
    const tree = () =>
      waypointTree([
        makeWaypoint('plain', { transform: makeTransform(10, 10) }),
        makeWaypoint('suppressed', { transform: makeTransform(50, 50), suppressed: true }),
        makeWaypoint('hidden', { transform: makeTransform(90, 90), hidden: true }),
      ]);
    const pickable = (container: HTMLElement, x: number, y: number) =>
      container.querySelector(`pixicontainer[x="${x}"][y="${y}"] > pixigraphics[eventmode="dynamic"]`) !== null;
    const drawn = (container: HTMLElement, x: number, y: number) =>
      container.querySelector(`pixicontainer[x="${x}"][y="${y}"]`) !== null;
    const marquee = (pointer: ReturnType<typeof renderCanvas>['pointer']) => {
      pointer.down(0, 100, { shiftKey: true });
      pointer.move(100, 0, { shiftKey: true });
      pointer.up(100, 0, { shiftKey: true });
    };

    it('draws and picks a suppressed waypoint, but not a hidden one', () => {
      const { pointer, container } = renderCanvas(tree());

      expect(pickable(container, 50, 50)).toBe(true);
      expect(drawn(container, 90, 90)).toBe(false);
      marquee(pointer);
      expect(getAppState().selectedNodeIds.sort()).toEqual(['plain', 'suppressed']);
    });

    it('does not pick suppressed waypoints when the View menu disallows it', () => {
      const { pointer, container } = renderCanvas({ ...tree(), allowSelectingSuppressed: false });

      expect(pickable(container, 50, 50)).toBe(false);
      marquee(pointer);
      expect(getAppState().selectedNodeIds).toEqual(['plain']);
      act(() => getAppState().selectAllNodes());
      expect(getAppState().selectedNodeIds.sort()).toEqual(['plain']);
    });

    it('draws and picks hidden waypoints while they are highlighted', () => {
      const { pointer, container } = renderCanvas({ ...tree(), highlightExcludedWaypoints: true });

      expect(pickable(container, 90, 90)).toBe(true);
      marquee(pointer);
      expect(getAppState().selectedNodeIds.sort()).toEqual(['hidden', 'plain', 'suppressed']);
    });
  });

  describe('dragging waypoints', () => {
    const twoWaypoints = () =>
      waypointTree([
        makeWaypoint('a', { transform: makeTransform(10, 20) }),
        makeWaypoint('b', { transform: makeTransform(50, 20) }),
      ]);

    it('selects and moves a waypoint by the dragged distance', () => {
      const { pointer, container } = renderCanvas(twoWaypoints());

      fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.move(40, 60);
      pointer.up(40, 60);

      expect(getAppState().selectedNodeIds).toEqual(['a']);
      expect(getAppState().nodes.a.transform).toMatchObject({ x: 40, y: 60 });
      expect(getAppState().nodes.b.transform).toMatchObject({ x: 50, y: 20 });
    });

    it('moves every selected waypoint together', () => {
      const { pointer, container } = renderCanvas(twoWaypoints());
      act(() => getAppState().selectNodes(['a', 'b']));

      fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.move(20, 30);
      pointer.up(20, 30);

      expect(getAppState().nodes.a.transform).toMatchObject({ x: 20, y: 30 });
      expect(getAppState().nodes.b.transform).toMatchObject({ x: 60, y: 30 });
    });

    it('adds a waypoint to the selection with Shift+click', () => {
      const { pointer, container } = renderCanvas(twoWaypoints());
      act(() => getAppState().selectNodes(['a']));

      fireEvent.pointerDown(waypointAt(container, 50, 20), {
        button: 0,
        pointerId: 1,
        shiftKey: true,
        ...toScreen(50, 20),
      });
      pointer.up(50, 20);

      expect(getAppState().selectedNodeIds).toEqual(['a', 'b']);
    });

    it('undoes a drag in one step', () => {
      const { pointer, container } = renderCanvas(twoWaypoints());

      fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.move(25, 20);
      pointer.move(40, 60);
      pointer.up(40, 60);
      act(() => getAppState().undo());

      expect(getAppState().nodes.a.transform).toMatchObject({ x: 10, y: 20 });
    });

    it('returns the waypoint to where it started when Escape is pressed mid-drag', () => {
      const { pointer, container } = renderCanvas(twoWaypoints());

      fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.move(40, 60);
      escape();

      expect(getAppState().nodes.a.transform).toMatchObject({ x: 10, y: 20 });
    });

    describe('when the selection is a whole group', () => {
      const p = makeWaypoint('p', { transform: makeTransform(50, 20) });
      const groupWithGenerator = () => ({
        ...waypointTree([
          makeGroup('g', ['a', 'gen']),
          makeWaypoint('a', { transform: makeTransform(10, 20) }),
          makeGenerator('gen', [p], {
            generator_params: { properties: {}, interaction_data: { goal: { x: 50, y: 20 } } },
          }),
          p,
        ]),
        plugins: { gen: makePlugin('gen', { inputs: [{ id: 'goal', name: 'goal', label: 'Goal', type: 'point' }] }) },
      });

      it('moves the group as one body: its reference pose and generator inputs come along', () => {
        const { pointer, container } = renderCanvas(groupWithGenerator());
        act(() => getAppState().selectNodes(['g', 'gen', 'p']));

        fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(20, 25);
        pointer.move(30, 30);
        pointer.up(30, 30);

        const { nodes } = getAppState();
        expect(nodes.a.transform).toMatchObject({ x: 30, y: 30 });
        expect(nodes.p.transform).toMatchObject({ x: 70, y: 30 });
        expect(nodes.g.base_pose).toEqual({ x: 50, y: 30, yaw: 0 });
        expect(nodes.gen.generator_params!.interaction_data.goal).toMatchObject({ x: 70, y: 30 });
        expect(detectGeneratorModifications(nodes.gen, nodes).hasModifications).toBe(false);
      });

      it('undoes the whole drag in one step', () => {
        const { pointer, container } = renderCanvas(groupWithGenerator());
        act(() => getAppState().selectNodes(['g', 'gen', 'p']));

        fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(20, 25);
        pointer.move(30, 30);
        pointer.up(30, 30);
        act(() => getAppState().undo());

        expect(getAppState().nodes.a.transform).toMatchObject({ x: 10, y: 20 });
        expect(getAppState().nodes.g.base_pose).toBeUndefined();
      });

      it('puts everything back when Escape is pressed mid-drag', () => {
        const { pointer, container } = renderCanvas(groupWithGenerator());
        act(() => getAppState().selectNodes(['g', 'gen', 'p']));

        fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(30, 30);
        escape();

        const { nodes } = getAppState();
        expect(nodes.p.transform).toMatchObject({ x: 50, y: 20 });
        expect(nodes.g.base_pose).toBeUndefined();
        expect(nodes.gen.generator_params!.interaction_data.goal).toMatchObject({ x: 50, y: 20 });
      });

      it('marks the reference pose of the selected group, and follows it when the group moves', () => {
        const { pointer, container } = renderCanvas(groupWithGenerator());
        const markerAt = (x: number, y: number) => container.querySelector(`pixigraphics[x="${x}"][y="${y}"]`);
        expect(markerAt(30, 20)).toBeNull();

        act(() => getAppState().selectNodes(['g']));
        // The centre of the waypoints (10..50, 20) until the group is moved.
        expect(markerAt(30, 20)).not.toBeNull();

        fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(20, 30);
        pointer.up(20, 30);
        expect(markerAt(40, 30)).not.toBeNull();
      });

      it('moves only the points when just part of the group is selected', () => {
        const { pointer, container } = renderCanvas(groupWithGenerator());
        act(() => getAppState().selectNodes(['a', 'p']));

        fireEvent.pointerDown(waypointAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(20, 20);
        pointer.up(20, 20);

        expect(getAppState().nodes.g.base_pose).toBeUndefined();
        expect(getAppState().nodes.gen.generator_params!.interaction_data.goal).toMatchObject({ x: 50 });
      });
    });
  });

  describe('attribute cards', () => {
    const state = () => ({
      ...waypointTree([
        makeWaypoint('a', { transform: makeTransform(10, 10, Math.PI / 2) }),
        makeWaypoint('b', { transform: makeTransform(200, 50) }),
      ]),
      showProperties: true,
      visibleAttributes: ['index'],
      attributeCardDensity: 'full' as const,
    });
    /** The part of the card of the waypoint at (x, y) that the pointer grabs, and where it is shown. */
    const cardAt = (container: HTMLElement, x: number, y: number) => {
      const card = container.querySelector(`[label="attribute-card"][x="${x}"][y="${y}"] > pixicontainer`);
      if (!card) throw new Error(`No card drawn for (${x}, ${y})`);
      return {
        grip: card.querySelector('pixigraphics')!,
        position: { x: Number(card.getAttribute('x')), y: Number(card.getAttribute('y')) },
      };
    };
    const press = (grip: Element) => fireEvent.pointerDown(grip, { button: 0, pointerId: 1, ...toScreen(30, 30) });

    it('moves the card, not the waypoint, and undoes it in one step', () => {
      const { container, pointer } = renderCanvas(state());
      const before = cardAt(container, 10, 10).position;

      press(cardAt(container, 10, 10).grip);
      pointer.move(60, 80);
      pointer.move(130, 130);
      const other = cardAt(container, 200, 50).position;
      pointer.up(130, 130);

      // 100 px to the right and 100 px up the screen, whichever way the waypoint faces.
      expect(cardAt(container, 10, 10).position).toEqual({ x: before.x + 100, y: before.y - 100 });
      expect(cardAt(container, 200, 50).position).toEqual(other);
      expect(getAppState().nodes.a.transform).toMatchObject({ x: 10, y: 10 });

      act(() => getAppState().undo());
      expect(cardAt(container, 10, 10).position).toEqual(before);
    });

    it('selects the waypoint on a click, leaving the card placed automatically', () => {
      const { container, pointer } = renderCanvas(state());

      press(cardAt(container, 10, 10).grip);
      pointer.move(31, 31);
      pointer.up(31, 31);

      expect(getAppState().selectedNodeIds).toEqual(['a']);
      expect(getAppState().attributeCardOffsets).toEqual({});
    });

    it('puts the card back when the drag is aborted with Escape', () => {
      const { container, pointer } = renderCanvas(state());
      const before = cardAt(container, 10, 10).position;

      press(cardAt(container, 10, 10).grip);
      pointer.move(130, 130);
      expect(cardAt(container, 10, 10).position).not.toEqual(before);
      escape();
      pointer.up(130, 130);

      expect(cardAt(container, 10, 10).position).toEqual(before);
      expect(getAppState().attributeCardOffsets).toEqual({});
    });

    it('places a moved card automatically again from the context menu', () => {
      const { container } = renderCanvas(state());
      const before = cardAt(container, 10, 10).position;
      act(() => getAppState().moveAttributeCard('a', { x: 150, y: 90 }));
      expect(cardAt(container, 10, 10).position).toEqual({ x: 150, y: 90 });

      fireEvent.pointerDown(cardAt(container, 10, 10).grip, { button: 2, pointerId: 1, ...toScreen(30, 30) });
      fireEvent.click(screen.getByText('Return Attribute Card to Automatic Placement'));

      expect(cardAt(container, 10, 10).position).toEqual(before);
    });

    it('places every moved card of the selection automatically again in one step', () => {
      const { container } = renderCanvas(state());
      act(() => {
        getAppState().moveAttributeCard('a', { x: 150, y: 90 });
        getAppState().moveAttributeCard('b', { x: -150, y: 90 });
        getAppState().selectNodes(['a', 'b']);
      });

      fireEvent.pointerDown(cardAt(container, 10, 10).grip, { button: 2, pointerId: 1, ...toScreen(30, 30) });
      fireEvent.click(screen.getByText('Return Selected Cards to Automatic Placement (2)'));
      expect(getAppState().attributeCardOffsets).toEqual({});

      act(() => getAppState().undo());
      expect(Object.keys(getAppState().attributeCardOffsets).sort()).toEqual(['a', 'b']);
    });

    it('brings the Inspector forward on a click on a card, even when selecting does not', () => {
      const { container, pointer } = renderCanvas({ ...state(), autoFocusInspector: false });
      expect(getVisibleTabs()).not.toContain('inspector');

      press(cardAt(container, 10, 10).grip);
      pointer.up(30, 30);

      expect(getVisibleTabs()).toContain('inspector');
    });

    describe('with a long list', () => {
      const listState = () => ({
        ...state(),
        optionsSchema: {
          options: [{ name: 'stops', label: 'Stops', type: 'list' as const, item: { type: 'map' as const } }],
          globals: [],
        },
        visibleAttributes: ['options.stops'],
      });
      const withStops = () => {
        const s = listState();
        s.nodes.a.options = { stops: Array.from({ length: 5 }, (_, i) => ({ at: i, wait: i * 2 })) };
        return s;
      };
      const rest = (container: HTMLElement) => container.querySelector('pixitext[text="2 more"]');

      it('shows every element after a double-click on the card, and the first ones again after another', () => {
        const { container, pointer } = renderCanvas(withStops());
        const click = () => {
          press(cardAt(container, 10, 10).grip);
          pointer.up(30, 30);
        };
        expect(rest(container)).not.toBeNull();

        click();
        click();
        expect(rest(container)).toBeNull();

        click();
        click();
        expect(rest(container)).not.toBeNull();
      });

      it('does not count a drag as a click of a double-click', () => {
        const { container, pointer } = renderCanvas(withStops());
        press(cardAt(container, 10, 10).grip);
        pointer.move(130, 130);
        pointer.up(130, 130);
        press(cardAt(container, 10, 10).grip);
        pointer.up(30, 30);

        expect(rest(container)).not.toBeNull();
      });
    });

    describe('which cards show', () => {
      const cards = (container: HTMLElement) => container.querySelectorAll('[label="attribute-card"]');
      const badge = (container: HTMLElement, number: string) => container.querySelector(`pixitext[text="${number}"]`);

      it('shows the card of the selected waypoint only, and the number of the others', () => {
        const { container } = renderCanvas({ ...state(), attributeCardTarget: 'selected' });
        expect(cards(container)).toHaveLength(0);
        expect(badge(container, '0')).not.toBeNull();
        expect(badge(container, '1')).not.toBeNull();

        act(() => getAppState().selectNodes(['a']));
        expect(cards(container)).toHaveLength(1);
        expect(cardAt(container, 10, 10)).toBeDefined();
      });

      it('shows the card of a hovered waypoint until the pointer has left it for a moment', () => {
        vi.useFakeTimers();
        try {
          const { container, pointer } = renderCanvas({ ...state(), attributeCardTarget: 'selected_hover' });

          pointer.move(205, 50);
          expect(cardAt(container, 200, 50)).toBeDefined();

          pointer.move(400, 300);
          act(() => vi.advanceTimersByTime(1000));
          expect(cards(container)).toHaveLength(0);
        } finally {
          vi.useRealTimers();
        }
      });

      it('keeps the card while the pointer crosses over to it, and pins it with a click', () => {
        vi.useFakeTimers();
        try {
          const { container, pointer } = renderCanvas({
            ...state(),
            attributeCardTarget: 'selected_hover',
            attributeCardOffsets: { b: { x: 150, y: -150 } },
          });
          pointer.move(205, 50);
          const card = cardAt(container, 200, 50);

          // Between the marker and its card, away from every marker.
          pointer.move(260, 120);
          act(() => vi.advanceTimersByTime(100));
          fireEvent.pointerOver(card.grip);
          act(() => vi.advanceTimersByTime(1000));
          expect(cardAt(container, 200, 50)).toBeDefined();

          press(cardAt(container, 200, 50).grip);
          pointer.up(30, 30);
          fireEvent.pointerOut(cardAt(container, 200, 50).grip);
          pointer.move(400, 300);
          act(() => vi.advanceTimersByTime(1000));

          expect(getAppState().selectedNodeIds).toEqual(['b']);
          expect(cardAt(container, 200, 50)).toBeDefined();
        } finally {
          vi.useRealTimers();
        }
      });

      it('keeps the other cards where they are while a card shows for the hovered waypoint', () => {
        const { container, pointer } = renderCanvas({ ...state(), attributeCardTarget: 'selected_hover' });
        act(() => getAppState().selectNodes(['a']));
        const before = cardAt(container, 10, 10).position;

        pointer.move(205, 50);

        expect(cards(container)).toHaveLength(2);
        expect(cardAt(container, 10, 10).position).toEqual(before);
      });

      /** Waypoints `gap` m apart in a row; at the default zoom, 1 m is 1 px. */
      const row = (gap: number) => ({
        ...waypointTree(
          ['a', 'b', 'c'].map((id, i) => makeWaypoint(id, { transform: makeTransform(10 + i * gap, 10) })),
        ),
        showProperties: true,
        visibleAttributes: ['index', 'transform'],
      });
      /** Cards that show their rows, not only their header. */
      const fullCards = (container: HTMLElement) => container.querySelectorAll('pixitext[text="Transform"]');

      it('fits the detail of the cards to the room between waypoints', () => {
        const { container } = renderCanvas({ ...row(200), attributeCardDensity: 'auto' });
        expect(cards(container)).toHaveLength(3);
        expect(fullCards(container)).toHaveLength(3);

        act(() => useAppStore.setState(row(100)));
        expect(cards(container)).toHaveLength(3);
        expect(fullCards(container)).toHaveLength(0);

        act(() => useAppStore.setState(row(30)));
        expect(cards(container)).toHaveLength(0);
        expect(badge(container, '0')).not.toBeNull();
      });

      it('shows every card in full, or every card minimized, whatever the room', () => {
        const { container } = renderCanvas({ ...row(30), attributeCardDensity: 'full' });
        expect(cards(container)).toHaveLength(3);
        expect(fullCards(container)).toHaveLength(3);

        act(() => useAppStore.setState(row(200)));
        act(() => getAppState().setAttributeCardDensity('minimized'));
        expect(cards(container)).toHaveLength(3);
        expect(fullCards(container)).toHaveLength(0);
      });

      it('keeps the full card of the selected waypoint when there is no room', () => {
        const { container } = renderCanvas({ ...row(30), attributeCardDensity: 'auto' });
        act(() => getAppState().selectNodes(['a']));

        expect(cards(container)).toHaveLength(1);
        expect(fullCards(container)).toHaveLength(1);
        expect(cardAt(container, 10, 10)).toBeDefined();
      });
    });

    describe('while zooming', () => {
      /** Whether the card of the waypoint at (x, y) can be seen and picked. */
      const isShown = (container: HTMLElement, x: number, y: number) =>
        container.querySelector(`[label="attribute-card"][x="${x}"][y="${y}"]`)!.getAttribute('eventmode') !== 'none';
      const zoomIn = (viewport: HTMLElement) =>
        act(() => void fireEvent.wheel(viewport, { deltaY: -500, ...toScreen(0, 0) }));

      it('hides the cards until the zoom rests, except those of the selection', () => {
        vi.useFakeTimers();
        try {
          const { container, viewport } = renderCanvas(state());
          act(() => getAppState().selectNodes(['a']));

          zoomIn(viewport);
          expect(isShown(container, 10, 10)).toBe(true);
          expect(isShown(container, 200, 50)).toBe(false);

          zoomIn(viewport);
          act(() => vi.advanceTimersByTime(ZOOM_SETTLE_MS - 1));
          expect(isShown(container, 200, 50)).toBe(false);

          act(() => vi.advanceTimersByTime(1));
          expect(isShown(container, 10, 10)).toBe(true);
          expect(isShown(container, 200, 50)).toBe(true);
        } finally {
          vi.useRealTimers();
        }
      });

      it('keeps the selected cards where they followed the zoom once it rests', () => {
        vi.useFakeTimers();
        try {
          const { container, viewport } = renderCanvas(state());
          act(() => getAppState().selectNodes(['a']));

          zoomIn(viewport);
          const whileZooming = cardAt(container, 10, 10).position;
          act(() => vi.advanceTimersByTime(ZOOM_SETTLE_MS));
          expect(cardAt(container, 10, 10).position).toEqual(whileZooming);
        } finally {
          vi.useRealTimers();
        }
      });

      it(`hides every card when more than ${MAX_FOCUSED_CARDS} are selected`, () => {
        vi.useFakeTimers();
        try {
          const ids = Array.from({ length: MAX_FOCUSED_CARDS + 1 }, (_, i) => `w${i}`);
          const { container, viewport } = renderCanvas({
            ...state(),
            ...waypointTree(ids.map((id, i) => makeWaypoint(id, { transform: makeTransform(i * 300, 0) }))),
          });
          act(() => getAppState().selectNodes(ids));
          act(() => vi.advanceTimersByTime(100));

          zoomIn(viewport);
          expect(isShown(container, 0, 0)).toBe(false);
        } finally {
          vi.useRealTimers();
        }
      });
    });

    it('draws many cards a few per frame, showing the number of the waypoints whose card is still to come', () => {
      vi.useFakeTimers();
      try {
        const ids = Array.from({ length: 100 }, (_, i) => `w${i}`);
        const { container } = renderCanvas({
          ...state(),
          ...waypointTree(ids.map((id, i) => makeWaypoint(id, { transform: makeTransform(i * 300, 0) }))),
        });
        const drawn = () => container.querySelectorAll('[label="attribute-card"]').length;
        const first = drawn();
        expect(first).toBeGreaterThan(0);
        expect(first).toBeLessThan(100);
        expect(container.querySelector('pixitext[text="99"]')).not.toBeNull();

        for (let frame = 0; frame < 5; frame++) act(() => vi.advanceTimersByTime(20));
        expect(drawn()).toBe(100);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('fit to maps', () => {
    it('frames both the maps and every waypoint, including ones added after the map', () => {
      const { viewport } = renderCanvas(
        layerStackState(makeMap('m', { width: 100, height: 100, info: { resolution: 0.1, origin: [0, 0, 0] } })),
      );
      // A waypoint far outside the map, nested in a group, added after the map was loaded.
      act(() =>
        useAppStore.setState(
          waypointTree([makeGroup('g', ['far']), makeWaypoint('far', { transform: makeTransform(200, 200) })]),
        ),
      );

      act(() => getAppState().triggerFitToMaps());
      selectTool('add_point');
      // Screen coordinates: after fitting, the viewport is no longer the identity transform.
      fireEvent.pointerDown(viewport, { button: 0, pointerId: 1, clientX: 400, clientY: 400 });

      // The screen centre now shows the centre of map (0..10) ∪ waypoint (200): about (100, 100).
      const placed = Object.values(getAppState().nodes).find((n) => n.id !== 'far' && n.type === 'manual')!;
      expect(placed.transform!.x).toBeCloseTo(100, 0);
      expect(placed.transform!.y).toBeCloseTo(100, 0);
    });
  });

  describe('panning and zooming', () => {
    /** Drags the empty canvas 50 px right and 30 px down with the select tool. */
    const panRightAndDown = (pointer: ReturnType<typeof renderCanvas>['pointer']) => {
      pointer.down(0, 0);
      pointer.move(50, -30);
      pointer.up(50, -30);
    };
    const placeWaypointAt = (pointer: ReturnType<typeof renderCanvas>['pointer'], x: number, y: number) => {
      selectTool('add_point');
      pointer.down(x, y);
      pointer.up(x, y);
      selectTool('select');
      const { rootNodeIds, nodes } = getAppState();
      return nodes[rootNodeIds[rootNodeIds.length - 1]].transform!;
    };

    it('places a waypoint at the world point under the pointer after the map was dragged', () => {
      const { pointer } = renderCanvas();
      panRightAndDown(pointer);

      // Screen (500, 300) showed world (100, 100); the map moved by (+50, +30) px under it.
      expect(placeWaypointAt(pointer, 100, 100)).toMatchObject({ x: 50, y: 130 });
    });

    it('zooms about the pointer from where the map was dragged to', () => {
      const { pointer, viewport } = renderCanvas();
      panRightAndDown(pointer);

      act(() => void fireEvent.wheel(viewport, { deltaY: -1000, ...toScreen(100, 100) })); // 2x

      // The world point under the pointer stays put, and 100 px to its right is now 50 m away.
      expect(placeWaypointAt(pointer, 100, 100)).toMatchObject({ x: 50, y: 130 });
      expect(placeWaypointAt(pointer, 200, 100)).toMatchObject({ x: 100, y: 130 });
      expect(getAppState().mapScale).toBe(2);
    });
  });

  describe('select tool', () => {
    // MapCanvas has a "click on empty space clears the selection" branch, but a press in select
    // mode always starts panning, so a real click (down + up) never reaches it. Pending a spec
    // decision on whether a click without movement should deselect.
    it.todo('clears the selection when empty space is clicked without dragging');
  });

  describe('rectangle plugin input', () => {
    const areaPlugin = makePlugin('gen', {
      inputs: [{ id: 'area', name: 'area', label: 'Area', type: 'rectangle', required: true }],
    });
    const area = { center: { x: 0, y: 0 }, width: 200, height: 100, yaw: 0 };

    // Selecting a plugin clears its interaction data, so place the rectangle afterwards.
    const activateWithArea = (tool: AppState['activeTool']) =>
      act(() => {
        getAppState().setActivePlugin('gen');
        getAppState().setActiveTool(tool);
        getAppState().updatePluginInteractionData('area', area);
      });

    it.each(['select', 'add_generator'] as const)('resizes the rectangle by dragging a corner (%s tool)', (tool) => {
      const { pointer } = renderCanvas({ plugins: { gen: areaPlugin } });
      activateWithArea(tool);

      pointer.down(100, -50); // bottom-right corner on screen
      pointer.move(150, -80);
      pointer.up(150, -80);

      const resized = getAppState().pluginInteractionData.area;
      expect(resized.width).toBeGreaterThan(200);
      expect(resized.height).toBeGreaterThan(100);
    });

    it('rotates the rectangle with the handle above its top edge', () => {
      const { pointer } = renderCanvas({ plugins: { gen: areaPlugin } });
      activateWithArea('add_generator');

      pointer.down(0, 70); // 50 (half height) + 20 px handle offset at zoom 1
      pointer.move(-70, 0);
      pointer.up(-70, 0);

      expect(getAppState().pluginInteractionData.area.yaw).not.toBe(0);
    });
  });

  describe('generator input', () => {
    it('records a clicked point for the active plugin input', () => {
      const plugin = makePlugin('gen', {
        inputs: [{ id: 'start', name: 'start', label: 'Start', type: 'point', required: true }],
      });
      const { pointer } = renderCanvas({ plugins: { gen: plugin } });
      act(() => {
        getAppState().setActivePlugin('gen');
        getAppState().setActiveTool('add_generator');
      });

      pointer.down(25, -40);
      pointer.up(25, -40);

      expect(getAppState().pluginInteractionData.start).toMatchObject({ x: 25, y: -40 });
    });

    const activate = (inputs: PluginInputDef[]) => {
      const view = renderCanvas({ plugins: { gen: makePlugin('gen', { inputs }) } });
      act(() => {
        getAppState().setActivePlugin('gen');
        getAppState().setActiveTool('add_generator');
      });
      return view;
    };

    it('turns a placed point toward where the pointer is dragged', () => {
      const { pointer } = activate([{ id: 'start', name: 'start', label: 'Start', type: 'point' }]);

      pointer.down(25, -40);
      pointer.move(25, 10);
      pointer.up(25, 10);

      const start = getAppState().pluginInteractionData.start;
      expect(start).toMatchObject({ x: 25, y: -40 });
      expect(quaternionToYaw(start)).toBeCloseTo(Math.PI / 2, 5);
    });

    it('draws a rectangle input by dragging', () => {
      const { pointer } = activate([{ id: 'area', name: 'area', label: 'Area', type: 'rectangle' }]);

      pointer.down(-100, -50);
      pointer.move(100, 50);
      pointer.up(100, 50);

      expect(getAppState().pluginInteractionData.area).toMatchObject({
        center: { x: 0, y: 0 },
        width: 200,
        height: 100,
        yaw: 0,
      });
    });

    describe('a waypoint input', () => {
      const activateWithWaypoints = () => {
        const plugin = makePlugin('gen', { inputs: [{ id: 'from', name: 'from', label: 'From', type: 'waypoint' }] });
        const view = renderCanvas({
          plugins: { gen: plugin },
          ...waypointTree([
            makeWaypoint('a', { transform: makeTransform(0, 0, 0) }),
            makeGroup('g', ['in-group']),
            makeWaypoint('in-group', { transform: makeTransform(-100, 0, 0) }),
            makeWaypoint('b', { transform: makeTransform(100, 0, 0) }),
          ]),
        });
        act(() => {
          getAppState().setActivePlugin('gen');
          getAppState().setActiveTool('add_generator');
        });
        return view;
      };

      it('takes the root-level waypoint clicked on, by its place among the root items', () => {
        const { pointer } = activateWithWaypoints();

        pointer.down(103, 2);
        pointer.up(103, 2);

        expect(getAppState().pluginInteractionData.from).toBe(2);
      });

      it('takes no coordinates when the click is away from a waypoint or on one inside a group', () => {
        const { pointer } = activateWithWaypoints();

        pointer.down(50, 50);
        pointer.up(50, 50);
        pointer.down(-100, 0);
        pointer.up(-100, 0);

        expect(getAppState().pluginInteractionData.from).toBeUndefined();
      });
    });

    describe('a list of points', () => {
      const pointsInput: PluginInputDef[] = [{ id: 'stops', name: 'stops', label: 'Stops', type: 'points' }];

      it('adds a point with each click, moves one by dragging it, and removes one with a right-click', () => {
        const { pointer } = activate(pointsInput);
        const stops = () => getAppState().pluginInteractionData.stops;

        pointer.down(0, 0);
        pointer.up(0, 0);
        pointer.down(100, 0);
        pointer.up(100, 0);
        expect(stops()).toMatchObject([
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ]);

        pointer.down(100, 0);
        pointer.move(100, 60);
        pointer.up(100, 60);
        expect(stops()).toMatchObject([
          { x: 0, y: 0 },
          { x: 100, y: 60 },
        ]);

        pointer.down(0, 0, { button: 2 });
        expect(stops()).toMatchObject([{ x: 100, y: 60 }]);
      });

      it('turns a new point toward the drag when the input has headings', () => {
        const { pointer } = activate([{ ...pointsInput[0], allow_yaw: true }]);

        pointer.down(0, 0);
        pointer.move(-50, 0);
        pointer.up(-50, 0);

        const [stop] = getAppState().pluginInteractionData.stops;
        expect(stop).toMatchObject({ x: 0, y: 0 });
        expect(Math.abs(quaternionToYaw(stop))).toBeCloseTo(Math.PI, 5);
      });
    });
  });
  describe('editing the inputs of a generator on the canvas', () => {
    // The generated waypoint `p` sits right on the `goal` input, as a route's first point often does.
    const p = makeWaypoint('p', { transform: makeTransform(50, 20) });
    const inputs: PluginInputDef[] = [
      { id: 'goal', name: 'goal', label: 'Goal', type: 'point' },
      { id: 'area', name: 'area', label: 'Area', type: 'rectangle' },
      { id: 'stops', name: 'stops', label: 'Stops', type: 'points' },
    ];
    const goal = { x: 50, y: 20, qx: 0, qy: 0, qz: 0, qw: 1 };
    const area = { center: { x: -200, y: -200 }, width: 100, height: 50, yaw: 0 };
    const stops = [
      { x: 200, y: 0 },
      { x: 250, y: 0 },
    ];

    function editInputs(inputKey = 'goal', state: Partial<AppState> = {}) {
      const view = renderCanvas(
        {
          ...waypointTree([makeGenerator('gen', [p]), p, makeWaypoint('w', { transform: makeTransform(-50, -50) })]),
          plugins: { gen: makePlugin('gen', { inputs }) },
          ...state,
        },
        { withShortcuts: true },
      );
      act(() => {
        getAppState().selectNodes(['gen']);
        getAppState().transitionToMode({ mode: 'generator_input_edit', nodeId: 'gen', inputKey });
        // The inspector of the generator loads these from what the output was made with.
        getAppState().updatePluginInteractionData('goal', goal);
        getAppState().updatePluginInteractionData('area', area);
        getAppState().updatePluginInteractionData('stops', stops);
      });
      return view;
    }
    const data = () => getAppState().pluginInteractionData;

    it('moves the point input even where a generated waypoint lies under it, leaving the waypoint alone', () => {
      const { pointer, container } = editInputs();

      fireEvent.pointerDown(waypointAt(container, 50, 20), { button: 0, pointerId: 1, ...toScreen(50, 20) });
      pointer.move(80, 60);
      pointer.up(80, 60);

      expect(data().goal).toMatchObject({ x: 80, y: 60, qz: 0, qw: 1 });
      expect(getAppState().nodes.p.transform).toMatchObject({ x: 50, y: 20 });
      expect(getAppState().selectedNodeIds).toEqual(['gen']);
      expect(getAppState().appMode.mode).toBe('generator_input_edit');
      // The project itself did not change: the inputs take effect when the generator is regenerated.
      expect(getAppState().historyPast).toHaveLength(0);
    });

    it('shows with the cursor what a press grabs, and gives the cursor back to the tool when editing ends', () => {
      const { pointer, viewport } = editInputs();
      const hover = (x: number, y: number) => {
        pointer.move(x, y, { buttons: 0 });
        return viewport.style.cursor;
      };

      expect(hover(50, 20)).toBe('move'); // the point, over the waypoint under it
      expect(hover(82, 20)).toBe('grab'); // the heading handle
      expect(hover(-200, -200)).toBe('move'); // inside the rectangle
      expect(hover(-150, -175)).toBe('nesw-resize'); // its top-right corner
      expect(hover(-50, -50)).toBe('crosshair'); // the other waypoint: a press places the input anew

      pointer.down(50, 20);
      pointer.move(60, 20);
      expect(viewport.style.cursor).toBe('grabbing');
      pointer.up(60, 20);
      expect(viewport.style.cursor).toBe('move');

      escape();
      expect(getAppState().appMode.mode).toBe('select');
      expect(viewport.style.cursor).toBe('');
    });

    it('turns the point with the handle along its heading', () => {
      const { pointer } = editInputs();

      pointer.down(82, 20); // 32 px ahead of the point at zoom 1
      pointer.move(50, 80);
      pointer.up(50, 80);

      expect(data().goal).toMatchObject({ x: 50, y: 20 });
      expect(quaternionToYaw(data().goal)).toBeCloseTo(Math.PI / 2, 5);
    });

    it('places the point again where empty space is pressed, turned toward the drag', () => {
      const { pointer } = editInputs();

      pointer.down(-100, 100);
      pointer.move(-150, 100);
      pointer.up(-150, 100);

      expect(data().goal).toMatchObject({ x: -100, y: 100 });
      expect(Math.abs(quaternionToYaw(data().goal))).toBeCloseTo(Math.PI, 5);
    });

    it('places the input being edited, not a waypoint or an annotation pressed on', () => {
      const { pointer, container } = editInputs('goal', {
        annotationObjects: { ann: makePointAnnotation('ann', { x: 0, y: -100 }) },
        annotationOrder: ['ann'],
        rootAnnotationIds: ['ann'],
      });

      fireEvent.pointerDown(waypointAt(container, -50, -50), { button: 0, pointerId: 1, ...toScreen(-50, -50) });
      pointer.up(-50, -50);
      expect(data().goal).toMatchObject({ x: -50, y: -50 });

      fireEvent.pointerDown(waypointAt(container, 0, -100), { button: 0, pointerId: 1, ...toScreen(0, -100) });
      pointer.move(10, -90);
      pointer.up(10, -90);
      expect(data().goal).toMatchObject({ x: 0, y: -100 });

      const { nodes, annotationObjects, selectedNodeIds, selectedAnnotationIds } = getAppState();
      expect(nodes.w.transform).toMatchObject({ x: -50, y: -50 });
      expect(annotationObjects.ann).toMatchObject({ x: 0, y: -100 });
      expect(selectedNodeIds).toEqual(['gen']);
      expect(selectedAnnotationIds).toEqual([]);
    });

    it('moves a rectangle by its inside and draws it anew on empty space', () => {
      const { pointer } = editInputs('area');

      pointer.down(-200, -200);
      pointer.move(-150, -180);
      pointer.up(-150, -180);
      expect(data().area).toMatchObject({ center: { x: -150, y: -180 }, width: 100, height: 50 });

      pointer.down(100, 100);
      pointer.move(160, 140);
      pointer.up(160, 140);
      expect(data().area).toMatchObject({ center: { x: 130, y: 120 }, width: 60, height: 40, yaw: 0 });
    });

    it('adds a point to a list on empty space, moves one by dragging it and removes one with a right-click', () => {
      const { pointer } = editInputs('stops');

      pointer.down(300, 0);
      pointer.up(300, 0);
      pointer.down(250, 0);
      pointer.move(250, 40);
      pointer.up(250, 40);
      pointer.down(200, 0, { button: 2 });

      expect(data().stops).toMatchObject([
        { x: 250, y: 40 },
        { x: 300, y: 0 },
      ]);
    });

    it('puts the input back when Escape is pressed mid-drag, and ends editing on the next Escape', () => {
      const { pointer } = editInputs();

      pointer.down(50, 20);
      pointer.move(90, 90);
      escape();
      pointer.up(90, 90);
      expect(data().goal).toEqual(goal);
      expect(getAppState().appMode.mode).toBe('generator_input_edit');

      escape();
      expect(getAppState().appMode.mode).toBe('select');
      expect(getAppState().selectedNodeIds).toEqual(['gen']);
    });

    it('keeps the edited inputs after editing ends, for the inspector to regenerate with', () => {
      const { pointer } = editInputs();

      pointer.down(50, 20);
      pointer.move(90, 90);
      pointer.up(90, 90);
      escape();

      expect(data().goal).toMatchObject({ x: 90, y: 90 });
    });

    it('undoes and redoes the edits of the inputs one drag at a time, leaving the project history alone', () => {
      const { pointer } = editInputs();
      act(() => getAppState().updateNode('w', { name: 'renamed' }));
      const projectSteps = getAppState().historyPast.length;

      pointer.down(50, 20);
      pointer.move(60, 20);
      pointer.up(60, 20);
      pointer.down(60, 20);
      pointer.move(70, 20);
      pointer.up(70, 20);

      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      expect(data().goal).toMatchObject({ x: 60, y: 20 });
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      expect(data().goal).toMatchObject({ x: 50, y: 20 });
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      expect(data().goal).toMatchObject({ x: 50, y: 20 });
      expect(getAppState().nodes.w.name).toBe('renamed');
      expect(getAppState().historyPast).toHaveLength(projectSteps);

      fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
      expect(data().goal).toMatchObject({ x: 60, y: 20 });
    });

    it('does not delete, cut or duplicate the generator with the keyboard meanwhile', () => {
      editInputs();

      fireEvent.keyDown(window, { key: 'Delete' });
      fireEvent.keyDown(window, { key: 'Backspace' });
      fireEvent.keyDown(window, { key: 'x', ctrlKey: true });
      fireEvent.keyDown(window, { key: 'd', ctrlKey: true });

      expect(getAppState().rootNodeIds).toEqual(['gen', 'w']);
      expect(getAppState().appMode.mode).toBe('generator_input_edit');
    });

    it('ends editing once something else is selected', () => {
      editInputs();

      act(() => getAppState().selectNodes(['w']));

      expect(getAppState().appMode.mode).toBe('select');
      expect(getAppState().selectedNodeIds).toEqual(['w']);
    });

    it('does not mark the reference pose of the generator meanwhile', () => {
      const { container } = editInputs();
      // Away from the marker, which sits at the centre of the generated waypoint while the generator is selected.
      act(() => getAppState().updatePluginInteractionData('goal', { ...goal, x: 0, y: 100 }));
      const markerAt = () => container.querySelector('pixigraphics[x="50"][y="20"]');
      expect(markerAt()).toBeNull();

      escape();
      expect(markerAt()).not.toBeNull();
    });
  });

  describe('a gesture aborted midway', () => {
    /** Nothing of the aborted gesture is left: no undo step and no transaction left open. */
    const expectNothingRecorded = () => {
      expect(getAppState().historyPast).toHaveLength(0);
      expect(getAppState().historyTransactionDepth).toBe(0);
    };
    const pickableAt = waypointAt;

    it('leaves no undo step for a waypoint only clicked, not moved', () => {
      const { pointer, container } = renderCanvas(
        waypointTree([makeWaypoint('a', { transform: makeTransform(10, 20) })]),
      );

      fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.up(10, 20);

      expectNothingRecorded();
    });

    it('lets undo revert the step before a waypoint drag aborted by undo', () => {
      const { pointer, container } = renderCanvas(
        waypointTree([makeWaypoint('a', { transform: makeTransform(10, 20) })]),
      );
      act(() => getAppState().updateNode('a', { name: 'renamed' }));

      fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.move(40, 60);
      expect(getAppState().nodes.a.transform).toMatchObject({ x: 40, y: 60 });
      act(() => getAppState().undo());

      expect(getAppState().nodes.a).toMatchObject({ name: 'a', transform: { x: 10, y: 20 } });
      expectNothingRecorded();
    });

    it('puts a dragged waypoint back when the pointer is cancelled', () => {
      const { pointer, container, viewport } = renderCanvas(
        waypointTree([makeWaypoint('a', { transform: makeTransform(10, 20) })]),
      );

      fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
      pointer.move(40, 60);
      fireEvent.pointerCancel(viewport, { pointerId: 1 });

      expect(getAppState().nodes.a.transform).toMatchObject({ x: 10, y: 20 });
      expectNothingRecorded();
    });

    describe('annotations', () => {
      const withAnnotations = () => ({
        annotationObjects: {
          p: makePointAnnotation('p', { x: 10, y: 20 }),
          r: makeRectAnnotation('r', { cx: -100, cy: -100, width: 20, height: 20 }),
        },
        annotationOrder: ['p', 'r'],
        rootAnnotationIds: ['p', 'r'],
      });

      it('puts a moved annotation back on Escape', () => {
        const { pointer, container } = renderCanvas(withAnnotations());

        fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(60, 70);
        expect(getAppState().annotationObjects.p).toMatchObject({ x: 60, y: 70 });
        escape();
        pointer.up(60, 70);

        expect(getAppState().annotationObjects.p).toMatchObject({ x: 10, y: 20 });
        expectNothingRecorded();
      });

      it('puts a moved annotation back when the pointer capture is lost', () => {
        const { pointer, container, viewport } = renderCanvas(withAnnotations());

        fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(60, 70);
        fireEvent.lostPointerCapture(viewport, { pointerId: 1 });

        expect(getAppState().annotationObjects.p).toMatchObject({ x: 10, y: 20 });
        expectNothingRecorded();
      });

      it('undoes a move in one step, and the next move after an Escape too', () => {
        const { pointer, container } = renderCanvas(withAnnotations());
        fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(60, 70);
        escape();
        pointer.up(60, 70);

        fireEvent.pointerDown(pickableAt(container, 10, 20), { button: 0, pointerId: 1, ...toScreen(10, 20) });
        pointer.move(30, 20);
        pointer.move(40, 20);
        pointer.up(40, 20);
        expect(getAppState().historyPast).toHaveLength(1);
        act(() => getAppState().undo());

        expect(getAppState().annotationObjects.p).toMatchObject({ x: 10, y: 20 });
      });

      it('puts a rotated annotation back on Escape', () => {
        const { pointer, container } = renderCanvas(withAnnotations());
        act(() => getAppState().selectAnnotationObjects(['r']));
        const rotateHandle = container.querySelector('pixigraphics[cursor="grab"]')!;

        fireEvent.pointerDown(rotateHandle, { button: 0, pointerId: 1, ...toScreen(-70, -100) });
        pointer.move(-100, -50);
        expect((getAppState().annotationObjects.r as { angle: number }).angle).toBeCloseTo(Math.PI / 2);
        escape();

        expect(getAppState().annotationObjects.r).toMatchObject({ angle: 0 });
        expectNothingRecorded();
      });
    });

    describe('export regions', () => {
      const withRegion = () => ({
        exportRegions: [
          {
            id: 'r',
            name: 'Region 1',
            rect: { x: 0, y: 0, width: 100, height: 50 },
            visible: true,
            layerVisibility: {},
          },
        ],
      });
      const regionBody = (container: HTMLElement) =>
        container.querySelector('pixicontainer[zindex="1001"] > pixigraphics[eventmode="dynamic"]')!;

      it('puts a moved region back on Escape', () => {
        const { pointer, container } = renderCanvas(withRegion());
        selectTool('add_export_region');

        fireEvent.pointerDown(regionBody(container), { button: 0, pointerId: 1, ...toScreen(50, 25) });
        pointer.move(150, 125);
        expect(getAppState().exportRegions[0].rect).toMatchObject({ x: 100, y: 100 });
        escape();

        expect(getAppState().exportRegions[0].rect).toEqual({ x: 0, y: 0, width: 100, height: 50 });
        expectNothingRecorded();
      });

      it('undoes a whole move in one step', () => {
        const { pointer, container } = renderCanvas(withRegion());
        selectTool('add_export_region');

        fireEvent.pointerDown(regionBody(container), { button: 0, pointerId: 1, ...toScreen(50, 25) });
        pointer.move(100, 25);
        pointer.move(150, 125);
        pointer.up(150, 125);
        expect(getAppState().exportRegions[0].rect).toMatchObject({ x: 100, y: 100 });
        act(() => getAppState().undo());

        expect(getAppState().exportRegions[0].rect).toEqual({ x: 0, y: 0, width: 100, height: 50 });
      });

      it('leaves nothing behind when a region being drawn is discarded with Escape', () => {
        const { pointer } = renderCanvas();
        selectTool('add_export_region');

        pointer.down(100, 100);
        pointer.move(200, 0);
        escape();

        expectNothingRecorded();
      });
    });

    describe('shapes of a hand-drawn layer', () => {
      const shape = { id: 's', type: 'rect', cx: 30, cy: 40, width: 10, height: 10, angle: 0, fillValue: 0 } as const;
      const editing = () => ({
        ...layerStackState(makeManualCustomLayer('wall', { editObjects: [shape] })),
        activeCustomLayerId: 'wall',
        isMapEditMode: true,
        mapEditSubTool: 'select' as const,
      });

      it('puts a moved shape back on Escape', () => {
        const { pointer, container } = renderCanvas(editing());

        fireEvent.pointerDown(pickableAt(container, 30, 40), { button: 0, pointerId: 1, ...toScreen(30, 40) });
        pointer.move(80, 90);
        const [moved] = getAppState().customLayers;
        expect(moved.type === 'manual' && moved.editObjects[0]).toMatchObject({ cx: 80, cy: 90 });
        escape();

        const [layer] = getAppState().customLayers;
        expect(layer.type === 'manual' && layer.editObjects[0]).toMatchObject({ cx: 30, cy: 40 });
        expectNothingRecorded();
      });

      it('undoes a whole move in one step', () => {
        const { pointer, container } = renderCanvas(editing());

        fireEvent.pointerDown(pickableAt(container, 30, 40), { button: 0, pointerId: 1, ...toScreen(30, 40) });
        pointer.move(50, 40);
        pointer.move(80, 90);
        pointer.up(80, 90);
        expect(getAppState().historyPast).toHaveLength(1);
        act(() => getAppState().undo());

        const [layer] = getAppState().customLayers;
        expect(layer.type === 'manual' && layer.editObjects[0]).toMatchObject({ cx: 30, cy: 40 });
      });

      describe('rotating a rectangle', () => {
        const rotating = () => ({
          ...editing(),
          selection: { type: 'layers' as const, ids: ['wall'], selectedObjectId: 's' },
          selectedEditObjectId: 's',
        });
        const angleOfShape = () => {
          const [layer] = getAppState().customLayers;
          return layer.type === 'manual' ? (layer.editObjects[0] as { angle: number }).angle : NaN;
        };
        const grabHandle = (container: HTMLElement) =>
          fireEvent.pointerDown(container.querySelector('pixigraphics[cursor="grab"]')!, {
            button: 0,
            pointerId: 1,
            ...toScreen(30, 60),
          });

        it('undoes a whole rotation in one step', () => {
          const { pointer, container } = renderCanvas(rotating());

          grabHandle(container);
          pointer.move(60, 40);
          pointer.move(60, 70);
          pointer.up(60, 70);
          expect(angleOfShape()).toBeCloseTo(Math.PI / 4, 5);
          expect(getAppState().historyPast).toHaveLength(1);
          act(() => getAppState().undo());

          expect(angleOfShape()).toBe(0);
        });

        it('puts a rotated rectangle back on Escape', () => {
          const { pointer, container } = renderCanvas(rotating());

          grabHandle(container);
          pointer.move(60, 70);
          expect(angleOfShape()).toBeCloseTo(Math.PI / 4, 5);
          escape();

          expect(angleOfShape()).toBe(0);
          expectNothingRecorded();
        });
      });

      describe.each(['rect', 'circle', 'line', 'freehand'] as const)('drawing a %s', (tool) => {
        const objectsOf = getEditObjects;
        const drawing = () => ({ ...editing(), mapEditSubTool: tool });

        it('undoes the drawing in one step, and redoes it', () => {
          const { pointer } = renderCanvas(drawing());

          pointer.down(-50, -50);
          pointer.move(-40, -40);
          pointer.move(-20, -20);
          pointer.up(-20, -20);
          expect(objectsOf('wall')).toHaveLength(2);
          expect(getAppState().historyPast).toHaveLength(1);

          act(() => getAppState().undo());
          expect(objectsOf('wall')).toEqual([shape]);
          act(() => getAppState().redo());
          expect(objectsOf('wall')).toHaveLength(2);
        });

        it('removes the layer it had to create along with the drawing', () => {
          const { pointer } = renderCanvas({ isMapEditMode: true, mapEditSubTool: tool });

          pointer.down(-50, -50);
          pointer.move(-20, -20);
          pointer.up(-20, -20);
          expect(getAppState().customLayers).toHaveLength(1);
          expect(getAppState().historyPast).toHaveLength(1);
          act(() => getAppState().undo());

          expect(getAppState().customLayers).toHaveLength(0);
          expect(getAppState().activeCustomLayerId).toBeNull();
        });

        it('discards the drawing and the layer it created on Escape', () => {
          const { pointer } = renderCanvas({ isMapEditMode: true, mapEditSubTool: tool });

          pointer.down(-50, -50);
          pointer.move(-20, -20);
          expect(getAppState().customLayers).toHaveLength(1);
          escape();
          pointer.up(-20, -20);

          expect(getAppState().customLayers).toHaveLength(0);
          expectNothingRecorded();
        });
      });

      describe.each(['rect', 'circle', 'line'] as const)('a %s too small to keep', (tool) => {
        it('takes back the layer it created and records nothing', () => {
          const { pointer } = renderCanvas({ isMapEditMode: true, mapEditSubTool: tool });

          pointer.down(-50, -50);
          pointer.up(-50, -50);

          expect(getAppState().customLayers).toHaveLength(0);
          expectNothingRecorded();
        });
      });
    });
  });

  describe('editing a hand-drawn layer', () => {
    const rect = (id: string, cx: number, cy: number) =>
      ({ id, type: 'rect', cx, cy, width: 20, height: 20, angle: 0, fillValue: 0 }) as const;
    const editingWallNextToOther = (mapEditSubTool: AppState['mapEditSubTool'] = 'rect') =>
      ({
        ...layerStackState(
          makeManualCustomLayer('wall', { editObjects: [rect('w', 30, 40)] }),
          makeManualCustomLayer('other', { editObjects: [rect('o', 100, 0)] }),
        ),
        appMode: {
          mode: 'custom_layer_edit',
          targetLayerId: 'wall',
          subTool: mapEditSubTool,
          fillValue: 0,
          brushSize: 10,
        },
        selection: { type: 'layers', ids: ['wall'], selectedObjectId: null },
        activeCustomLayerId: 'wall',
        isMapEditMode: true,
        mapEditSubTool,
      }) satisfies Partial<AppState>;
    const shapeDrawnAt = (container: HTMLElement, x: number, y: number) => {
      const el = container.querySelector(`pixicontainer[x="${x}"][y="${y}"] > pixigraphics`);
      if (!el) throw new Error(`No shape drawn at (${x}, ${y})`);
      return el;
    };
    const pressShape = (container: HTMLElement, x: number, y: number) =>
      fireEvent.pointerDown(shapeDrawnAt(container, x, y), { button: 0, pointerId: 1, ...toScreen(x, y) });

    it('starts editing with no shape picked, even one picked from the object list beforehand', () => {
      renderCanvas({
        ...layerStackState(makeManualCustomLayer('wall', { editObjects: [rect('w', 30, 40)] })),
        selection: { type: 'layers', ids: ['wall'], selectedObjectId: 'w' },
        activeCustomLayerId: 'wall',
        selectedEditObjectId: 'w',
        mapEditSubTool: 'rect',
      });

      act(() => getAppState().setMapEditMode(true));

      expect(getAppState().isMapEditMode).toBe(true);
      expect(getAppState().selectedEditObjectId).toBeNull();
      expect(getAppState().activeCustomLayerId).toBe('wall');
    });

    describe('with a drawing tool', () => {
      it('draws a new shape even when the press lands on an existing one, and leaves it unselected', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('rect'));
        expect(shapeDrawnAt(container, 30, 40)).toHaveAttribute('eventmode', 'none');

        pressShape(container, 30, 40);
        pointer.move(80, 90);
        pointer.up(80, 90);

        expect(getEditObjects('wall')).toHaveLength(2);
        expect(getEditObjects('wall')[0]).toEqual(rect('w', 30, 40));
        expect(getAppState().selectedEditObjectId).toBeNull();
      });

      it('leaves the shapes of another hand-drawn layer alone and draws on the layer being edited', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('rect'));

        pressShape(container, 100, 0);
        pointer.move(150, 50);
        pointer.up(150, 50);

        expect(getAppState().activeCustomLayerId).toBe('wall');
        expect(getEditObjects('other')).toEqual([rect('o', 100, 0)]);
        expect(getEditObjects('wall')).toHaveLength(2);
      });
    });

    describe('with the polyline tool', () => {
      const polylines = () => getEditObjects('wall').filter((o) => o.type === 'polyline');
      const click = (pointer: ReturnType<typeof renderCanvas>['pointer'], x: number, y: number) => {
        pointer.down(x, y);
        pointer.up(x, y);
      };
      const doubleClickAt = (
        { pointer, viewport }: Pick<ReturnType<typeof renderCanvas>, 'pointer' | 'viewport'>,
        x: number,
        y: number,
      ) => {
        click(pointer, x, y);
        click(pointer, x, y);
        fireEvent.doubleClick(viewport, { button: 0, ...toScreen(x, y) });
      };

      it('joins the clicked points, finishing on a double-click without repeating the last one', () => {
        const canvas = renderCanvas({ ...editingWallNextToOther('polyline'), mapEditLineWidth: 0.2 });

        click(canvas.pointer, 0, 0);
        click(canvas.pointer, 100, 0);
        doubleClickAt(canvas, 100, 100);

        expect(polylines()).toHaveLength(1);
        expect(polylines()[0]).toMatchObject({
          fillValue: 0,
          lineWidth: 0.2,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
          ],
        });
        expect(getAppState().selectedEditObjectId).toBeNull();
      });

      it('takes the whole polyline back with one undo', () => {
        const canvas = renderCanvas(editingWallNextToOther('polyline'));

        click(canvas.pointer, 0, 0);
        click(canvas.pointer, 100, 0);
        doubleClickAt(canvas, 100, 100);
        expect(getAppState().historyPast).toHaveLength(1);
        act(() => getAppState().undo());

        expect(polylines()).toEqual([]);
      });

      it('finishes on Enter, and Backspace takes back the last point without deleting anything else', () => {
        const { pointer } = renderCanvas(editingWallNextToOther('polyline'), { withShortcuts: true });
        // Were Backspace to reach the global shortcut, it would offer to delete the selected layer.
        const askToDelete = vi.spyOn(DialogAPI, 'ask').mockResolvedValue(true);

        click(pointer, 0, 0);
        click(pointer, 100, 0);
        click(pointer, 100, 100);
        fireEvent.keyDown(window, { key: 'Backspace' });
        fireEvent.keyDown(window, { key: 'Enter' });

        expect(polylines()[0].type === 'polyline' && polylines()[0].points).toEqual([
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ]);
        expect(getEditObjects('wall')).toHaveLength(2);
        expect(askToDelete).not.toHaveBeenCalled();
        expect(getAppState().customLayers.map((l) => l.id)).toEqual(['wall', 'other']);
      });

      it.each([
        ['Escape', () => escape()],
        ['switching to another tool', () => act(() => getAppState().setMapEditSubTool('rect'))],
        ['leaving the editor', () => act(() => getAppState().setMapEditMode(false))],
        ['undo', () => act(() => getAppState().undo())],
      ])('throws away a polyline still being drawn on %s, leaving nothing behind', (_, discard) => {
        const { pointer } = renderCanvas(editingWallNextToOther('polyline'));
        click(pointer, 0, 0);
        click(pointer, 100, 0);

        discard();

        expect(polylines()).toEqual([]);
        expect(getAppState().historyPast).toEqual([]);
      });

      it('stops panning once the middle button is found released, even if it was let go outside the canvas', () => {
        const canvas = renderCanvas(editingWallNextToOther('polyline'));
        click(canvas.pointer, 0, 0);

        canvas.pointer.down(0, 0, { button: 1 });
        canvas.pointer.move(50, 50, { button: 1, buttons: 4 });
        // Released over a side panel: the canvas never sees the pointerup, only later moves with no button.
        canvas.pointer.move(250, 250, { buttons: 0 });
        canvas.pointer.move(300, 300, { buttons: 0 });
        // The view moved by (50, 50) only: screen (150, 50) is world (100, 0).
        doubleClickAt(canvas, 150, 50);

        expect(polylines()[0].type === 'polyline' && polylines()[0].points).toEqual([
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ]);
      });

      it('keeps the points placed so far while the map is panned with the middle button', () => {
        const canvas = renderCanvas(editingWallNextToOther('polyline'));
        // As in a browser: a pointer captured during a press is let go when the button is released.
        let captured = false;
        vi.spyOn(canvas.viewport, 'setPointerCapture').mockImplementation(() => void (captured = true));
        click(canvas.pointer, 0, 0);

        canvas.pointer.down(0, 0, { button: 1 });
        canvas.pointer.move(50, 50, { button: 1, buttons: 4 });
        canvas.pointer.up(50, 50, { button: 1 });
        if (captured) fireEvent.lostPointerCapture(canvas.viewport, { pointerId: 1 });
        // The view moved by (50, 50) on screen: screen (150, 50) is now world (100, 0).
        doubleClickAt(canvas, 150, 50);

        expect(polylines()).toHaveLength(1);
        expect(polylines()[0].type === 'polyline' && polylines()[0].points).toHaveLength(2);
      });
    });

    describe('with the freehand tool', () => {
      it('shows the brush under the pointer, following it, and hides it with another tool', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('freehand'));
        const brushAt = (x: number, y: number) =>
          container.querySelector(`pixigraphics[x="${x}"][y="${y}"][eventmode="none"]`);

        pointer.move(10, 20, { buttons: 0 });
        expect(brushAt(10, 20)).not.toBeNull();

        pointer.move(-30, 5, { buttons: 0 });
        expect(brushAt(10, 20)).toBeNull();
        expect(brushAt(-30, 5)).not.toBeNull();

        act(() => getAppState().setMapEditSubTool('rect'));
        expect(brushAt(-30, 5)).toBeNull();
      });
    });

    describe('with the select tool', () => {
      it('picks and moves a shape of the layer being edited', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('select'));

        pressShape(container, 30, 40);
        pointer.move(50, 60);
        pointer.up(50, 60);

        expect(getAppState().selectedEditObjectId).toBe('w');
        expect(getEditObjects('wall')[0]).toMatchObject({ cx: 50, cy: 60 });
      });

      it('does not pick the shapes of another hand-drawn layer', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('select'));
        expect(shapeDrawnAt(container, 100, 0)).toHaveAttribute('eventmode', 'none');

        pressShape(container, 100, 0);
        pointer.move(150, 50);
        pointer.up(150, 50);

        expect(getAppState().activeCustomLayerId).toBe('wall');
        expect(getAppState().selectedEditObjectId).toBeNull();
        expect(getEditObjects('other')).toEqual([rect('o', 100, 0)]);
        expect(getEditObjects('wall')).toEqual([rect('w', 30, 40)]);
      });

      it('shows the handles on the picked shape only, and moves them to the next shape picked', () => {
        const { pointer, container } = renderCanvas({
          ...editingWallNextToOther('select'),
          ...layerStackState(makeManualCustomLayer('wall', { editObjects: [rect('w', 30, 40), rect('v', -60, 0)] })),
        });
        // The shape itself, then its handles, are drawn in its container.
        const handlesOf = (x: number, y: number) =>
          container.querySelectorAll(`pixicontainer[x="${x}"][y="${y}"] > pixigraphics`).length - 1;
        expect([handlesOf(30, 40), handlesOf(-60, 0)]).toEqual([0, 0]);

        pressShape(container, 30, 40);
        pointer.up(30, 40);
        expect([handlesOf(30, 40), handlesOf(-60, 0)]).toEqual([5, 0]);

        pressShape(container, -60, 0);
        pointer.up(-60, 0);
        expect([handlesOf(30, 40), handlesOf(-60, 0)]).toEqual([0, 5]);
      });

      it('lets go of the picked shape when empty space is clicked, keeping the layer being edited', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('select'));
        pressShape(container, 30, 40);
        pointer.up(30, 40);

        pointer.down(-200, -200);
        pointer.up(-200, -200);

        expect(getAppState().selectedEditObjectId).toBeNull();
        expect(getAppState().activeCustomLayerId).toBe('wall');
        expect(getEditObjects('wall')).toEqual([rect('w', 30, 40)]);
      });

      it('lets go of the picked shape when a drawing tool is chosen', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('select'));
        pressShape(container, 30, 40);
        pointer.up(30, 40);

        act(() => getAppState().setMapEditSubTool('circle'));

        expect(getAppState().selectedEditObjectId).toBeNull();
      });

      it('lets go of the picked shape on Escape, and ends editing on the next one', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('select'));
        pressShape(container, 30, 40);
        pointer.up(30, 40);

        escape();
        expect(getAppState().selectedEditObjectId).toBeNull();
        expect(getAppState().isMapEditMode).toBe(true);
        expect(getAppState().activeCustomLayerId).toBe('wall');

        escape();
        expect(getAppState().isMapEditMode).toBe(false);
      });

      it('moves one vertex of a polyline by its handle', () => {
        const polyline: PolylineEditObject = {
          id: 'p',
          type: 'polyline',
          fillValue: 0,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
          ],
        };
        const { pointer, container } = renderCanvas({
          ...editingWallNextToOther('select'),
          ...layerStackState(makeManualCustomLayer('wall', { editObjects: [polyline] })),
          selection: { type: 'layers', ids: ['wall'], selectedObjectId: 'p' },
          selectedEditObjectId: 'p',
        });
        const vertex = container.querySelector('pixigraphics[x="100"][y="0"][cursor="crosshair"]')!;

        fireEvent.pointerDown(vertex, { button: 0, pointerId: 1, ...toScreen(100, 0) });
        pointer.move(150, -20);
        pointer.up(150, -20);

        expect(getEditObjects('wall')[0]).toMatchObject({
          points: [
            { x: 0, y: 0 },
            { x: 150, y: -20 },
            { x: 100, y: 100 },
          ],
        });
      });

      it('resizes a rectangle from a corner, leaving the opposite corner where it was', () => {
        const { pointer, container } = renderCanvas(editingWallNextToOther('select'));
        pressShape(container, 30, 40);
        pointer.up(30, 40);
        // The rectangle spans world (20, 30)..(40, 50); its handle at local (10, 10) is the corner (40, 50).
        const corner = container.querySelector('pixicontainer[x="30"][y="40"] > pixigraphics[x="10"][y="10"]')!;

        fireEvent.pointerDown(corner, { button: 0, pointerId: 1, ...toScreen(40, 50) });
        pointer.move(60, 70);
        pointer.up(60, 70);

        expect(getEditObjects('wall')[0]).toMatchObject({ cx: 40, cy: 50, width: 40, height: 40 });
      });
    });
  });
});
