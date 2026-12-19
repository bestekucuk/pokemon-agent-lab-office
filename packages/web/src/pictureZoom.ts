/** Zoom of an office that is one finished picture (canvas pixels per world pixel). Pure. */

import { ZOOM_MAX, type ZoomDirection } from './zoom';

export interface Size {
  width: number;
  height: number;
}

/** A whole zoom is used instead of the exact one when it enlarges the picture at most this much. */
const WHOLE_ZOOM_TOLERANCE = 1.08;

/** Smallest zoom at which `picture` covers all of `view`, rounded up to a whole one when close. */
export function coverZoom(view: Size, picture: Size): number {
  const exact = Math.max(view.width / picture.width, view.height / picture.height);
  const whole = Math.ceil(exact);
  return whole <= exact * WHOLE_ZOOM_TOLERANCE ? whole : exact;
}

/** Largest zoom at which all of `picture` is inside `view`. */
export function containZoom(view: Size, picture: Size): number {
  return Math.min(view.width / picture.width, view.height / picture.height);
}

const EPSILON = 1e-6;

/**
 * A user zoom (1 = the picture covers the window) made crisp: never below 1, and above it a whole
 * number of canvas pixels per world pixel. `base` is the {@link coverZoom} of the window.
 */
export function fitUserZoom(zoom: number, base: number): number {
  if (zoom <= 1 + EPSILON) return 1;
  return Math.min(ZOOM_MAX, Math.max(1, Math.round(zoom * base) / base));
}

/** One whole canvas pixel closer (1) or farther (-1), stopping where the picture covers the window. */
export function stepPictureZoom(zoom: number, direction: ZoomDirection, base: number): number {
  const effective = zoom * base;
  const next =
    direction > 0 ? Math.floor(effective + EPSILON) + 1 : Math.ceil(effective - EPSILON) - 1;
  return Math.min(ZOOM_MAX, Math.max(1, next / base));
}
