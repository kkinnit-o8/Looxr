import { describe, expect, it } from 'vitest';
import { CROP_REGIONS } from '../config/cropRegions';
import { TEMPLATE_ASPECT } from '../config/template';
import {
  type MirrorOptions,
  type Rect,
  type Size,
  computeCrop,
  coverTransform,
  fitRect,
  fitWithin,
  imagePointToScreen,
  regionToScreenRect,
  screenPointToImage,
  screenRectToImageRect,
  toPixelRect,
} from './crop';

const MIRRORED: MirrorOptions = { previewMirrored: true, imageMirrored: true }; // what the app does
const PLAIN: MirrorOptions = { previewMirrored: false, imageMirrored: false };
const MIRRORED_PREVIEW_RAW_FRAME: MirrorOptions = { previewMirrored: true, imageMirrored: false };

function expectRectClose(actual: Rect, expected: Rect, digits = 6) {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
  expect(actual.width).toBeCloseTo(expected.width, digits);
  expect(actual.height).toBeCloseTo(expected.height, digits);
}

/** The template placement the camera screen uses: between a top bar and the capture controls. */
function templateFor(screen: Size): Rect {
  const area = { x: 12, y: 64 + 47, width: screen.width - 24, height: screen.height - 64 - 47 - 140 - 34 };
  return fitRect(area, TEMPLATE_ASPECT);
}

const SCREENS: Record<string, Size> = {
  'iPhone SE': { width: 375, height: 667 },
  'iPhone 15': { width: 393, height: 852 },
  'iPhone 15 Pro Max': { width: 430, height: 932 },
  'iPhone 12 mini': { width: 360, height: 780 },
  'Pixel 7': { width: 412, height: 915 },
  'Galaxy S8': { width: 360, height: 740 },
  'iPad (portrait)': { width: 820, height: 1180 },
  'Phone in landscape': { width: 844, height: 390 },
  'Fractional size': { width: 392.7272644042969, height: 803.6363525390625 },
};

const FRAMES: Record<string, Size> = {
  '16:9 landscape 1080p': { width: 1920, height: 1080 },
  '9:16 portrait 1080p': { width: 1080, height: 1920 },
  '16:9 720p': { width: 1280, height: 720 },
  '9:16 720p': { width: 720, height: 1280 },
  '4:3 VGA': { width: 640, height: 480 },
  '3:4 portrait': { width: 480, height: 640 },
  '4K UHD': { width: 3840, height: 2160 },
  '12 MP 4:3': { width: 4032, height: 3024 },
  'square': { width: 1000, height: 1000 },
};

describe('coverTransform (object-fit: cover)', () => {
  it('scales a landscape frame to fill a portrait element and centers the overflow', () => {
    const t = coverTransform({ width: 390, height: 844 }, { width: 1920, height: 1080 });
    expect(t.scale).toBeCloseTo(844 / 1080, 12);
    expect(t.displayedHeight).toBeCloseTo(844, 9);
    expect(t.displayedWidth).toBeCloseTo((1920 * 844) / 1080, 9);
    expect(t.offsetX).toBeCloseTo((390 - (1920 * 844) / 1080) / 2, 9);
    expect(t.offsetY).toBeCloseTo(0, 12);
  });

  it('scales a portrait frame by height when the element is even taller', () => {
    const t = coverTransform({ width: 390, height: 844 }, { width: 1080, height: 1920 });
    expect(t.scale).toBeCloseTo(844 / 1920, 12);
    expect(t.offsetX).toBeCloseTo((390 - 474.75) / 2, 9);
    expect(t.offsetY).toBeCloseTo(0, 12);
  });

  it('crops top and bottom when the frame is taller than the element', () => {
    const t = coverTransform({ width: 844, height: 390 }, { width: 1080, height: 1920 });
    expect(t.scale).toBeCloseTo(844 / 1080, 12);
    expect(t.offsetX).toBeCloseTo(0, 12);
    expect(t.offsetY).toBeLessThan(0);
  });

  it('does nothing when the aspect ratios match', () => {
    const t = coverTransform({ width: 480, height: 640 }, { width: 960, height: 1280 });
    expect(t).toMatchObject({ scale: 0.5, offsetX: 0, offsetY: 0 });
  });

  it('respects object-position', () => {
    const element = { width: 390, height: 844 };
    const frame = { width: 1920, height: 1080 };
    expect(coverTransform(element, frame, { x: 0, y: 0 }).offsetX).toBeCloseTo(0, 12);
    const end = coverTransform(element, frame, { x: 1, y: 1 });
    expect(end.offsetX).toBeCloseTo(390 - end.displayedWidth, 9);
  });

  it('rejects empty sizes (e.g. video not ready yet)', () => {
    expect(() => coverTransform({ width: 390, height: 844 }, { width: 0, height: 0 })).toThrow(RangeError);
    expect(() => coverTransform({ width: 0, height: 844 }, { width: 1920, height: 1080 })).toThrow(RangeError);
  });
});

