import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, ExternalLink, Globe2, PlusCircle, Trash2, XCircle } from 'lucide-react';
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
  ModalDialog,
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

interface ExternalApplicationItem {
  id: number;
  live_vacancy_id: number | null;
  external_title: string;
  employer_name: string;
  country_iso: string;
  jurisdiction_code: string;
  external_url: string;
  source_provider: string;
  status: string;
  notes: string;
  is_self_reported: boolean;
  tracking_disclaimer: string;
  applied_at: string;
  updated_at: string;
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
  const [externalApps, setExternalApps] = useState<ExternalApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [extModalOpen, setExtModalOpen] = useState(false);
  const [extTitle, setExtTitle] = useState('');
  const [extEmployer, setExtEmployer] = useState('');
  const [extCountry, setExtCountry] = useState('UK');
  const [extUrl, setExtUrl] = useState('');
  const [extNotes, setExtNotes] = useState('');
  const [savingExt, setSavingExt] = useState(false);

  const loadApps = (signal?: AbortSignal) => {
    setLoading(true);
    Promise.all([
      apiRequest<ApplicationItem[]>('/applications/me', { signal }),
      apiRequest<ExternalApplicationItem[]>('/applications/external', { signal }),
    ])
      .then(([partnerApps, extList]) => {
        setApps(partnerApps);
        setExternalApps(extList);
      })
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

  const handleAddExternalApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExt(true);
    setError(null);
    try {
      await apiRequest('/applications/external', {
        method: 'POST',
        body: JSON.stringify({
          external_title: extTitle,
          employer_name: extEmployer,
          country_iso: extCountry,
          external_url: extUrl,
          source_provider: 'Manual External Entry',
          status: 'Applied externally',
          notes: extNotes,
        }),
      });
      setExtTitle('');
      setExtEmployer('');
      setExtUrl('');
      setExtNotes('');
      setExtModalOpen(false);
      setStatusMsg('Self-reported external application saved.');
      loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record external application.');
    } finally {
      setSavingExt(false);
    }
  };

  const handleExternalStatusChange = async (extId: number, statusVal: string) => {
    setError(null);
    try {
      await apiRequest(`/applications/external/${extId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: statusVal }),
      });
      setStatusMsg(`External application status updated to "${statusVal}".`);
      loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update external application.');
    }
  };

  const handleDeleteExternalApp = async (extId: number) => {
    setError(null);
    try {
      await apiRequest(`/applications/external/${extId}`, { method: 'DELETE' });
      setExternalApps((prev) => prev.filter((item) => item.id !== extId));
      setStatusMsg('Removed external application log.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete external application log.');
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
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setExtModalOpen(true)}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Log External Application
            </Button>
            <Link to="/candidate/jobs">
              <Button variant="outline" size="sm">
                <Globe2 className="h-4 w-4" aria-hidden="true" />
                Find More Jobs
              </Button>
            </Link>
          </div>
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

      {/* Clearly Separated External & Self-Reported Applications */}
      <section aria-labelledby="external-apps-heading" className="space-y-3 pt-3 border-t border-slate-200">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="external-apps-heading" className="text-lg font-semibold text-[#0a1f3d]">
              External &amp; Self-Reported Applications ({externalApps.length})
            </h2>
            <p className="text-xs text-slate-600">
              Personal notes for vacancies applied directly on NHS Jobs, hospital career portals, or external job boards. Updates here are recorded by you—not confirmed by an external recruiter.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setExtModalOpen(true)}>
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Add External Job
          </Button>
        </div>

        {externalApps.length === 0 ? (
          <Card className="p-4 text-xs text-slate-600">
            No external applications logged yet. When you apply on an employer&apos;s website via Live Jobs, click{' '}
            <strong>Record External Application</strong> or add one here to keep track.
          </Card>
        ) : (
          <div className="space-y-3">
            {externalApps.map((ext) => (
              <Card key={ext.id} className="space-y-3">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <Badge tone="slate">Self-reported log</Badge>
                      <Badge tone="teal">{ext.source_provider}</Badge>
                    </div>
                    <h3 className="text-base font-semibold text-[#0a1f3d]">{ext.external_title}</h3>
                    <p className="text-xs text-slate-600">
                      {ext.employer_name || 'External Employer'} • {formatJurisdictionLabel(ext.jurisdiction_code)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={`ext-status-${ext.id}`} className="visually-hidden">
                      Status for {ext.external_title}
                    </label>
                    <select
                      id={`ext-status-${ext.id}`}
                      value={ext.status}
                      onChange={(e) => handleExternalStatusChange(ext.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                    >
                      <option value="Applied externally">Applied externally</option>
                      <option value="Following up">Following up</option>
                      <option value="Interview invited">Interview invited</option>
                      <option value="Offer received">Offer received</option>
                      <option value="Withdrawn">Withdrawn</option>
                      <option value="Not selected">Not selected</option>
                    </select>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${ext.external_title}`}
                      className="text-rose-700 hover:bg-rose-50"
                      onClick={() => handleDeleteExternalApp(ext.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {ext.notes && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">{ext.notes}</p>}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{ext.tracking_disclaimer}</span>
                  <div className="flex items-center gap-3">
                    {ext.live_vacancy_id && (
                      <Link to={`/candidate/live-jobs/${ext.live_vacancy_id}`} className="font-semibold text-teal-800 hover:underline">
                        View Match Details
                      </Link>
                    )}
                    {ext.external_url && (
                      <a
                        href={ext.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0a1f3d] hover:underline"
                      >
                        Original Website <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <ModalDialog open={extModalOpen} onClose={() => setExtModalOpen(false)} title="Log External Application">
        <form onSubmit={handleAddExternalApp} className="space-y-3">
          <Alert tone="info" title="Personal self-reported tracker">
            Track applications submitted on outside portals in one place. These entries remain marked as self-reported.
          </Alert>
          <div>
            <label htmlFor="manual-ext-title" className="mb-1 block text-xs font-semibold text-slate-700">
              Job Title
            </label>
            <input
              id="manual-ext-title"
              required
              minLength={3}
              value={extTitle}
              onChange={(e) => setExtTitle(e.target.value)}
              placeholder="e.g. Band 5 Staff Nurse — Critical Care"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-ext-emp" className="mb-1 block text-xs font-semibold text-slate-700">
                Hospital / Employer
              </label>
              <input
                id="manual-ext-emp"
                value={extEmployer}
                onChange={(e) => setExtEmployer(e.target.value)}
                placeholder="e.g. Guy's and St Thomas' NHS Trust"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="manual-ext-country" className="mb-1 block text-xs font-semibold text-slate-700">
                Country
              </label>
              <select
                id="manual-ext-country"
                value={extCountry}
                onChange={(e) => setExtCountry(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="UK">United Kingdom</option>
                <option value="DE">Germany</option>
                <option value="AE">United Arab Emirates</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="manual-ext-url" className="mb-1 block text-xs font-semibold text-slate-700">
              Official Vacancy URL (optional)
            </label>
            <input
              id="manual-ext-url"
              type="url"
              value={extUrl}
              onChange={(e) => setExtUrl(e.target.value)}
              placeholder="https://www.jobs.nhs.uk/..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="manual-ext-notes" className="mb-1 block text-xs font-semibold text-slate-700">
              Notes (optional)
            </label>
            <textarea
              id="manual-ext-notes"
              rows={2}
              value={extNotes}
              onChange={(e) => setExtNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setExtModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" disabled={savingExt}>
              {savingExt ? 'Saving...' : 'Save External Entry'}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
