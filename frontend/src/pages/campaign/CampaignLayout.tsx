import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { ApiError } from '../../api/ApiClient';
import { Campaign, campaignApi, CampaignStatus, CampaignStatusResponse } from '../../api/CampaignApi';

export interface CampaignOutletContext {
  campaign: Campaign;
  statusInfo: CampaignStatusResponse | null;
  reloadCampaign: () => Promise<void>;
}

const TABS = [
  { num: '01', path: 'overview', label: 'Overview' },
  { num: '02', path: 'upload', label: 'Files' },
  { num: '03', path: 'prompts', label: 'Prompts' },
  { num: '04', path: 'processing', label: 'Pipeline' },
  { num: '05', path: 'results', label: 'Leads & Export' },
];

function getStatusBadge(status: CampaignStatus): {
  label: string;
  className: string;
  dotClass: string;
} {
  switch (status) {
    case 'COMPLETED':
      return { label: 'Completed', className: 'badge badge-ok', dotClass: 'status-dot-ok' };
    case 'ACTIVE':
      return {
        label: 'Processing',
        className: 'badge badge-info',
        dotClass: 'status-dot-info pulse-dot',
      };
    case 'PAUSED':
      return { label: 'Paused', className: 'badge badge-warn', dotClass: 'status-dot-warn' };
    case 'FAILED':
      return { label: 'Failed', className: 'badge badge-err', dotClass: 'status-dot-err' };
    default:
      return { label: 'Draft', className: 'badge', dotClass: 'status-dot-muted' };
  }
}

function formatStage(stage: string): string {
  return stage
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function CampaignLayout() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [statusInfo, setStatusInfo] = useState<CampaignStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCampaign = useCallback(async () => {
    if (!id) {
      return;
    }
    setLoading((prev) => (campaign ? prev : true));
    setError(null);
    try {
      const [details, status] = await Promise.all([
        campaignApi.getById(id),
        campaignApi.getStatus(id),
      ]);
      setCampaign(details);
      setStatusInfo(status);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to load campaign';
      setError(msg);
      setCampaign(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadCampaign();
  }, [loadCampaign]);

  if (loading && !campaign) {
    return (
      <div className="card" style={{ display: 'grid', gap: '0.75rem' }}>
        <div className="skeleton" style={{ width: '140px', height: '12px' }} />
        <div className="skeleton" style={{ width: '280px', height: '24px' }} />
        <div className="skeleton" style={{ width: '100%', height: '38px', marginTop: '0.5rem' }} />
      </div>
    );
  }

  if (error || !campaign) {
    return (
      <div className="card">
        <h2 className="card-title" style={{ marginBottom: '0.5rem' }}>
          Campaign Unavailable
        </h2>
        <div className="alert-error" style={{ marginBottom: '1rem' }}>
          {error ?? 'Campaign not found'}
        </div>
        <Link to="/campaigns" className="btn btn-secondary btn-sm">
          &larr; Back to Campaigns
        </Link>
      </div>
    );
  }

  const activeStatus = statusInfo?.status ?? campaign.status;
  const activeStage = statusInfo?.currentStage ?? campaign.currentStage;
  const badge = getStatusBadge(activeStatus);

  return (
    <div>
      <div
        className="card"
        style={{
          marginBottom: '1.25rem',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'grid', gap: '0.25rem' }}>
          <Link
            to="/campaigns"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.75rem',
              fontWeight: 600,
              color: 'var(--text-muted)',
              width: 'fit-content',
            }}
          >
            &larr; All Campaigns
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ fontSize: '1.375rem' }}>
              {campaign.name}
            </h1>
            <span className={badge.className}>
              <span className={`status-dot ${badge.dotClass}`} />
              {badge.label}
            </span>
          </div>
          {campaign.description && (
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              {campaign.description}
            </p>
          )}
        </div>

        <div style={{ textAlign: 'right' }}>
          <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
            Current Stage
          </div>
          <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
            {formatStage(activeStage)}
          </div>
        </div>
      </div>

      <nav className="step-rail" aria-label="Campaign sections">
        {TABS.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            className={({ isActive }) => `step-rail-link${isActive ? ' active' : ''}`}
          >
            <span className="step-rail-num">{tab.num}</span>
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </nav>

      <Outlet context={{ campaign, statusInfo, reloadCampaign: loadCampaign }} />
    </div>
  );
}
