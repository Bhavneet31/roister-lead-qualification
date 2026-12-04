import { DragEvent, FormEvent, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/ApiClient';
import { AIProviderName, campaignApi } from '../api/CampaignApi';
import { DirectUploadProgress, uploadFileDirectly } from '../utils/directUpload';

export function CreateCampaignPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [aiProvider, setAiProvider] = useState<'' | AIProviderName>('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiAccountId, setAiAccountId] = useState('');
  const [fallbackToSystem, setFallbackToSystem] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [csvDragging, setCsvDragging] = useState(false);
  const [pdfDragging, setPdfDragging] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [csvProgress, setCsvProgress] = useState<DirectUploadProgress | null>(null);
  const [pdfProgress, setPdfProgress] = useState<DirectUploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const handleSelectCsv = (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Leads file must be a .csv file.');
      return;
    }
    setError(null);
    setCsvFile(file);
  };

  const handleSelectPdf = (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('ICP document must be a .pdf file.');
      return;
    }
    setError(null);
    setPdfFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Campaign name is required.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      setStatusMessage('Creating campaign...');
      const campaign = await campaignApi.create({
        name: name.trim(),
        ...(aiProvider && aiApiKey.trim()
          ? {
              aiConfig: {
                provider: aiProvider,
                apiKey: aiApiKey.trim(),
                model: aiModel.trim() || null,
                accountId: aiProvider === 'cloudflare' ? aiAccountId.trim() || null : null,
                fallbackToSystem,
              },
            }
          : {}),
      });

      if (csvFile) {
        setStatusMessage(`Uploading ${csvFile.name}...`);
        await uploadFileDirectly(campaign.id, 'LEADS_CSV', csvFile, (p) => setCsvProgress(p));
      }

      if (pdfFile) {
        setStatusMessage(`Uploading ${pdfFile.name}...`);
        await uploadFileDirectly(campaign.id, 'ICP_PDF', pdfFile, (p) => setPdfProgress(p));
      }

      if (csvFile || pdfFile) {
        navigate(`/campaigns/${campaign.id}/processing`);
      } else {
        navigate(`/campaigns/${campaign.id}/upload`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err as Error).message || 'Failed to create campaign');
      setStatusMessage(null);
    } finally {
      setSubmitting(false);
    }
  };

  const onDropCsv = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setCsvDragging(false);
    handleSelectCsv(e.dataTransfer.files[0] ?? null);
  };

  const onDropPdf = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setPdfDragging(false);
    handleSelectPdf(e.dataTransfer.files[0] ?? null);
  };

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <Link
            to="/campaigns"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: '0.4rem',
            }}
          >
            &larr; Back to Campaigns
          </Link>
          <h1 className="page-title">Launch New Campaign</h1>
          <p className="page-subtitle">
            Define your campaign, attach your prospect CSV and ICP PDF, and optionally bind a custom AI provider key.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid-create">
        {/* Left Column: Core Inputs & Files */}
        <div className="card" style={{ display: 'grid', gap: '1.25rem' }}>
          {error && <div className="alert-error">{error}</div>}

          <div>
            <label htmlFor="campaign-name" className="field-label">
              Campaign Name
            </label>
            <input
              id="campaign-name"
              type="text"
              className="input"
              placeholder="e.g. Q4 Enterprise SaaS – North America"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="grid-2-col">
            <div>
              <span className="field-label">Prospect List (CSV)</span>
              <div
                className={`dropzone${csvDragging ? ' dragging' : ''}${submitting ? ' disabled' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!submitting) setCsvDragging(true);
                }}
                onDragLeave={() => setCsvDragging(false)}
                onDrop={onDropCsv}
                onClick={() => !submitting && csvInputRef.current?.click()}
              >
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  onChange={(e) => handleSelectCsv(e.target.files?.[0] ?? null)}
                />
                {csvFile ? (
                  <div>
                    <span className="badge badge-teal" style={{ marginBottom: '0.5rem' }}>
                      CSV Attached
                    </span>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                      {csvFile.name}
                    </div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {(csvFile.size / (1024 * 1024)).toFixed(2)} MB &bull; Click to replace
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Drop Leads CSV
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      or <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>browse</span> &bull; up to 110 MB
                    </div>
                  </div>
                )}
              </div>
              {csvProgress && (
                <div style={{ marginTop: '0.625rem' }}>
                  <div style={{ height: '5px', borderRadius: '999px', background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                    <div style={{ width: `${csvProgress.percent}%`, height: '100%', background: 'var(--accent-primary)' }} />
                  </div>
                  <div className="mono" style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Uploading CSV: {csvProgress.percent}%
                  </div>
                </div>
              )}
            </div>

            <div>
              <span className="field-label">Ideal Customer Profile (PDF)</span>
              <div
                className={`dropzone${pdfDragging ? ' dragging' : ''}${submitting ? ' disabled' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!submitting) setPdfDragging(true);
                }}
                onDragLeave={() => setPdfDragging(false)}
                onDrop={onDropPdf}
                onClick={() => !submitting && pdfInputRef.current?.click()}
              >
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => handleSelectPdf(e.target.files?.[0] ?? null)}
                />
                {pdfFile ? (
                  <div>
                    <span className="badge badge-teal" style={{ marginBottom: '0.5rem' }}>
                      PDF Attached
                    </span>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                      {pdfFile.name}
                    </div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {(pdfFile.size / 1024).toFixed(1)} KB &bull; Click to replace
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Drop ICP Document
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      or <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>browse</span> &bull; up to 20 MB
                    </div>
                  </div>
                )}
              </div>
              {pdfProgress && (
                <div style={{ marginTop: '0.625rem' }}>
                  <div style={{ height: '5px', borderRadius: '999px', background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                    <div style={{ width: `${pdfProgress.percent}%`, height: '100%', background: 'var(--teal-primary)' }} />
                  </div>
                  <div className="mono" style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Uploading PDF: {pdfProgress.percent}%
                  </div>
                </div>
              )}
            </div>
          </div>

          {statusMessage && (
            <div className="badge badge-info" style={{ justifySelf: 'start', padding: '0.4rem 0.75rem' }}>
              <span className="status-dot status-dot-info pulse-dot" />
              {statusMessage}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              paddingTop: '0.5rem',
              borderTop: '1px solid var(--border-default)',
            }}
          >
            <Link to="/campaigns" className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating & Uploading...' : 'Create Campaign'}
            </button>
          </div>
        </div>

        {/* Right Column: AI Provider Override & Workflow Guide */}
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          <div className="card" style={{ display: 'grid', gap: '0.875rem' }}>
            <div>
              <div className="eyebrow">AI Engine</div>
              <h2 className="card-title" style={{ marginTop: '0.25rem' }}>
                Custom API Key (Optional)
              </h2>
            </div>

            <div>
              <label htmlFor="ai-provider" className="field-label">
                Provider
              </label>
              <select
                id="ai-provider"
                className="select"
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as '' | AIProviderName)}
                disabled={submitting}
              >
                <option value="">Use Server Default</option>
                <option value="groq">Groq</option>
                <option value="nvidia">NVIDIA NIM</option>
                <option value="cloudflare">Cloudflare Workers AI</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>

            {aiProvider && (
              <>
                <div>
                  <label htmlFor="ai-api-key" className="field-label">
                    API Key
                  </label>
                  <input
                    id="ai-api-key"
                    type="password"
                    className="input"
                    placeholder="Comma-separated keys supported"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>

                {aiProvider === 'cloudflare' && (
                  <div>
                    <label htmlFor="ai-account-id" className="field-label">
                      Cloudflare Account ID
                    </label>
                    <input
                      id="ai-account-id"
                      type="text"
                      className="input"
                      placeholder="Enter Cloudflare Account ID"
                      value={aiAccountId}
                      onChange={(e) => setAiAccountId(e.target.value)}
                      disabled={submitting}
                      required
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="ai-model" className="field-label">
                    Model (Optional)
                  </label>
                  <input
                    id="ai-model"
                    type="text"
                    className="input"
                    placeholder="Leave blank for provider default"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    disabled={submitting}
                  />
                </div>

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
                    disabled={submitting}
                  />
                  Fall back to server keys if rate-limited
                </label>
              </>
            )}
          </div>

          <div className="card-subtle" style={{ display: 'grid', gap: '0.625rem' }}>
            <div className="eyebrow">How It Runs</div>
            {[
              '1. Direct multipart upload to S3 / MinIO',
              '2. Deduplicated CSV ingestion + ICP extraction',
              '3. Review & approve generated Company & Title prompts',
              '4. AI scoring + deterministic email domain checks',
            ].map((step) => (
              <div key={step} style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                {step}
              </div>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
