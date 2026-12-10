import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, Globe2, XCircle } from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  DisclosureSection,
  EmptyState,
  HelpTip,
  LoadingState,
  PageIntro,
  StepTracker,
  TrackerStep,
} from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface ApplicationItem {
  id: number;
  job_id: number;
  job_title: string;
  organization_name: string;
  country_iso: string;
  jurisdiction_code: string;
  status: string;
  match_score_semantic: number;
  eligibility_status: string;
  cover_note: string;
  interview_scheduled_at: string | null;
  interview_notes: string;
  created_at?: string;
  updated_at: string;
  history: Array<{
    id: number;
    from_status: string | null;
    to_status: string;
    note: string;
    created_at: string;
  }>;
}

function buildOrderTrackerSteps(app: ApplicationItem): TrackerStep[] {
  const status = app.status;
  const historyMap = new Map<string, string>();
  for (const h of app.history) {
    historyMap.set(h.to_status, new Date(h.created_at).toLocaleDateString());
  }

  const isHalted = status === 'Rejected' || status === 'Withdrawn';
  const stageIndex: Record<string, number> = {
    Submitted: 0,
    'Under review': 1,
    Shortlisted: 2,
    'Interview scheduled': 3,
    'Interview completed': 3,
    'Offer issued': 4,
    Accepted: 4,
    Rejected: 4,
    Withdrawn: 4,
  };
  const currentIdx = stageIndex[status] ?? 0;

  const stepDefs = [
    {
      key: 'submitted',
      label: 'Application submitted',
      caption: historyMap.get('Submitted') || (app.created_at ? new Date(app.created_at).toLocaleDateString() : undefined),
    },
    {
      key: 'review',
      label: 'Under review',
      caption: historyMap.get('Under review'),
    },
    {
      key: 'shortlisted',
      label: 'Shortlisted',
      caption: historyMap.get('Shortlisted'),
    },
    {
      key: 'interview',
      label: status === 'Interview completed' ? 'Interview completed' : 'Interview scheduled',
      caption:
        app.interview_scheduled_at ||
        historyMap.get('Interview scheduled') ||
        historyMap.get('Interview completed'),
    },
    {
      key: 'decision',
      label:
        status === 'Accepted'
          ? 'Offer accepted'
          : status === 'Offer issued'
          ? 'Decision: Offer issued'
          : status === 'Rejected'
          ? 'Decision: Not selected'
          : status === 'Withdrawn'
          ? 'Withdrawn by you'
          : 'Decision received',
      caption:
        historyMap.get('Accepted') ||
        historyMap.get('Offer issued') ||
        historyMap.get('Rejected') ||
        historyMap.get('Withdrawn'),
    },
  ];

  return stepDefs.map((def, idx) => {
    let state: TrackerStep['state'] = 'todo';
    if (idx < currentIdx) {
      state = 'done';
    } else if (idx === currentIdx) {
      if (isHalted) {
        state = 'halted';
      } else if (status === 'Accepted' || status === 'Offer issued') {
        state = 'done';
      } else {
        state = 'current';
      }
    }
    return { ...def, state };
  });
}

function getNextStepGuidance(app: ApplicationItem): string {
  switch (app.status) {
    case 'Submitted':
      return 'Your application is queued with the employer. Check your Career Plan for any remaining licensing steps.';
    case 'Under review':
      return 'The hospital team is reviewing your clinical profile and licensing status.';
    case 'Shortlisted':
      return 'You have been shortlisted. Watch this page for an interview slot from the employer.';
    case 'Interview scheduled':
      return app.interview_scheduled_at
        ? `Prepare for your scheduled interview on ${app.interview_scheduled_at}.`
        : 'Interview scheduled by employer — review employer notes below.';
    case 'Interview completed':
      return 'Interview completed. Awaiting final decision from the hiring organization.';
    case 'Offer issued':
      return 'The employer has issued an offer. Review the details and choose Accept Offer when ready.';
    case 'Accepted':
      return 'Offer accepted. Continue tracking your licensing and document checks in My Career Plan.';
    case 'Rejected':
      return 'This application was not selected. Explore similar hospital vacancies in Find Jobs.';
    case 'Withdrawn':
      return 'You withdrew this application.';
    default:
      return 'Awaiting employer status update.';
  }
}

