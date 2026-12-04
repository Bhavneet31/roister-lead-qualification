import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { apiClient, HealthResponse } from '../api/ApiClient';

export function AppLayout() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    try {
      const data = await apiClient.getHealth();
      setHealth(data);
      setHealthError(false);
    } catch {
      setHealth(null);
      setHealthError(true);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [popoverOpen]);

  const healthy = !healthError && health?.status === 'ok';

  return (
    <div className="studio-shell">
      <header className="studio-topbar">
        <div className="studio-topbar-inner">
          <div className="studio-topbar-left">
            <NavLink to="/campaigns" className="studio-brand">
              <span className="studio-brand-mark" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
              </span>
              <span>roister</span>
              <span className="studio-brand-tag">studio</span>
            </NavLink>

            <nav className="studio-nav" aria-label="Main navigation">
              <NavLink
                to="/campaigns"
                end
                className={({ isActive }) =>
                  `studio-nav-link${isActive ? ' active' : ''}`
                }
              >
                Campaigns
              </NavLink>
              <NavLink
                to="/campaigns/new"
                className={({ isActive }) =>
                  `studio-nav-link${isActive ? ' active' : ''}`
                }
              >
                New Campaign
              </NavLink>
              <NavLink
                to="/settings"
                className={({ isActive }) =>
                  `studio-nav-link${isActive ? ' active' : ''}`
                }
              >
                System
              </NavLink>
            </nav>
          </div>

          <div className="studio-topbar-right" ref={popoverRef}>
            <div className="health-trigger">
              <button
                type="button"
                onClick={() => setPopoverOpen((prev) => !prev)}
                className="health-button"
                aria-expanded={popoverOpen}
                title="View backend service health"
              >
                <span className={`status-dot ${healthy ? 'status-dot-ok' : 'status-dot-err'}`} />
                <span>{healthy ? 'All Systems Ready' : 'Service Alert'}</span>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {popoverOpen && (
                <div className="health-popover">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.625rem',
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.8125rem' }}>
                      Runtime Telemetry
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void checkHealth()}
                      disabled={checking}
                      style={{ height: '26px', padding: '0 0.5rem', fontSize: '0.7rem' }}
                    >
                      {checking ? 'Checking...' : 'Re-check'}
                    </button>
                  </div>

                  {[
                    { label: 'PostgreSQL', ok: health?.services.database },
                    { label: 'pg-boss Queue', ok: health?.services.queue },
                    { label: 'Object Storage', ok: health?.services.storage },
                  ].map((svc) => (
                    <div key={svc.label} className="health-row">
                      <span>{svc.label}</span>
                      <span
                        className={`badge ${svc.ok ? 'badge-ok' : 'badge-err'}`}
                        style={{ padding: '0.125rem 0.5rem', fontSize: '0.6875rem' }}
                      >
                        <span className={`status-dot ${svc.ok ? 'status-dot-ok' : 'status-dot-err'}`} />
                        {svc.ok ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="studio-main">
        <Outlet />
      </main>
    </div>
  );
}
