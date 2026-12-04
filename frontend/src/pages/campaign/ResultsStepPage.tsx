import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ApiError } from '../../api/ApiClient';
import { analyticsApi, CampaignAnalytics } from '../../api/AnalyticsApi';
import { exportApi, ExportJob } from '../../api/ExportApi';
import {
  LeadProcessingStatus,
  LeadResult,
  QualificationStatus,
  RejectionReasonFilter,
  resultsApi,
  ResultSortField,
} from '../../api/ResultsApi';
import { CampaignOutletContext } from './CampaignLayout';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFitLabel(status: QualificationStatus): string {
  if (status === 'QUALIFIED') return 'Fit';
  if (status === 'DISQUALIFIED') return 'No Fit';
  if (status === 'FAILED') return 'Failed';
  return '—';
}

function getFitBadgeClass(status: QualificationStatus | LeadProcessingStatus): string {
  if (status === 'QUALIFIED') return 'badge-ok';
  if (status === 'DISQUALIFIED' || status === 'FAILED') return 'badge-err';
  return '';
}

export function ResultsStepPage() {
  const { campaign, reloadCampaign } = useOutletContext<CampaignOutletContext>();

  const [analytics, setAnalytics] = useState<CampaignAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [exportsList, setExportsList] = useState<ExportJob[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [qualifiedOnlyExport, setQualifiedOnlyExport] = useState(true);

  const [leads, setLeads] = useState<LeadResult[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsError, setLeadsError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadProcessingStatus | ''>('');
  const [companyFitFilter, setCompanyFitFilter] = useState<QualificationStatus | ''>('');
  const [titleFitFilter, setTitleFitFilter] = useState<QualificationStatus | ''>('');
  const [rejectionFilter, setRejectionFilter] = useState<RejectionReasonFilter | ''>('');
  const [sortBy, setSortBy] = useState<ResultSortField>('rowNumber');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const pageSize = 50;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const data = await analyticsApi.getAnalytics(campaign.id);
      setAnalytics(data);
    } catch (err) {
      setAnalyticsError(err instanceof ApiError ? err.message : 'Failed to load analytics');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [campaign.id]);

  const loadExports = useCallback(async () => {
    try {
      const data = await exportApi.list(campaign.id);
      setExportsList(data.items);
    } catch {
      // Non-blocking on initial load
    }
  }, [campaign.id]);

  const loadLeads = useCallback(async () => {
    setLeadsLoading(true);
    setLeadsError(null);
    try {
      const data = await resultsApi.listLeads(campaign.id, {
        page,
        pageSize,
        status: statusFilter,
        companyFit: companyFitFilter,
        titleFit: titleFitFilter,
        rejectionReason: rejectionFilter,
        search: debouncedSearch,
        sortBy,
        sortOrder,
      });
      setLeads(data.items);
      setTotalPages(data.pagination.totalPages);
      setTotalItems(data.pagination.totalItems);
    } catch (err) {
      setLeadsError(err instanceof ApiError ? err.message : 'Failed to load leads');
    } finally {
      setLeadsLoading(false);
    }
  }, [
    campaign.id,
    page,
    statusFilter,
    companyFitFilter,
    titleFitFilter,
    rejectionFilter,
    debouncedSearch,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    void loadAnalytics();
    void loadExports();
  }, [loadAnalytics, loadExports]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const hasActiveExport = exportsList.some(
    (e) => e.status === 'PENDING' || e.status === 'PROCESSING',
  );

  const isLiveQualification =
    campaign.status === 'ACTIVE' &&
    [
      'INGESTING',
      'EXTRACTING_ICP',
      'QUALIFYING_COMPANIES',
      'QUALIFYING_TITLES',
      'RUNNING_POST_CHECKS',
    ].includes(campaign.currentStage);

  useEffect(() => {
    if (!isLiveQualification) return;
    const timer = window.setInterval(() => {
      void Promise.all([loadAnalytics(), loadLeads(), reloadCampaign()]);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isLiveQualification, loadAnalytics, loadLeads, reloadCampaign]);

  useEffect(() => {
    if (!hasActiveExport) return;
    const timer = window.setInterval(() => {
      void loadExports();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActiveExport, loadExports]);

  const handleRequestExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await exportApi.create(campaign.id, qualifiedOnlyExport);
      await loadExports();
    } catch (err) {
      setExportError(err instanceof ApiError ? err.message : 'Failed to start CSV export');
    } finally {
      setExporting(false);
    }
  };

  const handleSort = (field: ResultSortField) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const renderSortIndicator = (field: ResultSortField) => {
    if (sortBy !== field) return null;
    return sortOrder === 'asc' ? ' ↑' : ' ↓';
  };

  const latestExport = exportsList[0] ?? null;

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Analytics Funnel Summary */}
      <section className="card" style={{ display: 'grid', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span className="eyebrow">Telemetry</span>
              {isLiveQualification && (
                <span className="badge badge-info" style={{ padding: '0.125rem 0.5rem', fontSize: '0.6875rem' }}>
                  <span className="status-dot status-dot-info pulse-dot" />
                  Live 3s
                </span>
              )}
            </div>
            <h2 className="card-title" style={{ marginTop: '0.2rem' }}>
              Campaign Analytics &amp; Quick Filters
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void loadAnalytics()}
            disabled={analyticsLoading}
          >
            {analyticsLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {analyticsError && <div className="alert-error">{analyticsError}</div>}

        {analyticsLoading && !analytics && (
          <div className="skeleton" style={{ width: '100%', height: '84px' }} />
        )}

        {analytics && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                gap: '0.75rem',
              }}
            >
              <div className="card-subtle">
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>Imported Leads</div>
                <div className="mono" style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: '0.25rem' }}>
                  {analytics.totalImportedLeads.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {analytics.blankEmailDrops} blank &bull; {analytics.malformedEmailDrops} invalid &bull;{' '}
                  {analytics.duplicateEmailDrops} dup
                </div>
              </div>

              <div className="card-subtle">
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>Company Fit</div>
                <div className="mono" style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: '0.25rem' }}>
                  {analytics.leadsPassingCompanyFit.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {analytics.companyFitCount} fit / {analytics.companyNoFitCount} no-fit (
                  {analytics.uniqueCompaniesIdentified} cos)
                </div>
              </div>

              <div className="card-subtle">
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>Title Fit</div>
                <div className="mono" style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: '0.25rem' }}>
                  {analytics.leadsPassingTitleFit.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {analytics.titleFitCount} fit / {analytics.titleNoFitCount} no-fit (
                  {analytics.uniqueTitlesEvaluated} titles)
                </div>
              </div>

              <div className="card-subtle">
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>Post-Check Drops</div>
                <div className="mono" style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: '0.25rem' }}>
                  {(analytics.personalEmailDrops + analytics.domainMismatchDrops).toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {analytics.personalEmailDrops} personal &bull; {analytics.domainMismatchDrops} mismatch
                </div>
              </div>

              <div
                className="card-subtle"
                style={{
                  background: 'linear-gradient(135deg, #141619 0%, #1f2937 100%)',
                  color: '#ffffff',
                  borderColor: '#141619',
                }}
              >
                <div className="eyebrow" style={{ color: '#6ee7b7' }}>Final Qualified</div>
                <div className="mono" style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: '0.25rem', color: '#ffffff' }}>
                  {analytics.finalQualifiedLeads.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '0.25rem' }}>
                  Ready for CSV export
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Company Fit:
              </span>
              <div className="filter-pills">
                {(
                  [
                    { value: '', label: `All (${analytics.totalImportedLeads.toLocaleString()})` },
                    {
                      value: 'QUALIFIED',
                      label: `Company Fit (${analytics.leadsPassingCompanyFit.toLocaleString()})`,
                    },
                    { value: 'DISQUALIFIED', label: 'Company No-Fit' },
                    { value: 'PENDING', label: 'Pending' },
                    { value: 'FAILED', label: 'Failed' },
                  ] as Array<{ value: QualificationStatus | ''; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.value || 'ALL'}
                    type="button"
                    className={`filter-pill${companyFitFilter === opt.value ? ' active' : ''}`}
                    onClick={() => {
                      setCompanyFitFilter(opt.value);
                      setPage(1);
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      {/* CSV Export Panel */}
      <section className="card" style={{ display: 'grid', gap: '0.875rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>
            <div className="eyebrow">Export Pipeline</div>
            <h3 className="card-title" style={{ marginTop: '0.15rem' }}>Streamed CSV Export</h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.8125rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={qualifiedOnlyExport}
                onChange={(e) => setQualifiedOnlyExport(e.target.checked)}
              />
              Qualified leads only
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleRequestExport()}
              disabled={exporting || hasActiveExport}
            >
              {exporting || hasActiveExport ? 'Exporting CSV...' : 'Generate CSV Export'}
            </button>
          </div>
        </div>

        {exportError && <div className="alert-error">{exportError}</div>}

        {latestExport && (
          <div
            className="card-subtle"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
              fontSize: '0.8125rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap' }}>
              <span
                className={`badge ${
                  latestExport.status === 'COMPLETED'
                    ? 'badge-ok'
                    : latestExport.status === 'FAILED'
                      ? 'badge-err'
                      : 'badge-warn'
                }`}
              >
                {latestExport.status}
              </span>
              <span style={{ fontWeight: 600 }}>{latestExport.filename}</span>
              {latestExport.status === 'COMPLETED' && (
                <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                  {latestExport.rowCount.toLocaleString()} rows &bull; {formatBytes(latestExport.sizeBytes)}
                </span>
              )}
              {latestExport.errorMessage && (
                <span style={{ color: 'var(--status-err-text)' }}>{latestExport.errorMessage}</span>
              )}
            </div>

            {latestExport.status === 'COMPLETED' && latestExport.downloadUrl && (
              <a
                href={latestExport.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-dark btn-sm"
              >
                Download CSV &darr;
              </a>
            )}
          </div>
        )}
      </section>

      {/* Paginated Leads Inspector */}
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border-default)',
            background: 'var(--bg-surface-alt)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>
            <div className="eyebrow">Lead Inspector</div>
            <h3 className="card-title" style={{ marginTop: '0.15rem' }}>
              Leads ({totalItems.toLocaleString()})
            </h3>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="search"
              className="input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, company, title..."
              style={{ width: '235px', height: '34px' }}
            />

            <select
              className="select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as LeadProcessingStatus | '');
                setPage(1);
              }}
              style={{ width: '140px', height: '34px', padding: '0 0.5rem' }}
            >
              <option value="">All Statuses</option>
              <option value="QUALIFIED">Qualified</option>
              <option value="DISQUALIFIED">Disqualified</option>
              <option value="INGESTED">Ingested</option>
              <option value="FAILED">Failed</option>
            </select>

            <select
              className="select"
              value={companyFitFilter}
              onChange={(e) => {
                setCompanyFitFilter(e.target.value as QualificationStatus | '');
                setPage(1);
              }}
              style={{ width: '145px', height: '34px', padding: '0 0.5rem' }}
            >
              <option value="">Company: All</option>
              <option value="QUALIFIED">Company: Fit</option>
              <option value="DISQUALIFIED">Company: No Fit</option>
              <option value="PENDING">Company: Pending</option>
              <option value="FAILED">Company: Failed</option>
            </select>

            <select
              className="select"
              value={titleFitFilter}
              onChange={(e) => {
                setTitleFitFilter(e.target.value as QualificationStatus | '');
                setPage(1);
              }}
              style={{ width: '135px', height: '34px', padding: '0 0.5rem' }}
            >
              <option value="">Title: All</option>
              <option value="QUALIFIED">Title: Fit</option>
              <option value="DISQUALIFIED">Title: No Fit</option>
              <option value="PENDING">Title: Pending</option>
            </select>

            <select
              className="select"
              value={rejectionFilter}
              onChange={(e) => {
                setRejectionFilter(e.target.value as RejectionReasonFilter | '');
                setPage(1);
              }}
              style={{ width: '170px', height: '34px', padding: '0 0.5rem' }}
            >
              <option value="">Rejection: Any</option>
              <option value="COMPANY_DISQUALIFIED">Company Disqualified</option>
              <option value="TITLE_DISQUALIFIED">Title Disqualified</option>
              <option value="PERSONAL_EMAIL_PROVIDER">Personal Email</option>
              <option value="DOMAIN_MISMATCH">Domain Mismatch</option>
            </select>
          </div>
        </div>

        {leadsLoading && (
          <div style={{ padding: '1.25rem' }}>
            <div className="skeleton" style={{ width: '100%', height: '140px' }} />
          </div>
        )}

        {!leadsLoading && leadsError && (
          <div className="alert-error" style={{ margin: '1rem 1.25rem' }}>{leadsError}</div>
        )}

        {!leadsLoading && !leadsError && leads.length === 0 && (
          <p style={{ margin: 0, padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No leads match the selected filters.
          </p>
        )}

        {!leadsLoading && !leadsError && leads.length > 0 && (
          <>
            <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('rowNumber')}>
                      #{renderSortIndicator('rowNumber')}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('firstName')}>
                      Contact{renderSortIndicator('firstName')}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('email')}>
                      Email{renderSortIndicator('email')}
                    </th>
                    <th>Company</th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('jobTitle')}>
                      Job Title{renderSortIndicator('jobTitle')}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('companyFitStatus')}>
                      Company Fit{renderSortIndicator('companyFitStatus')}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('titleFitStatus')}>
                      Title Fit{renderSortIndicator('titleFitStatus')}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('processingStatus')}>
                      Final{renderSortIndicator('processingStatus')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => {
                    const fullName = [
                      lead.cleanedFirstName ?? lead.firstName,
                      lead.cleanedLastName ?? lead.lastName,
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <tr key={lead.id}>
                        <td className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {lead.rowNumber}
                        </td>
                        <td style={{ fontWeight: 600 }}>{fullName || '—'}</td>
                        <td className="mono" style={{ fontSize: '0.75rem' }}>
                          {lead.email}
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{lead.companyName ?? '—'}</div>
                          {lead.companyDomain && (
                            <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {lead.companyDomain}
                            </div>
                          )}
                        </td>
                        <td style={{ fontSize: '0.8125rem' }}>{lead.jobTitle ?? '—'}</td>
                        <td>
                          <span className={`badge ${getFitBadgeClass(lead.companyFitStatus)}`}>
                            {formatFitLabel(lead.companyFitStatus)}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${getFitBadgeClass(lead.titleFitStatus)}`}>
                            {formatFitLabel(lead.titleFitStatus)}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${getFitBadgeClass(lead.processingStatus)}`}>
                            {lead.processingStatus}
                          </span>
                          {lead.postCheckFailureReasons.length > 0 && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--status-err-text)', marginTop: '0.2rem' }}>
                              {lead.postCheckFailureReasons[0]}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div
                style={{
                  padding: '0.875rem 1.25rem',
                  borderTop: '1px solid var(--border-default)',
                  background: 'var(--bg-surface-alt)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Page {page} / {totalPages}
                </span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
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
          </>
        )}
      </section>
    </div>
  );
}
