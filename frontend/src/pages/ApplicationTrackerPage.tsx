import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Globe2, XCircle } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, EmptyState, HelpTip, LoadingState, PageIntro } from '@/components/ui';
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
  updated_at: string;
  history: Array<{
    id: number;
    from_status: string | null;
    to_status: string;
    note: string;
    created_at: string;
  }>;
}

export function ApplicationTrackerPage() {
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadApps = () => {
    setLoading(true);
    apiRequest<ApplicationItem[]>('/applications/me')
      .then(setApps)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your applications right now.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadApps();
  }, []);

  const handleAction = async (appId: number, status: 'Withdrawn' | 'Accepted') => {
    try {
      await apiRequest(`/applications/${appId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: `Updated by applicant to ${status}.` }),
      });
      setStatusMsg(`Application updated to "${status}".`);
      loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your application.');
    }
  };

  if (loading) return <LoadingState label="Loading your job applications..." />;

  return (
    <div className="space-y-6">
      <PageIntro
        title="My Applications"
        description="Follow the progress of every healthcare role you have applied for, including interview schedules and recruiter updates."
        nextStep="Check any scheduled interviews below, or visit Find Jobs to apply for additional roles."
        actions={
          <Link to="/candidate/jobs">
            <Button variant="outline" size="sm">
              <Globe2 className="h-4 w-4" />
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
          description="Browse open roles in Find Jobs, check what licensing steps you need, and apply when ready."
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
            return (
              <Card key={app.id} className="space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <Link
                      to={`/candidate/jobs/${app.job_id}`}
                      className="text-lg font-semibold text-[#0a1f3d] hover:text-teal-700"
                    >
                      {cleanJobTitle(app.job_title)}
                    </Link>
                    <p className="text-sm text-slate-600">
                      {cleanOrganizationName(app.organization_name)} • {formatJurisdictionLabel(app.jurisdiction_code)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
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

                {app.interview_scheduled_at && (
                  <Alert tone="info" title={`Interview Scheduled: ${app.interview_scheduled_at}`}>
                    {app.interview_notes || 'Check the employer notes for interview panel instructions.'}
                  </Alert>
                )}

                <div className="border-t border-slate-200 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                    Application Timeline
                  </p>
                  <ol className="space-y-1.5 text-xs text-slate-700">
                    {app.history.map((h) => (
                      <li key={h.id} className="flex items-start gap-2">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                        <span>
                          <strong>{h.to_status}</strong> — {h.note}{' '}
                          <span className="text-slate-400">({new Date(h.created_at).toLocaleDateString()})</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="flex flex-wrap gap-2">
                  {app.status === 'Offer issued' && (
                    <Button variant="secondary" size="sm" onClick={() => handleAction(app.id, 'Accepted')}>
                      <CheckCircle2 className="h-4 w-4" />
                      Accept Offer
                    </Button>
                  )}
                  {!['Withdrawn', 'Rejected', 'Accepted'].includes(app.status) && (
                    <Button variant="outline" size="sm" onClick={() => handleAction(app.id, 'Withdrawn')}>
                      <XCircle className="h-4 w-4" />
                      Withdraw Application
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
