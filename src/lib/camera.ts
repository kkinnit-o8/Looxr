/**
 * Front camera access and frame capture.
 */
import type { NormalizedRect } from '../config/cropRegions';
import { type Rect, type Size, computeCrop, fitWithin } from './crop';

export type CameraErrorKind = 'insecure' | 'unsupported' | 'denied' | 'not-found' | 'in-use' | 'unknown';

export class CameraError extends Error {
  constructor(
    public kind: CameraErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'CameraError';
  }
}

/**
 * Open the front camera at the highest resolution it offers. Asking for an "ideal" size far
 * above any real camera makes the browser pick its largest mode (ideal never fails, unlike
 * min/exact), and leaving the aspect ratio free keeps the camera's full field of view.
 */
export async function openFrontCamera(): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new CameraError('insecure', 'The camera only works over HTTPS. Open the app from its https:// address.');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('unsupported', 'This browser can’t use the camera. Try Safari on iPhone or Chrome on Android.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 4096 }, height: { ideal: 4096 } },
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'OverconstrainedError') {
      // Extremely unlikely with "ideal" constraints, but fall back to any camera.
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } catch (inner) {
        throw toCameraError(inner);
      }
    }
    throw toCameraError(error);
  }
}

function toCameraError(error: unknown): CameraError {
  const name = error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return new CameraError('denied', 'Camera access is blocked.');
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return new CameraError('not-found', 'No front camera was found on this device.');
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return new CameraError('in-use', 'The camera is busy. Close other apps using it and try again.');
    default:
      return new CameraError('unknown', error instanceof Error ? error.message : 'The camera could not be started.');
  }
}

export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}

export interface CaptureInput {
  video: HTMLVideoElement;
  region: NormalizedRect;
  /** Template position in CSS px relative to the video element. */
  template: Rect;
  /** Video element size in CSS px. */
  element: Size;
}

export interface Capture {
  full: Blob;
  crop: Blob;
  thumb: Blob;
  frame: Size;
  cropRect: Rect;
}

const JPEG_QUALITY = 0.92;
const THUMB_QUALITY = 0.85;
const THUMB_MAX_SIDE = 640;

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the photo.'))), 'image/jpeg', quality);
  });
}

function make2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');
  ctx.imageSmoothingQuality = 'high';
  return [canvas, ctx];
}

/** Free canvas memory right away (iOS Safari keeps a tight canvas memory budget). */
function release(...canvases: HTMLCanvasElement[]): void {
  for (const c of canvases) {
    c.width = 0;
    c.height = 0;
  }
}

/**
 * Grab the current frame, mirrored like the preview, and crop it to the region inside the template.
 */
export async function captureFrame({ video, region, template, element }: CaptureInput): Promise<Capture> {
  const frame = { width: video.videoWidth, height: video.videoHeight };
  if (!frame.width || !frame.height) throw new Error('The camera isn’t ready yet.');

  // 1. Full photo: the raw frame flipped horizontally, so it matches the mirrored preview.
  const [full, fullCtx] = make2d(frame.width, frame.height);
  fullCtx.setTransform(-1, 0, 0, 1, frame.width, 0);
  fullCtx.drawImage(video, 0, 0, frame.width, frame.height);
  fullCtx.setTransform(1, 0, 0, 1, 0, 0);

  // 2. Crop: the template region mapped into the (mirrored) full photo.
  const { pixelRect } = computeCrop({ region, template, element, frame, previewMirrored: true, imageMirrored: true });
  const [crop, cropCtx] = make2d(pixelRect.width, pixelRect.height);
  cropCtx.drawImage(full, pixelRect.x, pixelRect.y, pixelRect.width, pixelRect.height, 0, 0, pixelRect.width, pixelRect.height);

  // 3. Thumbnail for lists and cards.
  const thumbSize = fitWithin(pixelRect, THUMB_MAX_SIDE);
  const [thumb, thumbCtx] = make2d(thumbSize.width, thumbSize.height);
  thumbCtx.drawImage(crop, 0, 0, thumbSize.width, thumbSize.height);

  try {
    const [fullBlob, cropBlob, thumbBlob] = await Promise.all([
      canvasToJpeg(full, JPEG_QUALITY),
      canvasToJpeg(crop, JPEG_QUALITY),
      canvasToJpeg(thumb, THUMB_QUALITY),
    ]);
    return { full: fullBlob, crop: cropBlob, thumb: thumbBlob, frame, cropRect: pixelRect };
  } finally {
    release(full, crop, thumb);
  }
}
