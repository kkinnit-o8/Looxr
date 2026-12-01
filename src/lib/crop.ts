/**
 * Crop maths: map a region of the on-screen face template to pixels of the camera frame.
 *
 * Pure functions, no DOM. All screen values are CSS pixels relative to the <video> element's
 * box (its top-left corner is (0, 0)). All frame values are pixels of the video frame
 * (`videoWidth` × `videoHeight`).
 *
 * How the preview is rendered (and therefore what we have to undo):
 *
 *  1. `object-fit: cover`: the frame is scaled UNIFORMLY by
 *       s = max(elementW / frameW, elementH / frameH)
 *     so it covers the element, then positioned by `object-position` (default 50% 50%):
 *       offsetX = (elementW − frameW·s) · posX,  offsetY = (elementH − frameH·s) · posY
 *     (offsets are ≤ 0: the overflowing part is cut off).
 *  2. `transform: scaleX(-1)`: the element is mirrored around its vertical centre line,
 *     so screen x corresponds to unmirrored element x' = elementW − x.
 *
 * The raw frame drawn with `ctx.drawImage(video, …)` is NOT mirrored. We save photos
 * mirrored (like the preview, i.e. like a selfie), so the full photo is the raw frame
 * flipped horizontally. Mirroring both the preview and the saved image cancels out:
 *     imageX = (screenX − offsetX) / s,  imageY = (screenY − offsetY) / s
 * If only one of them is mirrored, the x range is flipped: imageX' = frameW − imageX.
 *
 * Orientation and screen size: nothing is hard-coded. The caller passes the element size
 * and the frame size measured at capture time (`videoWidth`/`videoHeight` already reflect
 * the device rotation), so portrait, landscape and any phone size are handled by the same formulas.
 */
import type { NormalizedRect } from '../config/cropRegions';

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** CSS `object-position` as fractions (0.5, 0.5 = centered, the default). */
export interface ObjectPosition {
  x: number;
  y: number;
}

export const CENTER: ObjectPosition = { x: 0.5, y: 0.5 };

export interface CoverTransform {
  /** Uniform scale from frame pixels to CSS pixels. */
  scale: number;
  /** Where the frame's top-left corner lands, in element coordinates (≤ 0 on the overflowing axis). */
  offsetX: number;
  offsetY: number;
  /** Size of the scaled frame in CSS pixels (≥ the element size). */
  displayedWidth: number;
  displayedHeight: number;
}

function assertPositive(size: Size, name: string): void {
  if (!(size.width > 0) || !(size.height > 0) || !Number.isFinite(size.width) || !Number.isFinite(size.height)) {
    throw new RangeError(`${name} must have a positive, finite width and height (got ${size.width}×${size.height}).`);
  }
}

/** The transform `object-fit: cover` applies to a frame of size `media` inside an element of size `element`. */
export function coverTransform(element: Size, media: Size, position: ObjectPosition = CENTER): CoverTransform {
  assertPositive(element, 'element');
  assertPositive(media, 'media');
  const scale = Math.max(element.width / media.width, element.height / media.height);
  const displayedWidth = media.width * scale;
  const displayedHeight = media.height * scale;
  return {
    scale,
    offsetX: (element.width - displayedWidth) * position.x,
    offsetY: (element.height - displayedHeight) * position.y,
    displayedWidth,
    displayedHeight,
  };
}

/**
 * The largest rectangle with the given aspect ratio (width / height) that fits inside `area`,
 * centered in it. Used to place the face template on screen.
 */
export function fitRect(area: Rect, aspect: number): Rect {
  if (!(aspect > 0)) throw new RangeError('aspect must be > 0');
  if (area.width <= 0 || area.height <= 0) return { x: area.x, y: area.y, width: 0, height: 0 };
  let width = area.width;
  let height = width / aspect;
  if (height > area.height) {
    height = area.height;
    width = height * aspect;
  }
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  };
}

/** A normalized (0–1) template region → CSS pixels on screen. */
export function regionToScreenRect(region: NormalizedRect, template: Rect): Rect {
  return {
    x: template.x + region.x * template.width,
    y: template.y + region.y * template.height,
    width: region.width * template.width,
    height: region.height * template.height,
  };
}

