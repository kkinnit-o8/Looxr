import type { ReactNode } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { BackIcon, CompareIcon, HomeIcon, SettingsIcon } from './Icons';
import { goalPhotoDue, useAppData } from '../hooks/useGoals';
import { useNow } from '../hooks/useNow';

export function AppLayout() {
  return (
    <div className="app">
      <main className="app-main">
        <Outlet />
      </main>
      <BottomNav />
      <ScrollRestoration />
    </div>
  );
}

function BottomNav() {
  const data = useAppData();
  const now = useNow();
  const location = useLocation();
  const dueCount = data?.goals.filter((g) => goalPhotoDue(g, now).due).length ?? 0;
  const homeActive = location.pathname === '/' || location.pathname.startsWith('/goal');

  return (
    <nav className="tabbar" aria-label="Main">
      <NavLink to="/" className={() => `tab ${homeActive ? 'active' : ''}`} aria-current={homeActive ? 'page' : undefined}>
        <span className="tab-icon">
          <HomeIcon />
          {dueCount > 0 && (
            <span className="tab-badge" aria-label={`${dueCount} photos due`}>
              {dueCount}
            </span>
          )}
        </span>
        <span>Goals</span>
      </NavLink>
      <NavLink to="/compare" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
        <span className="tab-icon">
          <CompareIcon />
        </span>
        <span>Compare</span>
      </NavLink>
      <NavLink to="/settings" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
        <span className="tab-icon">
          <SettingsIcon />
        </span>
        <span>Settings</span>
      </NavLink>
    </nav>
  );
}

/** Go back in history if we came from inside the app, otherwise to `fallback`. */
export function useBack(fallback: string) {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}

export function ScreenHeader({
  title,
  eyebrow,
  back,
  right,
}: {
  title: string;
  eyebrow?: string;
  back?: string;
  right?: ReactNode;
}) {
  const goBack = useBack(back ?? '/');
  return (
    <header className={`screen-header ${back ? 'with-back' : ''}`}>
      {back && (
        <button type="button" className="icon-btn back-btn" onClick={goBack} aria-label="Back">
          <BackIcon />
        </button>
      )}
      <div className="screen-header-text">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {right && <div className="screen-header-right">{right}</div>}
    </header>
  );
}
