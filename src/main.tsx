import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initDatabase, requestPersistentStorage } from './lib/repo';
import { listenForInstallPrompt } from './lib/install';
import './styles.css';

listenForInstallPrompt();

const root = createRoot(document.getElementById('root')!);

function StartupError({ error }: { error: unknown }) {
  return (
    <div className="screen empty-state">
      <h1>Can’t open your data</h1>
      <p className="muted">
        Looksmaxx stores everything on this device, but storage isn’t available here
        {error instanceof Error && error.message ? ` (${error.message})` : ''}. Private browsing modes can block it.
      </p>
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  );
}

initDatabase()
  .then(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // Ask the browser to keep our data even when the device is low on space.
    void requestPersistentStorage();
  })
  .catch((error: unknown) => {
    console.error(error);
    root.render(<StartupError error={error} />);
  });