export interface MirrorOptions {
  /** Is the preview mirrored with CSS `scaleX(-1)`? */
  previewMirrored: boolean;
  /** Is the image we crop from mirrored? (Our saved full photo is; the raw video frame isn't.) */
  imageMirrored: boolean;
  /** CSS object-position of the <video>. Defaults to centered. */
  objectPosition?: ObjectPosition;
}

/** Map a screen point to image pixel coordinates (unrounded). */
export function screenPointToImage(point: Point, element: Size, frame: Size, options: MirrorOptions): Point {
  const t = coverTransform(element, frame, options.objectPosition);
  // Undo the CSS mirror, if any, to get the point in the element's own (unmirrored) space.
  const elementX = options.previewMirrored ? element.width - point.x : point.x;
  const rawX = (elementX - t.offsetX) / t.scale; // in the raw, unmirrored frame
  const y = (point.y - t.offsetY) / t.scale;
  return { x: options.imageMirrored ? frame.width - rawX : rawX, y };
}

/** Inverse of screenPointToImage: where an image pixel coordinate is shown on screen. */
export function imagePointToScreen(point: Point, element: Size, frame: Size, options: MirrorOptions): Point {
  const t = coverTransform(element, frame, options.objectPosition);
  const rawX = options.imageMirrored ? frame.width - point.x : point.x;
  const elementX = rawX * t.scale + t.offsetX;
  return {
    x: options.previewMirrored ? element.width - elementX : elementX,
    y: point.y * t.scale + t.offsetY,
  };
}

/** Map a screen rectangle to the image rectangle shown inside it (unrounded, unclamped). */
export function screenRectToImageRect(rect: Rect, element: Size, frame: Size, options: MirrorOptions): Rect {
  const a = screenPointToImage({ x: rect.x, y: rect.y }, element, frame, options);
  const b = screenPointToImage({ x: rect.x + rect.width, y: rect.y + rect.height }, element, frame, options);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

/**
 * Snap a fractional rectangle to whole pixels (each edge to the nearest pixel boundary, so the
 * error is at most half a frame pixel) and clamp it to the image bounds. Always at least 1×1.
 */
export function toPixelRect(rect: Rect, bounds: Size): Rect {
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  let left = clamp(Math.round(rect.x), bounds.width);
  let top = clamp(Math.round(rect.y), bounds.height);
  let right = clamp(Math.round(rect.x + rect.width), bounds.width);
  let bottom = clamp(Math.round(rect.y + rect.height), bounds.height);
  if (right - left < 1) {
    if (right >= bounds.width) left = Math.max(0, right - 1);
    else right = left + 1;
  }
  if (bottom - top < 1) {
    if (bottom >= bounds.height) top = Math.max(0, bottom - 1);
    else bottom = top + 1;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export interface CropInput {
  /** The goal's crop region, normalized to the template. */
  region: NormalizedRect;
  /** Where the template is drawn, in CSS px relative to the video element. */
  template: Rect;
  /** The video element's size in CSS px. */
  element: Size;
  /** The frame size: video.videoWidth × video.videoHeight. */
  frame: Size;
  previewMirrored: boolean;
  imageMirrored: boolean;
  objectPosition?: ObjectPosition;
}

export interface CropResult {
  /** The region on screen, CSS px. */
  screenRect: Rect;
  /** The exact (fractional) rectangle in the image. */
  exactRect: Rect;
  /** Whole-pixel rectangle to cut from the image (pass to drawImage). */
  pixelRect: Rect;
}

/** Full pipeline: template region → screen → image pixels. */
export function computeCrop(input: CropInput): CropResult {
  const screenRect = regionToScreenRect(input.region, input.template);
  const exactRect = screenRectToImageRect(screenRect, input.element, input.frame, input);
  return { screenRect, exactRect, pixelRect: toPixelRect(exactRect, input.frame) };
}

/** Scale `size` down (never up) so its longest side is at most `maxSide`. */
export function fitWithin(size: Size, maxSide: number): Size {
  const longest = Math.max(size.width, size.height);
  if (longest <= maxSide) return { width: size.width, height: size.height };
  const k = maxSide / longest;
  return { width: Math.max(1, Math.round(size.width * k)), height: Math.max(1, Math.round(size.height * k)) };
}
