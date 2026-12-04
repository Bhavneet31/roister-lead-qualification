import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/ApiClient';
import { Campaign, campaignApi, CampaignStatus } from '../api/CampaignApi';

type StatusFilter = 'ALL' | CampaignStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All Campaigns' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Processing' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
];

const STAGE_PROGRESS_PCT: Record<string, number> = {
  CREATED: 5,
  UPLOADED: 15,
  INGESTING: 25,
  EXTRACTING_ICP: 35,
  AWAITING_PROMPT_REVIEW: 48,
  QUALIFYING_COMPANIES: 65,
  QUALIFYING_TITLES: 82,
  RUNNING_POST_CHECKS: 92,
  EXPORTING: 96,
  COMPLETED: 100,
};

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

function getDefaultTargetRoute(campaign: Campaign): string {
  if (campaign.status === 'COMPLETED' || campaign.currentStage === 'COMPLETED') {
    return `/campaigns/${campaign.id}/overview`;
  }
  if (campaign.currentStage === 'AWAITING_PROMPT_REVIEW') {
    return `/campaigns/${campaign.id}/prompts`;
  }
  if (campaign.currentStage === 'CREATED') {
    return `/campaigns/${campaign.id}/upload`;
  }
  return `/campaigns/${campaign.id}/processing`;
}

export function CampaignListPage() {
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [confirmDelete, setConfirmDelete] = useState<Campaign | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const pageSize = 10;

  const loadCampaigns = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await campaignApi.list(targetPage, pageSize);
      setCampaigns(data.items);
      setTotalPages(data.pagination.totalPages);
      setTotalItems(data.pagination.totalItems);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to load campaigns';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCampaigns(page);
  }, [page, loadCampaigns]);

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeletingId(confirmDelete.id);
    setError(null);
    try {
      await campaignApi.remove(confirmDelete.id);
      setConfirmDelete(null);
      await loadCampaigns(page);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete campaign');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [campaigns, searchQuery, statusFilter]);

  const activeCount = campaigns.filter((c) => c.status === 'ACTIVE').length;
  const completedCount = campaigns.filter((c) => c.status === 'COMPLETED').length;

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      {/* Editorial Hero Header */}
      <section className="hero-banner">
        <div>
          <div
            className="eyebrow"
            style={{ color: '#fdba74', marginBottom: '0.35rem' }}
          >
            Lead Evaluation Pipeline
          </div>
          <h1 className="page-title" style={{ color: '#ffffff' }}>
            Qualification Campaigns
          </h1>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.875rem', color: '#cbd5e1' }}>
            Ingest prospect CSVs, extract ICP criteria, score companies &amp; titles, and export verified leads.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              gap: '1.25rem',
              padding: '0.625rem 1rem',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
            }}
          >
            <div>
              <div style={{ fontSize: '0.6875rem', color: '#9ca3af', textTransform: 'uppercase' }}>
                Total
              </div>
              <div className="mono" style={{ fontSize: '1.125rem', fontWeight: 700, color: '#ffffff' }}>
                {totalItems}
              </div>
            </div>
            <div style={{ width: '1px', background: 'rgba(255, 255, 255, 0.12)' }} />
            <div>
              <div style={{ fontSize: '0.6875rem', color: '#9ca3af', textTransform: 'uppercase' }}>
                Active
              </div>
              <div className="mono" style={{ fontSize: '1.125rem', fontWeight: 700, color: '#fdba74' }}>
                {activeCount}
              </div>
            </div>
            <div style={{ width: '1px', background: 'rgba(255, 255, 255, 0.12)' }} />
            <div>
              <div style={{ fontSize: '0.6875rem', color: '#9ca3af', textTransform: 'uppercase' }}>
                Done
              </div>
              <div className="mono" style={{ fontSize: '1.125rem', fontWeight: 700, color: '#6ee7b7' }}>
                {completedCount}
              </div>
            </div>
          </div>

          <Link to="/campaigns/new" className="btn btn-primary">
            + New Campaign
          </Link>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border-default)',
            background: 'var(--bg-surface-alt)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.875rem',
            flexWrap: 'wrap',
          }}
        >
          <div className="filter-pills">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`filter-pill${statusFilter === f.value ? ' active' : ''}`}
                onClick={() => setStatusFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            className="input"
            placeholder="Search by name or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: 'min(280px, 100%)', height: '36px' }}
          />
        </div>

        {error && (
          <div className="alert-error" style={{ margin: '1rem 1.25rem' }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <div className="skeleton" style={{ width: '100%', height: '42px' }} />
            <div className="skeleton" style={{ width: '100%', height: '42px' }} />
            <div className="skeleton" style={{ width: '100%', height: '42px' }} />
          </div>
        ) : filteredCampaigns.length === 0 ? (
          <div style={{ padding: '3.25rem 1.5rem', textAlign: 'center' }}>
            <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-primary)' }}>
              No campaigns match this view
            </div>
            <p style={{ margin: '0.35rem 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              Create a new campaign to upload a prospect CSV and ICP document.
            </p>
            <Link to="/campaigns/new" className="btn btn-primary btn-sm">
              + Create Campaign
            </Link>
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Pipeline Stage</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCampaigns.map((c) => {
                  const badge = getStatusBadge(c.status);
                  const pct = STAGE_PROGRESS_PCT[c.currentStage] ?? 10;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => navigate(getDefaultTargetRoute(c))}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{c.name}</div>
                        {c.description && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-muted)',
                              marginTop: '0.15rem',
                              maxWidth: '340px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {c.description}
                          </div>
                        )}
                      </td>
                      <td style={{ minWidth: '185px' }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                          {formatStage(c.currentStage)}
                        </div>
                        <div
                          style={{
                            marginTop: '0.35rem',
                            height: '5px',
                            width: '130px',
                            borderRadius: '999px',
                            background: 'var(--bg-subtle)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background:
                                c.status === 'COMPLETED'
                                  ? 'var(--teal-primary)'
                                  : c.status === 'FAILED'
                                    ? 'var(--status-err-dot)'
                                    : 'var(--accent-primary)',
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <span className={badge.className}>
                          <span className={`status-dot ${badge.dotClass}`} />
                          {badge.label}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {new Date(c.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td
                        style={{ textAlign: 'right', whiteSpace: 'nowrap' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'center' }}>
                          <Link
                            to={getDefaultTargetRoute(c)}
                            className="btn btn-secondary btn-sm"
                          >
                            Open Workspace
                          </Link>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => setConfirmDelete(c)}
                            disabled={deletingId === c.id}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div
            style={{
              padding: '0.875rem 1.25rem',
              borderTop: '1px solid var(--border-default)',
              background: 'var(--bg-surface-alt)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.8125rem',
              color: 'var(--text-muted)',
            }}
          >
            <span className="mono">
              Page {page} / {totalPages} &bull; {totalItems} campaigns
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => !deletingId && setConfirmDelete(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow" style={{ color: 'var(--status-err-text)' }}>
              Confirm Deletion
            </div>
            <h2 className="card-title" style={{ marginTop: '0.35rem', fontSize: '1.125rem' }}>
              Delete &ldquo;{confirmDelete.name}&rdquo;?
            </h2>
            <p style={{ margin: '0.625rem 0 1.25rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              This permanently removes all imported leads, companies, qualification prompts, and export records for this campaign.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.625rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmDelete(null)}
                disabled={Boolean(deletingId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                style={{ background: '#dc2626', color: '#ffffff', borderColor: '#dc2626' }}
                onClick={() => void handleConfirmDelete()}
                disabled={Boolean(deletingId)}
              >
                {deletingId ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
