import { Link } from 'react-router';

export function Loading() {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function NotFound({ message = 'That page doesn’t exist.' }: { message?: string }) {
  return (
    <div className="screen empty-state">
      <h1>Not found</h1>
      <p className="muted">{message}</p>
      <Link className="btn btn-secondary" to="/" replace>
        Go home
      </Link>
    </div>
  );
}