describe('mapping screen → image (golden values)', () => {
  // Element 400×800 showing a 1600×900 frame: s = 8/9, offsetX = −4600/9, offsetY = 0.
  const element = { width: 400, height: 800 };
  const frame = { width: 1600, height: 900 };
  const screenRect = { x: 40, y: 200, width: 120, height: 100 };

  it('no mirroring anywhere', () => {
    // x: (40 + 4600/9) · 9/8 = 620, width: 120 · 9/8 = 135, y: 200 · 9/8 = 225, height 112.5
    expectRectClose(screenRectToImageRect(screenRect, element, frame, PLAIN), { x: 620, y: 225, width: 135, height: 112.5 });
  });

  it('mirrored preview, raw (unmirrored) frame: x range is flipped', () => {
    // Screen x 40 → element x 360 → raw x 980; screen x 160 → element x 240 → raw x 845.
    expectRectClose(screenRectToImageRect(screenRect, element, frame, MIRRORED_PREVIEW_RAW_FRAME), {
      x: 845,
      y: 225,
      width: 135,
      height: 112.5,
    });
  });

  it('mirrored preview and mirrored saved photo: matches what was on screen', () => {
    expectRectClose(screenRectToImageRect(screenRect, element, frame, MIRRORED), { x: 620, y: 225, width: 135, height: 112.5 });
  });

  it('maps the screen centre to the frame centre in every mode', () => {
    for (const opts of [PLAIN, MIRRORED, MIRRORED_PREVIEW_RAW_FRAME, { previewMirrored: false, imageMirrored: true }]) {
      const p = screenPointToImage({ x: 200, y: 400 }, element, frame, opts);
      expect(p.x).toBeCloseTo(800, 9);
      expect(p.y).toBeCloseTo(450, 9);
    }
  });

  it('the left edge of a mirrored preview shows the right side of the raw frame', () => {
    const p = screenPointToImage({ x: 0, y: 0 }, element, frame, MIRRORED_PREVIEW_RAW_FRAME);
    // Visible raw range is [575, 1025]; the screen's left edge is its right end.
    expect(p.x).toBeCloseTo(1025, 9);
    const q = screenPointToImage({ x: 0, y: 0 }, element, frame, PLAIN);
    expect(q.x).toBeCloseTo(575, 9);
  });
});

describe('fitRect (template placement)', () => {
  it('fills the width on a tall phone screen and centers vertically', () => {
    const r = fitRect({ x: 12, y: 111, width: 366, height: 567 }, 3 / 4);
    expectRectClose(r, { x: 12, y: 111 + (567 - 488) / 2, width: 366, height: 488 });
  });

  it('fills the height on a wide area and centers horizontally', () => {
    const r = fitRect({ x: 0, y: 10, width: 820, height: 150 }, 3 / 4);
    expectRectClose(r, { x: (820 - 112.5) / 2, y: 10, width: 112.5, height: 150 });
  });

  it('handles an empty area', () => {
    expect(fitRect({ x: 5, y: 5, width: 0, height: 100 }, 0.75)).toEqual({ x: 5, y: 5, width: 0, height: 0 });
  });
});

