import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { ApiError } from '../../api/ApiClient';
import { analyticsApi, CampaignAnalytics } from '../../api/AnalyticsApi';
import { AIProviderName, campaignApi } from '../../api/CampaignApi';
import { CampaignOutletContext } from './CampaignLayout';

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

export function CampaignOverviewPage() {
  const navigate = useNavigate();
  const { campaign, reloadCampaign } = useOutletContext<CampaignOutletContext>();
  const [analytics, setAnalytics] = useState<CampaignAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [name, setName] = useState(campaign.name);
  const [description, setDescription] = useState(campaign.description ?? '');
  const [aiProvider, setAiProvider] = useState<'' | AIProviderName>(
    campaign.aiConfig?.provider ?? '',
  );
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiModel, setAiModel] = useState(campaign.aiConfig?.model ?? '');
  const [aiAccountId, setAiAccountId] = useState(campaign.aiConfig?.accountId ?? '');
  const [fallbackToSystem, setFallbackToSystem] = useState(
    campaign.aiConfig?.fallbackToSystem ?? false,
  );
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      const data = await analyticsApi.getAnalytics(campaign.id);
      setAnalytics(data);
      setAnalyticsError(null);
    } catch (err) {
      setAnalyticsError(err instanceof ApiError ? err.message : 'Failed to load analytics');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [campaign.id]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (campaign.status !== 'ACTIVE') return;
    const timer = window.setInterval(() => {
      void loadAnalytics();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [campaign.status, loadAnalytics]);

  useEffect(() => {
    setName(campaign.name);
    setDescription(campaign.description ?? '');
    setAiProvider(campaign.aiConfig?.provider ?? '');
    setAiApiKey('');
    setAiModel(campaign.aiConfig?.model ?? '');
    setAiAccountId(campaign.aiConfig?.accountId ?? '');
    setFallbackToSystem(campaign.aiConfig?.fallbackToSystem ?? false);
  }, [campaign.id, campaign.name, campaign.description, campaign.aiConfig]);

  const isAiDirty =
    aiProvider !== (campaign.aiConfig?.provider ?? '') ||
    aiApiKey.trim().length > 0 ||
    aiModel.trim() !== (campaign.aiConfig?.model ?? '') ||
    aiAccountId.trim() !== (campaign.aiConfig?.accountId ?? '') ||
    fallbackToSystem !== (campaign.aiConfig?.fallbackToSystem ?? false);

  const isDirty =
    name.trim() !== campaign.name ||
    description.trim() !== (campaign.description ?? '') ||
    isAiDirty;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setSaveError('Campaign name cannot be empty.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSavedMsg(null);
    try {
      await campaignApi.update(campaign.id, {
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        ...(isAiDirty
          ? {
              aiConfig: aiProvider
                ? {
                    provider: aiProvider,
                    ...(aiApiKey.trim() ? { apiKey: aiApiKey.trim() } : {}),
                    model: aiModel.trim() || null,
                    accountId: aiProvider === 'cloudflare' ? aiAccountId.trim() || null : null,
                    fallbackToSystem,
                  }
                : null,
            }
          : {}),
      });
      await reloadCampaign();
      setSavedMsg('Changes saved.');
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Failed to update campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCampaign = async () => {
    setDeleting(true);
    setSaveError(null);
    try {
      await campaignApi.remove(campaign.id);
      navigate('/campaigns');
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Failed to delete campaign');
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {analyticsError && <div className="alert-error">{analyticsError}</div>}

      {analyticsLoading && !analytics ? (
        <div className="card">
          <div className="skeleton" style={{ width: '100%', height: '140px' }} />
        </div>
      ) : (
        analytics && (
          <>
            {/* Top Bento Metrics + Final Qualified Highlight */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
                gap: '0.875rem',
              }}
            >
              <div className="card" style={{ padding: '1.125rem' }}>
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
                  Imported Leads
                </div>
                <div className="mono" style={{ fontSize: '1.625rem', fontWeight: 700, marginTop: '0.35rem' }}>
                  {analytics.totalImportedLeads.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {analytics.uniqueCompaniesIdentified.toLocaleString()} unique companies
                </div>
              </div>

              <div className="card" style={{ padding: '1.125rem' }}>
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
                  Company Fit
                </div>
                <div className="mono" style={{ fontSize: '1.625rem', fontWeight: 700, marginTop: '0.35rem' }}>
                  {analytics.leadsPassingCompanyFit.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {pct(analytics.leadsPassingCompanyFit, analytics.totalImportedLeads)}% of imported
                </div>
              </div>

              <div className="card" style={{ padding: '1.125rem' }}>
                <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
                  Title Fit
                </div>
                <div className="mono" style={{ fontSize: '1.625rem', fontWeight: 700, marginTop: '0.35rem' }}>
                  {analytics.leadsPassingTitleFit.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {pct(analytics.leadsPassingTitleFit, analytics.totalImportedLeads)}% of imported
                </div>
              </div>

              <div
                className="card"
                style={{
                  padding: '1.125rem',
                  background: 'linear-gradient(135deg, #141619 0%, #1f2937 100%)',
                  color: '#ffffff',
                  borderColor: '#141619',
                }}
              >
                <div className="eyebrow" style={{ color: '#6ee7b7' }}>
                  Final Qualified
                </div>
                <div className="mono" style={{ fontSize: '1.625rem', fontWeight: 700, marginTop: '0.35rem', color: '#ffffff' }}>
                  {analytics.finalQualifiedLeads.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '0.25rem' }}>
                  {pct(analytics.finalQualifiedLeads, analytics.totalImportedLeads)}% overall yield
                </div>
              </div>
            </div>

            {/* Visual Funnel + Drop Breakdown Split */}
            <div className="grid-2-col">
              <section className="card" style={{ display: 'grid', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div className="eyebrow">Conversion Funnel</div>
                    <h2 className="card-title" style={{ marginTop: '0.2rem' }}>
                      Lead Retention by Stage
                    </h2>
                  </div>
                  <Link to={`/campaigns/${campaign.id}/results`} className="btn btn-secondary btn-sm">
                    Inspect Leads &rarr;
                  </Link>
                </div>

                {[
                  {
                    label: '1. Validated & Imported',
                    count: analytics.totalImportedLeads,
                    color: '#4a4e57',
                  },
                  {
                    label: '2. Passed Company Fit',
                    count: analytics.leadsPassingCompanyFit,
                    color: '#ea580c',
                  },
                  {
                    label: '3. Passed Title Fit',
                    count: analytics.leadsPassingTitleFit,
                    color: '#d97706',
                  },
                  {
                    label: '4. Final Qualified (Post-Checked)',
                    count: analytics.finalQualifiedLeads,
                    color: '#0f766e',
                  },
                ].map((stage) => {
                  const ratio = pct(stage.count, analytics.totalImportedLeads);
                  return (
                    <div key={stage.label} style={{ display: 'grid', gap: '0.35rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem' }}>
                        <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{stage.label}</span>
                        <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {stage.count.toLocaleString()} ({ratio}%)
                        </span>
                      </div>
                      <div
                        style={{
                          height: '8px',
                          borderRadius: '999px',
                          background: 'var(--bg-subtle)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${ratio}%`,
                            height: '100%',
                            background: stage.color,
                            borderRadius: '999px',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </section>

              <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '1.125rem 1.25rem', borderBottom: '1px solid var(--border-default)' }}>
                  <div className="eyebrow">Exclusions</div>
                  <h2 className="card-title" style={{ marginTop: '0.2rem' }}>
                    Drop &amp; Rejection Breakdown
                  </h2>
                </div>
                <table className="table">
                  <tbody>
                    <tr>
                      <td>Blank emails (dropped at ingestion)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.blankEmailDrops.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td>Malformed emails (dropped at ingestion)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.malformedEmailDrops.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td>Duplicate emails (deduplicated)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.duplicateEmailDrops.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td>Company no fit (unique companies)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.companyNoFitCount.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td>Title no fit (unique titles)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.titleNoFitCount.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td>Personal email drops (post-check)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.personalEmailDrops.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td>Domain mismatch drops (post-check)</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {analytics.domainMismatchDrops.toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>
            </div>
          </>
        )
      )}

      {/* Campaign Settings */}
      <section className="card">
        <div style={{ marginBottom: '1rem' }}>
          <div className="eyebrow">Configuration</div>
          <h2 className="card-title" style={{ marginTop: '0.2rem' }}>
            Campaign Settings &amp; AI Override
          </h2>
        </div>

        <form onSubmit={handleSave} style={{ display: 'grid', gap: '1rem', maxWidth: '640px' }}>
          <div className="grid-2-col">
            <div>
              <label htmlFor="edit-name" className="field-label">
                Name
              </label>
              <input
                id="edit-name"
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="edit-ai-provider" className="field-label">
                Custom AI Provider (Optional)
              </label>
              <select
                id="edit-ai-provider"
                className="select"
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as '' | AIProviderName)}
              >
                <option value="">Use Server Default</option>
                <option value="groq">Groq</option>
                <option value="nvidia">NVIDIA NIM</option>
                <option value="cloudflare">Cloudflare Workers AI</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="edit-description" className="field-label">
              Description
            </label>
            <textarea
              id="edit-description"
              className="input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{ height: 'auto', padding: '0.5rem 0.75rem' }}
            />
          </div>

          {aiProvider && (
            <div className="card-subtle" style={{ display: 'grid', gap: '0.875rem' }}>
              <div className="grid-2-col">
                <div>
                  <label htmlFor="edit-ai-key" className="field-label">
                    API Key
                  </label>
                  <input
                    id="edit-ai-key"
                    type="password"
                    className="input"
                    placeholder={
                      campaign.aiConfig?.hasApiKey
                        ? 'Saved (leave blank to keep)'
                        : 'Enter your API key'
                    }
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="edit-ai-model" className="field-label">
                    Model (Optional)
                  </label>
                  <input
                    id="edit-ai-model"
                    type="text"
                    className="input"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="Leave blank for provider default"
                  />
                </div>
              </div>

              {aiProvider === 'cloudflare' && (
                <div>
                  <label htmlFor="edit-ai-account" className="field-label">
                    Cloudflare Account ID
                  </label>
                  <input
                    id="edit-ai-account"
                    type="text"
                    className="input"
                    value={aiAccountId}
                    onChange={(e) => setAiAccountId(e.target.value)}
                    placeholder="Enter Cloudflare Account ID"
                  />
                </div>
              )}

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.8125rem',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={fallbackToSystem}
                  onChange={(e) => setFallbackToSystem(e.target.checked)}
                />
                Fall back to server keys if my key hits rate limits
              </label>
            </div>
          )}

          {saveError && <div className="alert-error">{saveError}</div>}
          {savedMsg && <div className="alert-success">{savedMsg}</div>}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
              paddingTop: '0.5rem',
              borderTop: '1px solid var(--border-default)',
            }}
          >
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!isDirty || saving || deleting}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={deleting || saving}
            >
              Delete Campaign
            </button>
          </div>
        </form>
      </section>

      {confirmDeleteOpen && (
        <div className="modal-backdrop" onClick={() => !deleting && setConfirmDeleteOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow" style={{ color: 'var(--status-err-text)' }}>
              Confirm Deletion
            </div>
            <h2 className="card-title" style={{ marginTop: '0.35rem', fontSize: '1.125rem' }}>
              Delete &ldquo;{campaign.name}&rdquo;?
            </h2>
            <p style={{ margin: '0.625rem 0 1.25rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              This permanently removes all leads, companies, prompts, and exports for this campaign.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.625rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                style={{ background: '#dc2626', color: '#ffffff', borderColor: '#dc2626' }}
                onClick={() => void handleDeleteCampaign()}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
