import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { isGoalId } from '../config/goals';
import { TEMPLATE_ASPECT, TEMPLATE_WIDTH, FACE_OVAL } from '../config/template';
import { type Goal, photoDay, useAppData } from '../hooks/useGoals';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { type Rect, type Size, fitRect } from '../lib/crop';
import { type Capture, CameraError, captureFrame, openFrontCamera, stopStream } from '../lib/camera';
import { addPhoto } from '../lib/repo';
import { dayNumber } from '../lib/dates';
import { FaceGuides } from '../components/FaceGuides';
import { useBack } from '../components/Layout';
import { CloseIcon, GhostIcon } from '../components/Icons';
import { useToast } from '../components/Toast';
import { Loading, NotFound } from './Loading';

export function CameraScreen() {
  const { goalId } = useParams();
  const data = useAppData();
  if (!isGoalId(goalId)) return <NotFound message="That goal doesn’t exist." />;
  if (!data) return <Loading />;
  const goal = data.byId[goalId];
  if (goal.status === 'locked') return <Navigate to={`/goal/${goal.id}`} replace />;
  return <CameraView goal={goal} />;
}

interface Layout {
  element: Size;
  template: Rect;
}

interface Shot extends Capture {
  layout: Layout;
  cropUrl: string;
  fullUrl: string;
}

const GHOST_PREF = 'looksmaxx.ghost';

function readGhostPref(): boolean {
  try {
    return localStorage.getItem(GHOST_PREF) !== 'off';
  } catch {
    return true;
  }
}

function sameLayout(a: Layout | null, b: Layout): boolean {
  if (!a) return false;
  const eq = (x: number, y: number) => Math.abs(x - y) < 0.01;
  return (
    eq(a.element.width, b.element.width) &&
    eq(a.element.height, b.element.height) &&
    eq(a.template.x, b.template.x) &&
    eq(a.template.y, b.template.y) &&
    eq(a.template.width, b.template.width) &&
    eq(a.template.height, b.template.height)
  );
}

