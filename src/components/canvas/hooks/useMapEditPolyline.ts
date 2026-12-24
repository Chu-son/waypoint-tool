import { useState, useCallback, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useAppStore } from '../../../stores/appStore';
import type { PolylineEditObject } from '../../../types/layer';
import { useMapEditDrawGesture } from './useMapEditDrawGesture';

type Point = { x: number; y: number };

/** A polyline shorter than this in total (metres) is not kept. */
const MIN_POLYLINE_LENGTH = 0.05;

const pathLength = (points: Point[]) =>
  points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y)), 0);

const isEditableTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  return (
    !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  );
};

/**
 * Drawing a polyline on a hand-drawn layer: each click adds a vertex, a double-click or Enter finishes it.
 *
 * The vertices placed so far are a draft, and the whole polyline is one undo step from the first click to the
 * finish. Backspace takes back the last vertex. The draft is thrown away, leaving nothing behind, on Escape,
 * undo, leaving the editor (both abort the canvas gesture) and on switching to another tool.
 */
export function useMapEditPolyline() {
  const mapEditFillValue = useAppStore((state) => state.mapEditFillValue);
  const mapEditLineWidth = useAppStore((state) => state.mapEditLineWidth);
  const isDrawingTool = useAppStore((state) => state.isMapEditMode && state.mapEditSubTool === 'polyline');
  const draw = useMapEditDrawGesture();

  const [points, setPoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  // The key handler and the finish read the latest draft without being rebuilt on every click.
  const pointsRef = useRef<Point[]>([]);
  pointsRef.current = points;

  const clear = useCallback(() => {
    pointsRef.current = [];
    setPoints([]);
    setCursor(null);
  }, []);

  /**
   * Adds a vertex, starting the polyline on the first one. A vertex within `minSpacing` of the last is not
   * added, so the second press of a double-click does not repeat the vertex the first one placed.
   */
  const addPolylinePoint = useCallback(
    (point: Point, minSpacing = 0) => {
      const current = pointsRef.current;
      if (current.length === 0) {
        draw.begin(clear);
      } else {
        const last = current[current.length - 1];
        if (Math.hypot(point.x - last.x, point.y - last.y) <= minSpacing) return;
      }
      const next = [...current, point];
      pointsRef.current = next;
      setPoints(next);
      setCursor(point);
    },
    [draw, clear],
  );

  const moveCursor = useCallback((point: Point) => {
    if (pointsRef.current.length > 0) setCursor(point);
  }, []);

  /** Adds the polyline drawn so far; one too short to see is dropped, taking back the whole gesture. */
  const finishPolyline = useCallback(() => {
    const current = pointsRef.current;
    if (current.length === 0) return;
    const keep = current.length >= 2 && pathLength(current) >= MIN_POLYLINE_LENGTH;
    const shape: PolylineEditObject | null = keep
      ? { id: uuidv4(), type: 'polyline', fillValue: mapEditFillValue, lineWidth: mapEditLineWidth, points: current }
      : null;
    draw.finish(shape);
    clear();
  }, [draw, clear, mapEditFillValue, mapEditLineWidth]);

  /** Takes back the last vertex; taking back the only one drops the polyline. */
  const removeLastPolylinePoint = useCallback(() => {
    const current = pointsRef.current;
    if (current.length <= 1) {
      draw.finish(null);
      clear();
      return;
    }
    const next = current.slice(0, -1);
    pointsRef.current = next;
    setPoints(next);
  }, [draw, clear]);

  // Switching to another tool (or leaving the editor) drops the draft.
  useEffect(() => {
    if (!isDrawingTool && pointsRef.current.length > 0) {
      draw.finish(null);
      clear();
    }
  }, [isDrawingTool, draw, clear]);

  // Enter and Backspace act on the draft while there is one. They are taken in the capture phase so that
  // Backspace does not also reach the global shortcut that deletes the selected shape.
  const isDrafting = points.length > 0;
  useEffect(() => {
    if (!isDrafting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.key === 'Enter') finishPolyline();
      else if (e.key === 'Backspace') removeLastPolylinePoint();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isDrafting, finishPolyline, removeLastPolylinePoint]);

  const polylinePreview: PolylineEditObject | null = isDrafting
    ? {
        id: 'preview',
        type: 'polyline',
        fillValue: mapEditFillValue,
        lineWidth: mapEditLineWidth,
        points: cursor && cursor !== points[points.length - 1] ? [...points, cursor] : points,
      }
    : null;

  return {
    polylinePreview,
    isPolylineDrawing: isDrafting,
    addPolylinePoint,
    movePolylineCursor: moveCursor,
    finishPolyline,
    removeLastPolylinePoint,
  };
}
