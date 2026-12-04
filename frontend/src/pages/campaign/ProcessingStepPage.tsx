import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ApiError } from '../../api/ApiClient';
import {
  BatchProgress,
  CampaignProgressResponse,
  qualificationApi,
} from '../../api/QualificationApi';
import { CampaignOutletContext } from './CampaignLayout';

const STAGE_ORDER = [
  'INGESTING',
  'EXTRACTING_ICP',
  'QUALIFYING_COMPANIES',
  'QUALIFYING_TITLES',
  'RUNNING_POST_CHECKS',
];

const ACTIVE_STAGES = new Set([
  'INGESTING',
  'EXTRACTING_ICP',
  'QUALIFYING_COMPANIES',
  'QUALIFYING_TITLES',
  'RUNNING_POST_CHECKS',
  'EXPORTING',
]);

function formatStageLabel(stage: string): string {
  return stage
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getBatchBadge(status: string): { badgeClass: string; dotClass: string } {
  switch (status) {
    case 'COMPLETED':
      return { badgeClass: 'badge badge-ok', dotClass: 'status-dot-ok' };
    case 'RUNNING':
      return { badgeClass: 'badge badge-info', dotClass: 'status-dot-info pulse-dot' };
    case 'PAUSED':
      return { badgeClass: 'badge badge-warn', dotClass: 'status-dot-warn' };
    case 'FAILED':
      return { badgeClass: 'badge badge-err', dotClass: 'status-dot-err' };
    default:
      return { badgeClass: 'badge', dotClass: 'status-dot-muted' };
  }
}

export function ProcessingStepPage() {
  const { campaign, reloadCampaign } = useOutletContext<CampaignOutletContext>();
  const [progress, setProgress] = useState<CampaignProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const fetchProgress = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const data = await qualificationApi.getProgress(campaign.id);
        setProgress(data);
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load processing status');
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [campaign.id],
  );

  useEffect(() => {
    void fetchProgress(false);
  }, [fetchProgress]);

  const shouldPoll = Boolean(
    progress &&
      !progress.isPaused &&
      (progress.campaignStatus === 'ACTIVE' ||
        ACTIVE_STAGES.has(progress.currentStage) ||
        progress.batches.some((b) => b.status === 'RUNNING' || b.status === 'PENDING')),
  );

  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => {
      void fetchProgress(true);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [shouldPoll, fetchProgress]);

  const handleAction = async (
    action: 'start' | 'pause' | 'resume' | 'stopCompanyFit' | 'retry',
  ) => {
    setActionBusy(true);
    setError(null);
    try {
      if (action === 'start') {
        await qualificationApi.start(campaign.id);
      } else if (action === 'pause') {
        await qualificationApi.pause(campaign.id);
      } else if (action === 'stopCompanyFit') {
        await qualificationApi.stopCompanyFit(campaign.id);
      } else if (action === 'retry') {
        await qualificationApi.retry(campaign.id);
      } else {
        await qualificationApi.resume(campaign.id);
      }
      await Promise.all([fetchProgress(true), reloadCampaign()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to ${action} qualification`);
    } finally {
      setActionBusy(false);
    }
  };

  if (loading && !progress) {
    return (
      <div className="card" style={{ display: 'grid', gap: '0.75rem' }}>
        <div className="skeleton" style={{ width: '200px', height: '20px' }} />
        <div className="skeleton" style={{ width: '100%', height: '64px' }} />
      </div>
    );
  }

  const batchesByStage = new Map<string, BatchProgress>();
  for (const batch of progress?.batches ?? []) {
    batchesByStage.set(batch.stage, batch);
  }

  const orderedBatches: BatchProgress[] = [];
  for (const stage of STAGE_ORDER) {
    const found = batchesByStage.get(stage);
    if (found) orderedBatches.push(found);
  }
  for (const batch of progress?.batches ?? []) {
    if (!STAGE_ORDER.includes(batch.stage)) {
      orderedBatches.push(batch);
    }
  }

  const isCompleted = progress?.currentStage === 'COMPLETED';

  const ingestBatch = batchesByStage.get('INGESTING');
  const companyBatch = batchesByStage.get('QUALIFYING_COMPANIES');
  const titleBatch = batchesByStage.get('QUALIFYING_TITLES');
  const postBatch = batchesByStage.get('RUNNING_POST_CHECKS');

  const stageStepStates = (() => {
    const stage = progress?.currentStage ?? campaign.currentStage;
    const stepOrder = [
      { key: 'IMPORT', label: 'Import' },
      { key: 'CLEAN', label: 'Prompt Review' },
      { key: 'COMPANY_FIT', label: 'Company Fit' },
      { key: 'TITLE_FIT', label: 'Title Fit' },
      { key: 'FINALIZE', label: 'Finalize' },
    ];
    let activeIdx = 0;
    if (stage === 'INGESTING' || stage === 'EXTRACTING_ICP') activeIdx = 0;
    else if (stage === 'AWAITING_PROMPT_REVIEW') activeIdx = 1;
    else if (stage === 'QUALIFYING_COMPANIES') activeIdx = 2;
    else if (stage === 'QUALIFYING_TITLES') activeIdx = 3;
    else if (stage === 'RUNNING_POST_CHECKS' || stage === 'EXPORTING') activeIdx = 4;
    else if (stage === 'COMPLETED') activeIdx = 5;

    return stepOrder.map((step, idx) => {
      if (idx < activeIdx || isCompleted) return { ...step, state: 'done' as const, index: idx + 1 };
      if (idx === activeIdx) {
        const failed = progress?.batches.some((b) => b.status === 'FAILED');
        return {
          ...step,
          state: (failed ? 'failed' : 'active') as 'failed' | 'active',
          index: idx + 1,
        };
      }
      return { ...step, state: 'pending' as const, index: idx + 1 };
    });
  })();

  const overallPercent = (() => {
    if (isCompleted) return 100;
    const activeBatch =
      orderedBatches.find((b) => b.status === 'RUNNING' || b.status === 'FAILED') ??
      orderedBatches[orderedBatches.length - 1];
    if (!activeBatch) return 0;
    if (activeBatch.status === 'COMPLETED') return 100;
    const total = activeBatch.totalCount > 0 ? activeBatch.totalCount : activeBatch.processedCount;
    return total > 0 ? Math.min(100, Math.round((activeBatch.processedCount / total) * 100)) : 0;
  })();

  const canStart =
    progress?.currentStage === 'AWAITING_PROMPT_REVIEW' &&
    progress.campaignStatus !== 'ACTIVE';
  const canPause = progress?.campaignStatus === 'ACTIVE' && !progress.isPaused && !isCompleted;
  const canResume = Boolean(progress?.isPaused);
  const hasFailedBatch = Boolean(progress?.batches.some((b) => b.status === 'FAILED'));
  const canRetry =
    !isCompleted &&
    (hasFailedBatch ||
      (progress?.campaignStatus === 'ACTIVE' &&
        !progress.isPaused &&
        ['QUALIFYING_COMPANIES', 'QUALIFYING_TITLES', 'RUNNING_POST_CHECKS'].includes(
          progress.currentStage,
        )));
  const canStopCompanyFit = progress?.currentStage === 'QUALIFYING_COMPANIES' && !isCompleted;

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Control Header */}
      <section className="card">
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span className="eyebrow">Execution Monitor</span>
              {shouldPoll && (
                <span className="badge badge-info" style={{ padding: '0.125rem 0.5rem', fontSize: '0.6875rem' }}>
                  <span className="status-dot status-dot-info pulse-dot" />
                  Live Polling
                </span>
              )}
            </div>
            <h2 className="card-title" style={{ fontSize: '1.125rem', marginTop: '0.2rem' }}>
              Qualification Pipeline
            </h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Stage:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {formatStageLabel(progress?.currentStage ?? campaign.currentStage)}
              </strong>{' '}
              &bull; State:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {progress?.isPaused ? 'PAUSED' : (progress?.campaignStatus ?? campaign.status)}
              </strong>
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void Promise.all([fetchProgress(false), reloadCampaign()])}
              disabled={actionBusy}
            >
              Refresh
            </button>
            {canStart && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleAction('start')}
                disabled={actionBusy}
              >
                {actionBusy ? 'Starting...' : 'Start Qualification'}
              </button>
            )}
            {canPause && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleAction('pause')}
                disabled={actionBusy}
              >
                {actionBusy ? 'Pausing...' : 'Pause'}
              </button>
            )}
            {canResume && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleAction('resume')}
                disabled={actionBusy}
              >
                {actionBusy ? 'Resuming...' : 'Resume'}
              </button>
            )}
            {canRetry && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleAction('retry')}
                disabled={actionBusy}
                title="Resume or retry the failed/stuck qualification stage from its last saved checkpoint"
              >
                {actionBusy
                  ? 'Retrying...'
                  : hasFailedBatch
                    ? 'Retry Failed Stage'
                    : 'Resume Stuck Stage'}
              </button>
            )}
            {canStopCompanyFit && (
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={() => void handleAction('stopCompanyFit')}
                disabled={actionBusy}
                title="Stop evaluating remaining companies and run Title Fit on companies evaluated so far"
              >
                {actionBusy ? 'Switching...' : 'Stop Company Fit & Run Title Fit'}
              </button>
            )}
            {isCompleted && (
              <Link to={`/campaigns/${campaign.id}/results`} className="btn btn-primary btn-sm">
                View Results &amp; Export &rarr;
              </Link>
            )}
          </div>
        </div>

        {error && (
          <div className="alert-error" style={{ marginTop: '1rem' }}>
            {error}
          </div>
        )}
      </section>

      {/* 5-Step Pipeline Track + Telemetry */}
      <section className="card" style={{ display: 'grid', gap: '1.25rem' }}>
        <div className="pipeline-stepper">
          {stageStepStates.map((step) => (
            <div key={step.key} className={`pipeline-step ${step.state}`}>
              <div className="pipeline-step-dot">
                {step.state === 'done' ? '✓' : step.state === 'failed' ? '!' : step.index}
              </div>
              <span className="pipeline-step-label">{step.label}</span>
            </div>
          ))}
        </div>

        <div className="card-subtle" style={{ display: 'grid', gap: '0.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 600 }}>
            <span>
              {isCompleted
                ? 'All qualification stages completed'
                : `${formatStageLabel(progress?.currentStage ?? campaign.currentStage)}...`}
            </span>
            <span className="mono">{overallPercent}%</span>
          </div>
          <div
            style={{
              height: '9px',
              backgroundColor: 'var(--border-default)',
              borderRadius: '9999px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${overallPercent}%`,
                height: '100%',
                background: isCompleted ? 'var(--teal-primary)' : 'var(--accent-primary)',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {[
            { label: 'Leads Imported', value: ingestBatch?.importedCount ?? 0 },
            { label: 'Companies Scored', value: companyBatch?.processedCount ?? 0 },
            { label: 'Titles Scored', value: titleBatch?.processedCount ?? 0 },
            { label: 'Post-Checked', value: postBatch?.processedCount ?? 0 },
          ].map((stat) => (
            <div key={stat.label} className="card-subtle">
              <div className="eyebrow" style={{ color: 'var(--text-muted)' }}>
                {stat.label}
              </div>
              <div className="mono" style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: '0.25rem' }}>
                {stat.value.toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Stage Execution Ledger */}
      <section className="card" style={{ display: 'grid', gap: '1rem' }}>
        <div>
          <div className="eyebrow">Batch Checkpoints</div>
          <h3 className="card-title" style={{ marginTop: '0.2rem' }}>Stage Progress</h3>
        </div>

        {orderedBatches.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            No processing batches have started yet. Upload a CSV &amp; ICP PDF and approve your prompts to launch qualification.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '0.875rem' }}>
            {orderedBatches.map((batch) => {
              const total = batch.totalCount > 0 ? batch.totalCount : batch.processedCount;
              const percent =
                batch.status === 'COMPLETED'
                  ? 100
                  : total > 0
                    ? Math.min(100, Math.round((batch.processedCount / total) * 100))
                    : 0;
              const badge = getBatchBadge(batch.status);

              return (
                <div key={batch.stage} className="card-subtle" style={{ display: 'grid', gap: '0.55rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                      {formatStageLabel(batch.stage)}
                    </span>
                    <span className={badge.badgeClass}>
                      <span className={`status-dot ${badge.dotClass}`} />
                      {batch.status}
                    </span>
                  </div>

                  <div
                    style={{
                      height: '7px',
                      backgroundColor: 'var(--border-default)',
                      borderRadius: '9999px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${percent}%`,
                        height: '100%',
                        backgroundColor:
                          batch.status === 'FAILED'
                            ? 'var(--status-err-dot)'
                            : batch.status === 'COMPLETED'
                              ? 'var(--teal-primary)'
                              : 'var(--accent-primary)',
                        transition: 'width 0.2s ease',
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      fontSize: '0.75rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span className="mono">
                      {batch.processedCount.toLocaleString()}
                      {batch.totalCount > 0 ? ` / ${batch.totalCount.toLocaleString()}` : ''} processed ({percent}%)
                    </span>
                    <span className="mono">
                      Imported: {batch.importedCount.toLocaleString()} &bull; Rejected:{' '}
                      {batch.rejectedCount.toLocaleString()} &bull; Duplicates:{' '}
                      {batch.duplicateCount.toLocaleString()}
                    </span>
                  </div>

                  {batch.lastError && <div className="alert-error">{batch.lastError}</div>}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