function CameraView({ goal }: { goal: Goal }) {
  const toast = useToast();
  const close = useBack(`/goal/${goal.id}`);
  const videoRef = useRef<HTMLVideoElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<CameraError | null>(null);
  const [starting, setStarting] = useState(true);
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [ghost, setGhost] = useState(readGhostPref);
  const [showFull, setShowFull] = useState(false);

  const lastPhoto = goal.photos.at(-1);
  const ghostUrl = usePhotoUrl(lastPhoto?.id, 'full');
  const photoNumber = goal.photos.length + 1;
  const todayDay = dayNumber(goal.startedAt, Date.now());

  // Toasts from the previous screen would cover the template.
  useEffect(() => toast.clear(), [toast]);

  // --- Camera lifecycle -------------------------------------------------------------
  const start = useCallback(async () => {
    setError(null);
    setStarting(true);
    try {
      stopStream(streamRef.current);
      const stream = await openFrontCamera();
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined); // autoplay+muted+playsinline normally starts it anyway
      }
    } catch (e) {
      setError(e instanceof CameraError ? e : new CameraError('unknown', String(e)));
    } finally {
      setStarting(false);
    }
  }, []);

  const stop = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setReady(false);
  }, []);

  useEffect(() => {
    void start();
    return stop;
  }, [start, stop]);

  // Release the camera when the app goes to the background; restart when it comes back.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else if (!streamRef.current && !error) void start();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [start, stop, error]);

  // The frame size can change (rotation, the browser switching camera modes).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const update = () => setReady(video.videoWidth > 0 && video.videoHeight > 0);
    video.addEventListener('loadedmetadata', update);
    video.addEventListener('resize', update);
    video.addEventListener('playing', update);
    return () => {
      video.removeEventListener('loadedmetadata', update);
      video.removeEventListener('resize', update);
      video.removeEventListener('playing', update);
    };
  }, []);

  // --- Layout: where the template is drawn (and therefore what gets cropped) -----------
  const measure = useCallback((): Layout | null => {
    const video = videoRef.current;
    const area = areaRef.current;
    if (!video || !area) return null;
    const v = video.getBoundingClientRect();
    const a = area.getBoundingClientRect();
    if (v.width === 0 || v.height === 0) return null;
    const next: Layout = {
      element: { width: v.width, height: v.height },
      template: fitRect({ x: a.left - v.left, y: a.top - v.top, width: a.width, height: a.height }, TEMPLATE_ASPECT),
    };
    setLayout((prev) => (sameLayout(prev, next) ? prev : next));
    return next;
  }, []);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(() => measure());
    if (videoRef.current) observer.observe(videoRef.current);
    if (areaRef.current) observer.observe(areaRef.current);
    window.addEventListener('orientationchange', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', measure);
    };
  }, [measure]);

  // --- Capture -------------------------------------------------------------------------
  const capture = async () => {
    const video = videoRef.current;
    const current = measure(); // re-measure: crop exactly what's on screen right now
    if (!video || !current || !ready || busy) return;
    setBusy(true);
    try {
      const result = await captureFrame({ video, region: goal.crop.rect, template: current.template, element: current.element });
      setFlash(true);
      window.setTimeout(() => setFlash(false), 220);
      setShowFull(false);
      setShot({ ...result, layout: current, cropUrl: URL.createObjectURL(result.crop), fullUrl: URL.createObjectURL(result.full) });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Could not take the photo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const discardShot = useCallback((s: Shot | null) => {
    if (!s) return;
    URL.revokeObjectURL(s.cropUrl);
    URL.revokeObjectURL(s.fullUrl);
  }, []);

  const retake = () => {
    discardShot(shot);
    setShot(null);
    if (!streamRef.current || streamRef.current.getVideoTracks().every((t) => t.readyState === 'ended')) void start();
  };

  const save = async () => {
    if (!shot || busy) return;
    setBusy(true);
    try {
      await addPhoto(goal.id, {
        full: shot.full,
        crop: shot.crop,
        thumb: shot.thumb,
        meta: {
          width: shot.frame.width,
          height: shot.frame.height,
          cropWidth: shot.cropRect.width,
          cropHeight: shot.cropRect.height,
          regionId: goal.crop.id,
          cropRect: shot.cropRect,
          viewport: shot.layout.element,
          template: shot.layout.template,
          mirrored: true,
        },
      });
      discardShot(shot);
      stop();
      toast.show(todayDay ? `Saved · Day ${todayDay}` : 'Photo saved', 'success');
      close();
    } catch (e) {
      setBusy(false);
      const quota = e instanceof Error && /quota/i.test(`${e.name} ${e.message}`);
      toast.show(quota ? 'Your device is out of storage space.' : 'Could not save the photo. Please try again.', 'error');
    }
  };

  // Clean up preview URLs if we leave while previewing.
  const shotRef = useRef<Shot | null>(null);
  shotRef.current = shot;
  useEffect(() => () => discardShot(shotRef.current), [discardShot]);

  const toggleGhost = () => {
    setGhost((on) => {
      try {
        localStorage.setItem(GHOST_PREF, on ? 'off' : 'on');
      } catch {
        /* private mode: just don't remember it */
      }
      return !on;
    });
  };

  const landscape = layout ? layout.element.width > layout.element.height : false;
  const lastDay = lastPhoto ? photoDay(goal, lastPhoto) : null;

  return (
    <div className="camera" data-ready={ready}>
      <video ref={videoRef} className="camera-video" playsInline muted autoPlay disablePictureInPicture />
      {ghost && ghostUrl && !shot && <img className="camera-ghost" src={ghostUrl} alt="" aria-hidden="true" />}
      <div ref={areaRef} className="camera-template-area" aria-hidden="true" />
      {layout && !error && <TemplateOverlay layout={layout} goal={goal} />}
      {flash && <div className="camera-flash" aria-hidden="true" />}

      <div className="camera-top">
        <button type="button" className="icon-btn camera-btn" onClick={close} aria-label="Close camera">
          <CloseIcon />
        </button>
        <div className="camera-title">
          <strong>{goal.name}</strong>
          <span>
            Photo {photoNumber}
            {todayDay ? ` · Day ${todayDay}` : ''}
          </span>
        </div>
        <button
          type="button"
          className={`icon-btn camera-btn ${ghost && ghostUrl ? 'on' : ''}`}
          onClick={toggleGhost}
          disabled={!lastPhoto}
          aria-pressed={ghost && !!lastPhoto}
          aria-label={lastPhoto ? 'Show previous photo as a ghost' : 'Ghost (available after your first photo)'}
        >
          <GhostIcon />
        </button>
      </div>

      <div className="camera-bottom">
        <p className="camera-hint">
          {landscape
            ? 'Turn your phone upright for consistent photos'
            : ghost && ghostUrl
              ? `Match the ghost of your last photo${lastDay ? ` (Day ${lastDay})` : ''}`
              : 'Fit your face inside the oval'}
          <span>{goal.photoHint}</span>
        </p>
        <button
          type="button"
          className="shutter"
          onClick={capture}
          disabled={!ready || busy || !!error}
          aria-label="Take photo"
        >
          <span />
        </button>
      </div>

      {starting && !error && !ready && <div className="camera-status">Starting camera…</div>}
      {error && <CameraErrorPanel error={error} onRetry={start} onClose={close} />}

      {shot && (
        <div className="capture-preview" role="dialog" aria-modal="true" aria-label="Photo preview">
          <div className="capture-preview-top">
            <div className="segmented" role="tablist" aria-label="Preview">
              <button type="button" role="tab" aria-selected={!showFull} className={!showFull ? 'active' : ''} onClick={() => setShowFull(false)}>
                Crop
              </button>
              <button type="button" role="tab" aria-selected={showFull} className={showFull ? 'active' : ''} onClick={() => setShowFull(true)}>
                Full photo
              </button>
            </div>
          </div>
          <div className="capture-preview-image">
            <div
              className="capture-preview-frame"
              style={{
                '--aspect': showFull ? shot.frame.width / shot.frame.height : shot.cropRect.width / shot.cropRect.height,
              } as CSSProperties}
            >
              <img src={showFull ? shot.fullUrl : shot.cropUrl} alt={showFull ? 'Full photo' : `Cropped: ${goal.crop.label}`} />
            </div>
          </div>
          <p className="capture-preview-caption">
            {showFull ? `${shot.frame.width} × ${shot.frame.height}` : `${goal.crop.label} · ${shot.cropRect.width} × ${shot.cropRect.height}`}
          </p>
          <div className="capture-preview-actions">
            <button type="button" className="btn btn-secondary" onClick={retake} disabled={busy}>
              Retake
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Darkens everything outside the face oval and draws the guides + the goal's crop box. */
function TemplateOverlay({ layout, goal }: { layout: Layout; goal: Goal }) {
  const { width: W, height: H } = layout.element;
  const T = layout.template;
  const k = T.width / TEMPLATE_WIDTH;
  const cx = T.x + FACE_OVAL.cx * k;
  const cy = T.y + FACE_OVAL.cy * k;
  const rx = FACE_OVAL.rx * k;
  const ry = FACE_OVAL.ry * k;
  const dim = `M0 0H${W}V${H}H0Z M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  return (
    <svg className="camera-overlay" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={dim} fillRule="evenodd" className="overlay-dim" />
      <g transform={`translate(${T.x} ${T.y}) scale(${k})`}>
        <FaceGuides region={goal.crop.rect} regionLabel={goal.crop.label} />
      </g>
    </svg>
  );
}

function CameraErrorPanel({ error, onRetry, onClose }: { error: CameraError; onRetry: () => void; onClose: () => void }) {
  const content: Record<CameraError['kind'], { title: string; body: ReactNode }> = {
    denied: {
      title: 'Camera access is blocked',
      body: (
        <>
          <p>Looksmaxx needs the front camera to take your progress photos. Photos never leave your phone.</p>
          <p>
            <strong>iPhone:</strong> Settings → Apps → Safari → Camera → Ask or Allow. In Safari you can also tap{' '}
            <em>aA</em> → Website Settings → Camera. Then close and reopen Looksmaxx.
          </p>
          <p>
            <strong>Android:</strong> tap the icon next to the address bar → Permissions → Camera → Allow. For the
            installed app: long-press its icon → App info → Permissions → Camera.
          </p>
        </>
      ),
    },
    'not-found': {
      title: 'No camera found',
      body: <p>This device doesn’t seem to have a front camera, or another app is blocking it.</p>,
    },
    'in-use': {
      title: 'Camera is busy',
      body: <p>Another app (like a video call) is using the camera. Close it and try again.</p>,
    },
    insecure: {
      title: 'Camera needs HTTPS',
      body: <p>Browsers only allow the camera on secure (https://) pages. Open Looksmaxx from its https address.</p>,
    },
    unsupported: {
      title: 'Camera not supported',
      body: <p>This browser can’t use the camera. Use Safari on iPhone or Chrome on Android.</p>,
    },
    unknown: {
      title: 'Camera didn’t start',
      body: <p>{error.message || 'Something went wrong starting the camera.'}</p>,
    },
  };
  const { title, body } = content[error.kind];
  return (
    <div className="camera-error" role="alert">
      <h2>{title}</h2>
      <div className="camera-error-body">{body}</div>
      <div className="camera-error-actions">
        {error.kind !== 'insecure' && error.kind !== 'unsupported' && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Try again
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}
