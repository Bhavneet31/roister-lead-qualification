import { useCallback, useEffect, useState } from 'react';
import { apiClient, HealthResponse } from '../api/ApiClient';

export function SettingsPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getHealth();
      setHealth(data);
    } catch {
      setError('Unable to reach backend health endpoint.');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const services = [
    {
      label: 'PostgreSQL Database',
      desc: 'Primary relational store for campaigns, deduplicated companies, titles, and leads.',
      ok: health?.services.database,
    },
    {
      label: 'pg-boss Job Queue',
      desc: 'Asynchronous stage orchestration for ingestion, ICP extraction, qualification, and export.',
      ok: health?.services.queue,
    },
    {
      label: 'Object Storage (S3 / MinIO)',
      desc: 'Direct multipart presigned uploads for CSV/PDF inputs and streamed export downloads.',
      ok: health?.services.storage,
    },
  ];

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div className="eyebrow">Diagnostics</div>
          <h1 className="page-title" style={{ marginTop: '0.2rem' }}>
            System Infrastructure
          </h1>
          <p className="page-subtitle">
            Live connectivity checks for database, queue workers, and object storage.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => void loadHealth()}
          disabled={loading}
        >
          {loading ? 'Checking...' : 'Run Health Check'}
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '1rem',
        }}
      >
        {services.map((svc) => (
          <section key={svc.label} className="card" style={{ display: 'grid', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <h2 className="card-title">{svc.label}</h2>
              <span className={`badge ${svc.ok ? 'badge-ok' : 'badge-err'}`}>
                <span className={`status-dot ${svc.ok ? 'status-dot-ok' : 'status-dot-err'}`} />
                {svc.ok ? 'Connected' : 'Unavailable'}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              {svc.desc}
            </p>
          </section>
        ))}
      </div>

      {health && (
        <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
            Overall cluster status: <strong style={{ color: 'var(--text-primary)' }}>{health.status.toUpperCase()}</strong>
          </span>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Checked at {new Date(health.timestamp).toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
}
