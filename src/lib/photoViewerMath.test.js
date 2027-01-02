import { describe, expect, it } from 'vitest';
import {
  clampPan,
  fitContain,
  zoomAroundPoint,
} from './photoViewerMath.js';

describe('photo viewer math', () => {
  it('keeps the tapped point still while zooming', () => {
    const next = zoomAroundPoint({ scale: 1, x: 0, y: 0 }, 2, 40, -20);
    expect(next.scale).toBe(2);
    expect(next.x).toBe(-40);
    expect(next.y).toBe(20);
  });

  it('snaps pan back to center at 1x', () => {
    expect(clampPan({ scale: 1, x: 80, y: -40 }, 300, 500, 300, 200)).toEqual({
      scale: 1, x: 0, y: 0,
    });
  });

  it('fits a wide photo inside the stage', () => {
    expect(fitContain(1200, 800, 390, 700)).toEqual({ width: 390, height: 260 });
  });
});
