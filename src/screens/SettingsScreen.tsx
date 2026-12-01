import { useEffect, useState, useSyncExternalStore } from 'react';
import { type GoalId } from '../config/goals';
import { useAppData } from '../hooks/useGoals';
import { REMINDER_OPTIONS, reminderLabel } from '../lib/reminders';
import { isStoragePersisted, requestPersistentStorage, resetEverything, setReminderDays } from '../lib/repo';
import { type ExportResult, buildExport, canShareFiles, downloadBlob } from '../lib/exportZip';
import { canPromptInstall, isIOS, isStandalone, promptInstall, subscribeInstall } from '../lib/install';
import { ScreenHeader } from '../components/Layout';
import { BellIcon, DownloadIcon, ShareIcon, ShieldIcon } from '../components/Icons';
import { useDialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { Loading } from './Loading';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function SettingsScreen() {
  const data = useAppData();
  const dialog = useDialog();
  const toast = useToast();
  const [persisted, setPersisted] = useState<boolean | null | undefined>(undefined);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [exporting, setExporting] = useState<{ done: number; total: number } | null>(null);
  const [exported, setExported] = useState<ExportResult | null>(null);
  const installable = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false);
  const standalone = isStandalone();
  const photoTotal = data?.goals.reduce((n, g) => n + g.photos.length, 0) ?? 0;

  useEffect(() => {
    void isStoragePersisted().then(setPersisted);
  }, []);

  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((e) => setUsage({ usage: e.usage ?? 0, quota: e.quota ?? 0 }))
      .catch(() => setUsage(null));
  }, [photoTotal]);

  // An export is a snapshot; drop it if the photos change.
  useEffect(() => setExported(null), [photoTotal]);

  if (!data) return <Loading />;

  const onPersist = async () => {
    const result = await requestPersistentStorage();
    setPersisted(result);
    toast.show(
      result ? 'Storage is protected' : 'The browser didn’t allow it yet. Installing the app usually fixes this.',
      result ? 'success' : 'default',
    );
  };

  const onPrepareExport = async () => {
    setExported(null);
    setExporting({ done: 0, total: photoTotal });
    try {
      const result = await buildExport((done, total) => setExporting({ done, total }));
      setExported(result);
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Export failed.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const zipFile = exported ? new File([exported.zip], exported.fileName, { type: 'application/zip' }) : null;
  const canShareZip = zipFile ? canShareFiles([zipFile]) : false;
  const canShareImages = exported && exported.images.length > 0 ? canShareFiles(exported.images) : false;

  // navigator.share must run straight from the tap, so everything is prepared beforehand.
  const share = (files: File[]) => {
    navigator.share({ files, title: 'Looksmaxx progress photos' }).catch((error: unknown) => {
      if (error instanceof Error && error.name === 'AbortError') return;
      toast.show('Sharing failed. Try “Download .zip” instead.', 'error');
    });
  };

  const onResetAll = async () => {
    const ok = await dialog.confirm({
      title: 'Reset everything?',
      message: (
        <p>
          This permanently deletes <strong>all {photoTotal} photos</strong> and all goal progress from this device. Export
          first if you want to keep them.
        </p>
      ),
      confirmLabel: 'Delete everything',
      tone: 'danger',
    });
    if (!ok) return;
    await resetEverything();
    setExported(null);
    toast.show('Everything was reset');
  };

  return (
    <div className="screen settings-screen">
      <ScreenHeader title="Settings" />

      {!standalone && (
        <section className="card install-card" aria-labelledby="install-title">
          <h2 id="install-title" className="card-title">
            Install on your phone
          </h2>
          {installable ? (
            <>
              <p className="muted small">Add Looksmaxx to your home screen. It opens full-screen and works offline.</p>
              <button type="button" className="btn btn-primary btn-block" onClick={() => void promptInstall()}>
                Install app
              </button>
            </>
          ) : isIOS() ? (
            <p className="muted small">
              In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>. Open Looksmaxx from the home
              screen icon: that copy keeps its own photos, separate from Safari.
            </p>
          ) : (
            <p className="muted small">
              In Chrome, open the <strong>⋮</strong> menu → <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
            </p>
          )}
        </section>
      )}

      <section className="card" aria-labelledby="reminders-title">
        <h2 id="reminders-title" className="card-title">
          <BellIcon size={18} /> Photo reminders
        </h2>
        <p className="muted small">A “Photo due” badge appears when it’s time for a new photo of a goal you’re working on.</p>
        <ul className="settings-list">
          {data.goals.map((goal) => (
            <li key={goal.id}>
              <label htmlFor={`reminder-${goal.id}`}>{goal.name}</label>
              <select
                id={`reminder-${goal.id}`}
                value={goal.reminderDays}
                onChange={(e) => void setReminderDays(goal.id as GoalId, Number(e.target.value))}
              >
                {(REMINDER_OPTIONS as readonly number[]).includes(goal.reminderDays) ? null : (
                  <option value={goal.reminderDays}>{reminderLabel(goal.reminderDays)}</option>
                )}
                {REMINDER_OPTIONS.map((days) => (
                  <option key={days} value={days}>
                    {reminderLabel(days)}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="export-title">
        <h2 id="export-title" className="card-title">
          <DownloadIcon size={18} /> Export photos
        </h2>
        <p className="muted small">
          A .zip with every cropped and full photo, sorted by goal, plus your progress data. Made on your device.
        </p>
        {!exported ? (
          <button type="button" className="btn btn-secondary btn-block" onClick={onPrepareExport} disabled={!!exporting || photoTotal === 0}>
            {exporting
              ? `Preparing… ${exporting.done}/${exporting.total}`
              : photoTotal === 0
                ? 'No photos to export yet'
                : `Prepare export (${photoTotal} ${photoTotal === 1 ? 'photo' : 'photos'})`}
          </button>
        ) : (
          <div className="export-ready">
            <p className="small">
              <strong>{exported.fileName}</strong> · {formatBytes(exported.zip.size)}
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => downloadBlob(exported.zip, exported.fileName)}>
              <DownloadIcon size={20} /> Download .zip
            </button>
            {canShareZip && zipFile && (
              <button type="button" className="btn btn-secondary btn-block" onClick={() => share([zipFile])}>
                <ShareIcon size={20} /> Share .zip
              </button>
            )}
            {!canShareZip && canShareImages && (
              <button type="button" className="btn btn-secondary btn-block" onClick={() => share(exported.images)}>
                <ShareIcon size={20} /> Share {exported.images.length} photos
              </button>
            )}
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="storage-title">
        <h2 id="storage-title" className="card-title">
          <ShieldIcon size={18} /> Privacy &amp; storage
        </h2>
        <p className="small">
          Everything stays on this device. No account, no server, and photos are never uploaded. The app works offline.
        </p>
        <dl className="kv">
          <div>
            <dt>Photos</dt>
            <dd>{photoTotal}</dd>
          </div>
          {usage && (
            <div>
              <dt>Space used</dt>
              <dd>{formatBytes(usage.usage)}</dd>
            </div>
          )}
          <div>
            <dt>Protected from cleanup</dt>
            <dd>{persisted === undefined ? '…' : persisted ? 'Yes' : persisted === null ? 'Not supported' : 'Not yet'}</dd>
          </div>
        </dl>
        {persisted === false && (
          <button type="button" className="btn btn-secondary btn-block" onClick={onPersist}>
            Protect my data
          </button>
        )}
        <p className="muted small">
          Deleting the app or clearing browser data deletes your photos too, so export a backup now and then.
        </p>
      </section>

      <section className="card danger-card" aria-labelledby="danger-title">
        <h2 id="danger-title" className="card-title">
          Reset
        </h2>
        <p className="muted small">Delete all photos and progress and start over.</p>
        <button type="button" className="btn btn-danger btn-block" onClick={onResetAll}>
          Reset everything
        </button>
      </section>

      <p className="version muted small">Looksmaxx {__APP_VERSION__}</p>
    </div>
  );
}
