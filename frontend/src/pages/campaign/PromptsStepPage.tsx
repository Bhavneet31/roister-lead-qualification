import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { ApiError } from '../../api/ApiClient';
import { CampaignPromptsBundle, promptApi, PromptType } from '../../api/PromptApi';
import { CampaignOutletContext } from './CampaignLayout';

function renderTagGroup(label: string, items: string[] | undefined) {
  return (
    <div style={{ display: 'grid', gap: '0.35rem' }}>
      <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
      {items && items.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.375rem' }}>
          {items.map((item) => (
            <span key={item} className="tag-chip">
              {item}
            </span>
          ))}
        </div>
      ) : (
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>—</span>
      )}
    </div>
  );
}

export function PromptsStepPage() {
  const { campaign, reloadCampaign } = useOutletContext<CampaignOutletContext>();
  const navigate = useNavigate();

  const [bundle, setBundle] = useState<CampaignPromptsBundle | null>(null);
  const [companyContent, setCompanyContent] = useState('');
  const [titleContent, setTitleContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadPrompts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await promptApi.getPrompts(campaign.id);
      setBundle(data);
      const company = data.prompts.find((p) => p.promptType === 'COMPANY_FIT');
      const title = data.prompts.find((p) => p.promptType === 'TITLE_FIT');
      setCompanyContent(company?.content ?? '');
      setTitleContent(title?.content ?? '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load prompts');
    } finally {
      setLoading(false);
    }
  }, [campaign.id]);

  useEffect(() => {
    void loadPrompts();
  }, [loadPrompts]);

  const handleGenerate = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const data = await promptApi.generate(campaign.id);
      setBundle(data);
      const company = data.prompts.find((p) => p.promptType === 'COMPANY_FIT');
      const title = data.prompts.find((p) => p.promptType === 'TITLE_FIT');
      setCompanyContent(company?.content ?? '');
      setTitleContent(title?.content ?? '');
      setMessage('Prompts regenerated from structured ICP.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate prompts');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (type: PromptType, content: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await promptApi.update(campaign.id, type, content);
      await loadPrompts();
      setMessage(`${type} prompt saved (re-approval required before qualification).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save prompt');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAndQualify = async (startAfterApprove: boolean) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const approved = await promptApi.approveAll(campaign.id);
      setBundle(approved);
      if (startAfterApprove) {
        await promptApi.startQualification(campaign.id);
        await reloadCampaign();
        navigate(`/campaigns/${campaign.id}/processing`);
      } else {
        setMessage('Both prompts approved.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ display: 'grid', gap: '0.75rem' }}>
        <div className="skeleton" style={{ width: '240px', height: '20px' }} />
        <div className="skeleton" style={{ width: '100%', height: '110px' }} />
      </div>
    );
  }

  const companyMeta = bundle?.prompts.find((p) => p.promptType === 'COMPANY_FIT');
  const titleMeta = bundle?.prompts.find((p) => p.promptType === 'TITLE_FIT');
  const icp = bundle?.icpStructuredData;

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Structured ICP Bento Card */}
      <section className="card" style={{ display: 'grid', gap: '1.125rem' }}>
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
            <div className="eyebrow">Extracted Criteria</div>
            <h2 className="card-title" style={{ marginTop: '0.2rem', fontSize: '1.125rem' }}>
              Structured ICP Profile
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy || bundle?.icpStatus !== 'COMPLETED'}
            onClick={() => void handleGenerate()}
          >
            Regenerate Prompts from ICP
          </button>
        </div>

        {icp ? (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="card-subtle" style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>
              <div className="eyebrow" style={{ color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                Executive Summary
              </div>
              {icp.summary}
            </div>

            <div className="grid-2-col">
              {renderTagGroup('Target Industries', icp.targetIndustries)}
              {renderTagGroup('Company Sizes', icp.companySizes)}
              {renderTagGroup('Target Titles', icp.targetTitles)}
              {renderTagGroup('Geographies', icp.geographies)}
              {renderTagGroup('Key Signals', icp.keySignals)}
              {renderTagGroup('Excluded Criteria', icp.excludedCriteria)}
            </div>
          </div>
        ) : (
          <div className="card-subtle" style={{ color: 'var(--text-muted)' }}>
            ICP status: <strong style={{ color: 'var(--text-primary)' }}>{bundle?.icpStatus ?? 'PENDING'}</strong>. Upload and extract an ICP PDF first.
          </div>
        )}
      </section>

      {error && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      {/* Dual Prompt Studio Editors */}
      <div className="grid-2-col">
        <section className="card" style={{ display: 'grid', gap: '0.875rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div>
              <div className="eyebrow">Stage 01 Rules</div>
              <h3 className="card-title" style={{ marginTop: '0.15rem' }}>Company-Fit Prompt</h3>
            </div>
            {companyMeta && (
              <span
                className={`badge ${companyMeta.approvalStatus === 'APPROVED' ? 'badge-ok' : 'badge-warn'}`}
              >
                <span
                  className={`status-dot ${
                    companyMeta.approvalStatus === 'APPROVED' ? 'status-dot-ok' : 'status-dot-warn'
                  }`}
                />
                v{companyMeta.version} &bull; {companyMeta.approvalStatus}
              </span>
            )}
          </div>

          <textarea
            rows={9}
            className="textarea mono"
            style={{ fontSize: '0.8125rem', lineHeight: 1.55 }}
            value={companyContent}
            onChange={(e) => setCompanyContent(e.target.value)}
            disabled={busy}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || companyContent.trim().length < 10}
              onClick={() => void handleSave('COMPANY_FIT', companyContent)}
            >
              Save Company-Fit Prompt
            </button>
          </div>
        </section>

        <section className="card" style={{ display: 'grid', gap: '0.875rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div>
              <div className="eyebrow">Stage 02 Rules</div>
              <h3 className="card-title" style={{ marginTop: '0.15rem' }}>Title-Fit Prompt</h3>
            </div>
            {titleMeta && (
              <span
                className={`badge ${titleMeta.approvalStatus === 'APPROVED' ? 'badge-ok' : 'badge-warn'}`}
              >
                <span
                  className={`status-dot ${
                    titleMeta.approvalStatus === 'APPROVED' ? 'status-dot-ok' : 'status-dot-warn'
                  }`}
                />
                v{titleMeta.version} &bull; {titleMeta.approvalStatus}
              </span>
            )}
          </div>

          <textarea
            rows={9}
            className="textarea mono"
            style={{ fontSize: '0.8125rem', lineHeight: 1.55 }}
            value={titleContent}
            onChange={(e) => setTitleContent(e.target.value)}
            disabled={busy}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || titleContent.trim().length < 10}
              onClick={() => void handleSave('TITLE_FIT', titleContent)}
            >
              Save Title-Fit Prompt
            </button>
          </div>
        </section>
      </div>

      {/* Approval Action Bar */}
      <section
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
          background: 'var(--bg-surface-alt)',
        }}
      >
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
          Both prompts must be approved before launching automated AI qualification.
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy || !companyMeta || !titleMeta}
            onClick={() => void handleApproveAndQualify(false)}
          >
            Approve Both Prompts
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !companyMeta || !titleMeta}
            onClick={() => void handleApproveAndQualify(true)}
          >
            Approve &amp; Start Qualification &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
