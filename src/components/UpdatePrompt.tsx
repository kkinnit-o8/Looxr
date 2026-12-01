import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useToast } from './Toast';

const UPDATE_CHECK_MS = 60 * 60 * 1000;

/**
 * Registers the service worker (scope = the app's base path) and shows a prompt when a new
 * version has been deployed. The new version only takes over when you tap "Update", so it
 * never reloads in the middle of taking a photo.
 */
export function UpdatePrompt() {
  const toast = useToast();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => undefined);
      };
      window.setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    },
    onRegisterError(error) {
      console.warn('Service worker registration failed', error);
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    toast.show('Ready to work offline', 'success');
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady, toast]);

  if (!needRefresh) return null;

  return (
    <div className="update-banner" role="alert">
      <div>
        <strong>Update available</strong>
        <span>A new version of Looksmaxx is ready.</span>
      </div>
      <div className="update-actions">
        <button type="button" className="btn btn-small btn-ghost" onClick={() => setNeedRefresh(false)}>
          Later
        </button>
        <button type="button" className="btn btn-small btn-primary" onClick={() => updateServiceWorker(true)}>
          Update
        </button>
      </div>
    </div>
  );
}
