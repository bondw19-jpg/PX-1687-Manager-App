/** Helpers for the note photo viewer. Coordinates are relative to the stage center. */

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
export const DOUBLE_TAP_SCALE = 2.5;

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function touchDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function touchMidpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Change scale while keeping the image point under (cx, cy) in place.
 * cx/cy are pixels from the stage center.
 */
export function zoomAroundPoint(view, nextScale, cx, cy) {
  const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
  const ratio = view.scale === 0 ? 1 : scale / view.scale;
  return {
    scale,
    x: cx - (cx - view.x) * ratio,
    y: cy - (cy - view.y) * ratio,
  };
}

/** Keep a zoomed image from being dragged completely off the stage. */
export function clampPan(view, stageW, stageH, imgW, imgH) {
  if (view.scale <= 1.001) return { scale: 1, x: 0, y: 0 };
  const maxX = Math.max(0, (imgW * view.scale - stageW) / 2);
  const maxY = Math.max(0, (imgH * view.scale - stageH) / 2);
  return {
    scale: view.scale,
    x: clamp(view.x, -maxX, maxX),
    y: clamp(view.y, -maxY, maxY),
  };
}

export function fitContain(natW, natH, stageW, stageH) {
  if (!natW || !natH || !stageW || !stageH) {
    return { width: stageW || 0, height: stageH || 0 };
  }
  const fit = Math.min(stageW / natW, stageH / natH);
  return { width: natW * fit, height: natH * fit };
}
