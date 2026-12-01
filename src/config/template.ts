/**
 * Geometry of the face template drawn over the camera preview.
 *
 * The template lives in its own coordinate system: a 300 × 400 box (3:4, portrait).
 * On screen, that box is scaled uniformly to fit the free space between the camera's
 * top bar and its capture controls (see `fitRect` in lib/crop.ts), so a unit is the
 * same size horizontally and vertically.
 *
 * Crop regions (config/cropRegions.ts) are normalized rectangles (0–1) relative to
 * this same box, which is what makes "what's inside the template on screen" and
 * "what gets cropped" the same thing.
 */
export const TEMPLATE_WIDTH = 300;
export const TEMPLATE_HEIGHT = 400;
/** width / height */
export const TEMPLATE_ASPECT = TEMPLATE_WIDTH / TEMPLATE_HEIGHT;

/**
 * Face outline: hairline at the top, chin at the bottom, cheekbones/jaw at the sides
 * (ears stay outside). The space above it is for the top of the head / hair.
 */
export const FACE_OVAL = { cx: 150, cy: 230, rx: 90, ry: 120 } as const;

/** Alignment guides, in template units. Based on the classic "facial thirds". */
export const FACE_GUIDES = {
  hairlineY: 110,
  browY: 190,
  eyeY: 212,
  eyeLeftX: 112,
  eyeRightX: 188,
  eyeHalfWidth: 19,
  noseTopY: 222,
  noseBaseY: 268,
  noseHalfWidth: 15,
  mouthY: 298,
  mouthHalfWidth: 31,
  chinY: 350,
} as const;
