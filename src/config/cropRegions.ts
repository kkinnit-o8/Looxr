/**
 * Auto-crop regions, one per goal area.
 *
 * Each rectangle is NORMALIZED (0–1) relative to the face template box (the 300 × 400
 * box in config/template.ts): x/width are fractions of the template width, y/height
 * fractions of its height. (0, 0) is the template's top-left corner.
 *
 * Tweak these numbers to change what gets cropped. The camera screen draws the active
 * region as a dashed box, so you can see the effect immediately. The comments give
 * each rectangle in template units (x 0–300, y 0–400) for reference.
 */
export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CropRegionId = 'face' | 'faceContour' | 'mouth' | 'brows' | 'eyes' | 'hair';

export interface CropRegion {
  id: CropRegionId;
  label: string;
  rect: NormalizedRect;
}

export const CROP_REGIONS: Record<CropRegionId, CropRegion> = {
  // Whole face with a little margin: x 48–252, y 96–364.
  face: { id: 'face', label: 'Whole face', rect: { x: 0.16, y: 0.24, width: 0.68, height: 0.67 } },

  // Forehead to chin, wider to include cheekbones, jawline and the jaw shadow: x 36–264, y 92–376.
  faceContour: {
    id: 'faceContour',
    label: 'Face, cheekbones & jaw',
    rect: { x: 0.12, y: 0.23, width: 0.76, height: 0.71 },
  },

  // Mouth and teeth: x 99–201, y 268–324.
  mouth: { id: 'mouth', label: 'Mouth', rect: { x: 0.33, y: 0.67, width: 0.34, height: 0.14 } },

  // Both eyebrows: x 66–234, y 170–214.
  brows: { id: 'brows', label: 'Both eyebrows', rect: { x: 0.22, y: 0.425, width: 0.56, height: 0.11 } },

  // Both eyes incl. upper and lower lashes: x 75–225, y 190–230.
  eyes: { id: 'eyes', label: 'Both eyes', rect: { x: 0.25, y: 0.475, width: 0.5, height: 0.1 } },

  // Top of head, hairline and sides down to the temples: x 12–288, y 0–200.
  hair: { id: 'hair', label: 'Top of head, hairline & sides', rect: { x: 0.04, y: 0, width: 0.92, height: 0.5 } },
};
