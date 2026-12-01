import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { PhotoImg } from './Photo';

interface Props {
  beforeId: string;
  afterId: string;
  beforeLabel: string;
  afterLabel: string;
  aspect: number;
}

/** Before/after slider: drag anywhere on the image (or use arrow keys) to reveal more of either photo. */
export function CompareSlider({ beforeId, afterId, beforeLabel, afterLabel, aspect }: Props) {
  const [position, setPosition] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const update = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setPosition(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    update(e.clientX);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => dragging.current && update(e.clientX);
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') setPosition((p) => Math.max(0, p - step));
    else if (e.key === 'ArrowRight') setPosition((p) => Math.min(100, p + step));
    else if (e.key === 'Home') setPosition(0);
    else if (e.key === 'End') setPosition(100);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={box}
      className="compare-slider"
      style={{ aspectRatio: String(aspect) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="slider"
      tabIndex={0}
      aria-label="Before and after. Drag to compare."
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position)}
      onKeyDown={onKeyDown}
    >
      <PhotoImg photoId={afterId} kind="crop" className="compare-img" alt={afterLabel} />
      <div className="compare-before" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        <PhotoImg photoId={beforeId} kind="crop" className="compare-img" alt={beforeLabel} />
      </div>
      <div className="compare-handle" style={{ left: `${position}%` }} aria-hidden="true">
        <span className="compare-knob">‹ ›</span>
      </div>
      <span className="compare-tag compare-tag-left">{beforeLabel}</span>
      <span className="compare-tag compare-tag-right">{afterLabel}</span>
    </div>
  );
}
