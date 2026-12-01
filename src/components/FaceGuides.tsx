import type { NormalizedRect } from '../config/cropRegions';
import { FACE_GUIDES as G, FACE_OVAL as O, TEMPLATE_HEIGHT, TEMPLATE_WIDTH } from '../config/template';

/**
 * The face outline and alignment guides, drawn in template units (300 × 400).
 * Wrap it in a <g transform> (camera) or an <svg viewBox="0 0 300 400"> (previews).
 */
export function FaceGuides({ region, regionLabel }: { region?: NormalizedRect; regionLabel?: string }) {
  const r = region && {
    x: region.x * TEMPLATE_WIDTH,
    y: region.y * TEMPLATE_HEIGHT,
    width: region.width * TEMPLATE_WIDTH,
    height: region.height * TEMPLATE_HEIGHT,
  };
  const labelAbove = r && r.y > 24;
  return (
    <g className="face-guides" fill="none" strokeLinecap="round">
      <ellipse className="guide-oval" cx={O.cx} cy={O.cy} rx={O.rx} ry={O.ry} vectorEffect="non-scaling-stroke" />
      {/* Eye line with eye markers */}
      <line
        className="guide-line"
        x1={O.cx - O.rx + 14}
        x2={O.cx + O.rx - 14}
        y1={G.eyeY}
        y2={G.eyeY}
        vectorEffect="non-scaling-stroke"
      />
      {[G.eyeLeftX, G.eyeRightX].map((x) => (
        <path
          key={x}
          className="guide-feature"
          d={`M ${x - G.eyeHalfWidth} ${G.eyeY} Q ${x} ${G.eyeY - 11} ${x + G.eyeHalfWidth} ${G.eyeY} Q ${x} ${G.eyeY + 9} ${x - G.eyeHalfWidth} ${G.eyeY}`}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {/* Nose: centre line and base */}
      <line className="guide-line" x1={O.cx} x2={O.cx} y1={G.noseTopY} y2={G.noseBaseY - 6} vectorEffect="non-scaling-stroke" />
      <path
        className="guide-feature"
        d={`M ${O.cx - G.noseHalfWidth} ${G.noseBaseY - 4} Q ${O.cx} ${G.noseBaseY + 6} ${O.cx + G.noseHalfWidth} ${G.noseBaseY - 4}`}
        vectorEffect="non-scaling-stroke"
      />
      {/* Mouth */}
      <path
        className="guide-feature"
        d={`M ${O.cx - G.mouthHalfWidth} ${G.mouthY} Q ${O.cx} ${G.mouthY + 9} ${O.cx + G.mouthHalfWidth} ${G.mouthY}`}
        vectorEffect="non-scaling-stroke"
      />
      {r && (
        <g className="guide-region">
          <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={4} vectorEffect="non-scaling-stroke" />
          {regionLabel && (
            <text x={r.x + 4} y={labelAbove ? r.y - 7 : r.y + 15} className="guide-region-label">
              {regionLabel}
            </text>
          )}
        </g>
      )}
    </g>
  );
}

/** Small static preview of the template with the goal's crop region highlighted. */
export function TemplatePreview({ region, label }: { region: NormalizedRect; label: string }) {
  return (
    <svg className="template-preview" viewBox={`0 0 ${TEMPLATE_WIDTH} ${TEMPLATE_HEIGHT}`} role="img" aria-label={`Crop area: ${label}`}>
      <rect width={TEMPLATE_WIDTH} height={TEMPLATE_HEIGHT} rx={18} className="template-preview-bg" />
      <FaceGuides region={region} />
    </svg>
  );
}
