/**
 * The zoom readout. The canvas zooms in screen pixels per metre; the readout counts from a map of the reference
 * resolution (App settings), so that 100% shows one pixel of such a map as one screen pixel, as image viewers do.
 */

/** Resolution of most ROS occupancy grid maps. */
export const DEFAULT_ZOOM_REFERENCE_RESOLUTION = 0.05;

export function isValidZoomReferenceResolution(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Zoom in percent for a canvas scale in screen pixels per metre. */
export function zoomPercent(scale: number, referenceResolution: number): number {
  return scale * referenceResolution * 100;
}
