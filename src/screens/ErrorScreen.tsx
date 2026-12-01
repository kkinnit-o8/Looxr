import { useRouteError } from 'react-router';

export function ErrorScreen() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="screen empty-state">
      <h1>Something went wrong</h1>
      <p className="muted">{error instanceof Error ? error.message : 'An unexpected error happened.'}</p>
      <p className="muted small">Your photos are safe on this device.</p>
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}
