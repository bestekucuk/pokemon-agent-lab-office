import { describe, expect, it } from 'vitest';
import { containZoom, coverZoom, fitUserZoom, stepPictureZoom } from '../src/pictureZoom';

const LAB = { width: 768, height: 512 };

describe('coverZoom', () => {
  it.each([
    [1920, 950],
    [1366, 768],
    [1280, 1400],
    [400, 900],
    [3840, 1080],
  ])('leaves no empty area at %dx%d', (width, height) => {
    const zoom = coverZoom({ width, height }, LAB);
    expect(LAB.width * zoom).toBeGreaterThanOrEqual(width);
    expect(LAB.height * zoom).toBeGreaterThanOrEqual(height);
  });

  it('takes the next whole zoom when that crops little more', () => {
    expect(coverZoom({ width: 1500, height: 900 }, LAB)).toBe(2);
    expect(coverZoom({ width: 1536, height: 1024 }, LAB)).toBe(2);
  });

  it('stays fractional when a whole zoom would crop a lot', () => {
    expect(coverZoom({ width: 1920, height: 950 }, LAB)).toBe(2.5);
  });
});

describe('containZoom', () => {
  it('shows the whole picture', () => {
    expect(containZoom({ width: 1920, height: 1024 }, LAB)).toBe(2);
  });
});

describe('user zoom over a picture', () => {
  it('never goes below covering the window', () => {
    expect(fitUserZoom(0.25, 2.5)).toBe(1);
    expect(stepPictureZoom(1, -1, 2.5)).toBe(1);
  });

  it('steps through whole canvas pixels and back', () => {
    const closer = stepPictureZoom(1, 1, 2.5);
    expect(closer * 2.5).toBe(3);
    expect(stepPictureZoom(closer, 1, 2.5) * 2.5).toBe(4);
    expect(stepPictureZoom(closer, -1, 2.5)).toBe(1);
  });

  it('snaps a remembered zoom to whole pixels', () => {
    expect(fitUserZoom(1.25, 2.5) * 2.5).toBe(3);
  });
});