describe('regionToScreenRect', () => {
  it('scales a normalized region into the template box', () => {
    const template = { x: 12, y: 150, width: 300, height: 400 };
    expect(regionToScreenRect({ x: 0.5, y: 0.25, width: 0.25, height: 0.5 }, template)).toEqual({
      x: 162,
      y: 250,
      width: 75,
      height: 200,
    });
  });
});

describe('toPixelRect', () => {
  it('rounds each edge to the nearest pixel', () => {
    expect(toPixelRect({ x: 10.4, y: 20.6, width: 100.2, height: 50.5 }, { width: 1000, height: 1000 })).toEqual({
      x: 10,
      y: 21,
      width: 101, // right edge 110.6 → 111
      height: 50, // bottom edge 71.1 → 71
    });
  });

  it('clamps to the frame', () => {
    expect(toPixelRect({ x: -20, y: -5, width: 100, height: 2000 }, { width: 640, height: 480 })).toEqual({
      x: 0,
      y: 0,
      width: 80,
      height: 480,
    });
  });

  it('is never empty', () => {
    expect(toPixelRect({ x: 50.2, y: 50.2, width: 0.1, height: 0.1 }, { width: 100, height: 100 })).toMatchObject({ width: 1, height: 1 });
    expect(toPixelRect({ x: 120, y: 120, width: 10, height: 10 }, { width: 100, height: 100 })).toEqual({ x: 99, y: 99, width: 1, height: 1 });
  });
});

describe('crop regions config', () => {
  it('every region is a valid normalized rectangle inside the template', () => {
    for (const { rect } of Object.values(CROP_REGIONS)) {
      expect(rect.width).toBeGreaterThan(0);
      expect(rect.height).toBeGreaterThan(0);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(1);
      expect(rect.y + rect.height).toBeLessThanOrEqual(1);
    }
  });
});

describe('full crop pipeline across screens, frame aspect ratios and mirroring', () => {
  for (const [screenName, screen] of Object.entries(SCREENS)) {
    for (const [frameName, frame] of Object.entries(FRAMES)) {
      it(`${screenName} (${screen.width}×${screen.height}) with ${frameName}`, () => {
        const template = templateFor(screen);
        const t = coverTransform(screen, frame);

        for (const region of Object.values(CROP_REGIONS)) {
          const input = { region: region.rect, template, element: screen, frame };
          const app = computeCrop({ ...input, ...MIRRORED });
          const plain = computeCrop({ ...input, ...PLAIN });
          const raw = computeCrop({ ...input, ...MIRRORED_PREVIEW_RAW_FRAME });

          // The template sits inside the element, and cover fills the element, so nothing is clamped.
          expect(app.exactRect.x).toBeGreaterThanOrEqual(-1e-9);
          expect(app.exactRect.y).toBeGreaterThanOrEqual(-1e-9);
          expect(app.exactRect.x + app.exactRect.width).toBeLessThanOrEqual(frame.width + 1e-9);
          expect(app.exactRect.y + app.exactRect.height).toBeLessThanOrEqual(frame.height + 1e-9);

          // Uniform scale: same aspect ratio as on screen, size = screen size / scale.
          expect(app.exactRect.width).toBeCloseTo(app.screenRect.width / t.scale, 6);
          expect(app.exactRect.height).toBeCloseTo(app.screenRect.height / t.scale, 6);

          // Every corner of the crop lands exactly on the corresponding corner on screen.
          const corners = [
            [app.exactRect.x, app.exactRect.y, app.screenRect.x, app.screenRect.y],
            [
              app.exactRect.x + app.exactRect.width,
              app.exactRect.y + app.exactRect.height,
              app.screenRect.x + app.screenRect.width,
              app.screenRect.y + app.screenRect.height,
            ],
          ];
          for (const [ix, iy, sx, sy] of corners) {
            const back = imagePointToScreen({ x: ix, y: iy }, screen, frame, MIRRORED);
            expect(back.x).toBeCloseTo(sx, 6);
            expect(back.y).toBeCloseTo(sy, 6);
          }

          // Mirrored preview + mirrored photo == what you'd get with no mirroring at all.
          expectRectClose(app.exactRect, plain.exactRect);
          // Cropping from the raw frame instead needs the horizontally flipped rectangle.
          expectRectClose(raw.exactRect, { ...app.exactRect, x: frame.width - app.exactRect.x - app.exactRect.width });

          // Pixel rect: inside the frame, at least 1 px, and each edge within half a pixel of exact.
          const px = app.pixelRect;
          expect(Number.isInteger(px.x) && Number.isInteger(px.y) && Number.isInteger(px.width) && Number.isInteger(px.height)).toBe(true);
          expect(px.width).toBeGreaterThanOrEqual(1);
          expect(px.height).toBeGreaterThanOrEqual(1);
          expect(px.x + px.width).toBeLessThanOrEqual(frame.width);
          expect(px.y + px.height).toBeLessThanOrEqual(frame.height);
          expect(Math.abs(px.x - app.exactRect.x)).toBeLessThanOrEqual(0.5 + 1e-9);
          expect(Math.abs(px.y - app.exactRect.y)).toBeLessThanOrEqual(0.5 + 1e-9);
          expect(Math.abs(px.x + px.width - (app.exactRect.x + app.exactRect.width))).toBeLessThanOrEqual(0.5 + 1e-9);
          expect(Math.abs(px.y + px.height - (app.exactRect.y + app.exactRect.height))).toBeLessThanOrEqual(0.5 + 1e-9);
        }
      });
    }
  }
});