export function ApplicationTrackerPage() {
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadApps = (signal?: AbortSignal) => {
    setLoading(true);
    apiRequest<ApplicationItem[]>('/applications/me', { signal })
      .then(setApps)
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load your applications right now.');
        }
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    loadApps(controller.signal);
    return () => controller.abort();
  }, []);

  const handleAction = async (appId: number, status: 'Withdrawn' | 'Accepted') => {
    setUpdatingId(appId);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/applications/${appId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: `Updated by applicant to ${status}.` }),
      });
      setStatusMsg(`Application updated to "${status}".`);
      loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your application right now.');
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) return <LoadingState label="Loading your job applications..." />;

  return (
    <div className="space-y-5 cb-fade-in">
      <PageIntro
        title="My Applications"
        description="Follow each job application step-by-step from submission through interview and final decision."
        nextStep="Check any scheduled interviews or offers below, or browse more healthcare roles in Find Jobs."
        actions={
          <Link to="/candidate/jobs">
            <Button variant="outline" size="sm">
              <Globe2 className="h-4 w-4" aria-hidden="true" />
              Find More Jobs
            </Button>
          </Link>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      {apps.length === 0 ? (
        <EmptyState
          title="No applications submitted yet"
          description="Browse matching healthcare jobs, inspect licensing requirements, and apply when you are ready."
          action={
            <Link to="/candidate/jobs">
              <Button variant="secondary" size="sm">Browse Healthcare Jobs</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {apps.map((app) => {
            const eligInfo = formatEligibilityStatus(app.eligibility_status);
            const steps = buildOrderTrackerSteps(app);
            return (
              <Card key={app.id} className="space-y-4">
                {/* Application Header */}
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-0.5">
                    <Link
                      to={`/candidate/jobs/${app.job_id}`}
                      className="text-base sm:text-lg font-semibold text-[#0a1f3d] hover:text-teal-700"
                    >
                      {cleanJobTitle(app.job_title)}
                    </Link>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {cleanOrganizationName(app.organization_name)} • {formatJurisdictionLabel(app.jurisdiction_code)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-900">
                      {formatPct(app.match_score_semantic)} Job Match
                      <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
                    </span>
                    <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                    <Badge tone={app.status === 'Rejected' || app.status === 'Withdrawn' ? 'rose' : 'navy'}>
                      {app.status}
                    </Badge>
                  </div>
                </div>

                {/* Consumer Order-Tracker Style Progress Steps */}
                <StepTracker steps={steps} label={`Application progress for ${cleanJobTitle(app.job_title)}`} />

                {/* Honest Next Action Guidance */}
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-[#0a1f3d]">Next step:</strong> {getNextStepGuidance(app)}
                  </span>
                  <span className="text-slate-500">
                    Updated {new Date(app.updated_at).toLocaleString()}
                  </span>
                </div>

                {app.interview_scheduled_at && (
                  <Alert tone="info" title={`Interview Scheduled: ${app.interview_scheduled_at}`}>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{app.interview_notes || 'Check the employer notes for panel instructions.'}</span>
                    </span>
                  </Alert>
                )}

                <DisclosureSection summary={`Activity History (${app.history.length} update${app.history.length === 1 ? '' : 's'})`}>
                  <ol className="space-y-2 text-xs text-slate-700">
                    {app.history.map((h) => (
                      <li key={h.id} className="flex items-start gap-2">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
                        <span>
                          <strong>{h.to_status}</strong> — {h.note}{' '}
                          <span className="text-slate-500">({new Date(h.created_at).toLocaleString()})</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </DisclosureSection>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {app.status === 'Offer issued' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={updatingId === app.id}
                      onClick={() => handleAction(app.id, 'Accepted')}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Accept Offer
                    </Button>
                  )}
                  <Link to={`/candidate/jobs/${app.job_id}`}>
                    <Button variant="outline" size="sm">View Job</Button>
                  </Link>
                  {!['Withdrawn', 'Rejected', 'Accepted'].includes(app.status) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={updatingId === app.id}
                      className="text-rose-700 hover:bg-rose-50"
                      onClick={() => handleAction(app.id, 'Withdrawn')}
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Withdraw
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