describe('round trips', () => {
  it('screen → image → screen is the identity for arbitrary points', () => {
    for (const screen of Object.values(SCREENS)) {
      for (const frame of Object.values(FRAMES)) {
        for (const opts of [MIRRORED, PLAIN, MIRRORED_PREVIEW_RAW_FRAME]) {
          for (const [fx, fy] of [[0, 0], [0.13, 0.71], [0.5, 0.5], [0.99, 0.02], [1, 1]]) {
            const p = { x: fx * screen.width, y: fy * screen.height };
            const back = imagePointToScreen(screenPointToImage(p, screen, frame, opts), screen, frame, opts);
            expect(back.x).toBeCloseTo(p.x, 6);
            expect(back.y).toBeCloseTo(p.y, 6);
          }
        }
      }
    }
  });
});

describe('device orientation', () => {
  it('rotating the phone (element and frame both rotate) keeps the crop on the face region', () => {
    const portrait = { screen: { width: 390, height: 844 }, frame: { width: 1080, height: 1920 } };
    const landscape = { screen: { width: 844, height: 390 }, frame: { width: 1920, height: 1080 } };
    for (const { screen, frame } of [portrait, landscape]) {
      const template = templateFor(screen);
      const crop = computeCrop({ region: CROP_REGIONS.mouth.rect, template, element: screen, frame, ...MIRRORED });
      const t = coverTransform(screen, frame);
      // The crop is the mouth box of the template as it's shown on this screen…
      const mouthOnScreen = regionToScreenRect(CROP_REGIONS.mouth.rect, template);
      expect(crop.exactRect.x).toBeCloseTo((mouthOnScreen.x - t.offsetX) / t.scale, 6);
      expect(crop.exactRect.y).toBeCloseTo((mouthOnScreen.y - t.offsetY) / t.scale, 6);
      // …and keeps the region's aspect ratio (in template units).
      const regionAspect = (CROP_REGIONS.mouth.rect.width * 3) / (CROP_REGIONS.mouth.rect.height * 4);
      expect(crop.exactRect.width / crop.exactRect.height).toBeCloseTo(regionAspect, 9);
    }
  });
});

describe('fitWithin', () => {
  it('scales down, never up', () => {
    expect(fitWithin({ width: 2000, height: 1000 }, 500)).toEqual({ width: 500, height: 250 });
    expect(fitWithin({ width: 300, height: 400 }, 500)).toEqual({ width: 300, height: 400 });
    expect(fitWithin({ width: 1000, height: 3 }, 100)).toEqual({ width: 100, height: 1 });
  });
});
