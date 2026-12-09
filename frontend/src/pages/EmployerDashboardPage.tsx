import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Briefcase, PlusCircle, Users } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  cleanPersonName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';

interface EmployerOrg {
  id: number;
  name: string;
  country_iso: string;
  country_name: string;
  jurisdiction_code: string;
  org_type: string;
  verification_status: string;
  is_synthetic: boolean;
}

interface EmployerApp {
  id: number;
  job_title: string;
  candidate_name: string;
  candidate_specialization: string;
  status: string;
  eligibility_status: string;
  match_score_semantic: number;
}

export function EmployerDashboardPage() {
  const [org, setOrg] = useState<EmployerOrg | null>(null);
  const [jobsCount, setJobsCount] = useState(0);
  const [apps, setApps] = useState<EmployerApp[]>([]);
  const [alerts, setAlerts] = useState<Array<{ severity: string; title: string; message: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<EmployerOrg>('/jobs/employer/organization'),
      apiRequest<Array<{ id: number }>>('/jobs/employer/mine'),
      apiRequest<EmployerApp[]>('/applications/employer'),
      apiRequest<{ organization_alerts?: Array<{ severity: string; title: string; message: string }> }>('/trust/ethics/employer'),
    ])
      .then(([o, j, a, eth]) => {
        setOrg(o);
        setJobsCount(j.length);
        setApps(a);
        setAlerts(eth.organization_alerts || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your employer overview right now.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading employer overview and candidate pipeline..." />;
  if (error || !org) return <Alert tone="danger">{error || 'Employer organization unavailable.'}</Alert>;

  return (
    <div className="space-y-6">
      <PageIntro
        title={cleanOrganizationName(org.name)}
        description={`${org.org_type} in ${formatJurisdictionLabel(org.jurisdiction_code, org.country_name)}. Manage job postings, review applicants, and follow responsible hiring guidelines.`}
        nextStep="Post a new role, review incoming applicants, or search qualified nurses in Find Candidates."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={org.verification_status === 'verified' ? 'emerald' : 'amber'}>
              {org.verification_status === 'verified' ? 'Verified Employer' : 'Pending Verification'}
            </Badge>
            {org.is_synthetic && <Badge tone="slate">Sample Organization</Badge>}
          </div>
        }
        actions={
          <>
            <Link to="/employer/post-job">
              <Button variant="secondary">
                <PlusCircle className="h-4 w-4" />
                Post a Job
              </Button>
            </Link>
            <Link to="/employer/workforce-simulator">
              <Button variant="outline">
                <Activity className="h-4 w-4" />
                Workforce Planner
              </Button>
            </Link>
          </>
        }
      />

      {alerts.map((al, i) => (
        <Alert key={i} tone={al.severity === 'danger' ? 'danger' : 'warning'} title={al.title}>
          {al.message}
        </Alert>
      ))}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Your Job Postings</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d] tabular-nums">{jobsCount}</p>
          <Link to="/employer/jobs" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
            <Briefcase className="h-3.5 w-3.5" /> Manage jobs →
          </Link>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Active Applicants</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d] tabular-nums">{apps.length}</p>
          <Link to="/employer/applications" className="mt-2 inline-block text-xs font-medium text-teal-700 hover:underline">
            Review &amp; schedule interviews →
          </Link>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Responsible Hiring</p>
          <p className="mt-1 text-lg font-bold text-teal-800">WHO Safeguards Active</p>
          <Link to="/employer/ethics" className="mt-2 inline-block text-xs font-medium text-teal-700 hover:underline">
            View hiring guidelines →
          </Link>
        </Card>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-[#0a1f3d]">Recent Applicants</h2>
            <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
          </div>
          <Link to="/employer/candidates">
            <Button variant="outline" size="sm">
              <Users className="h-4 w-4" />
              Find Candidates
            </Button>
          </Link>
        </div>

        {apps.length === 0 ? (
          <p className="text-sm text-slate-600">No applications received yet.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {apps.slice(0, 6).map((a) => {
              const eligInfo = formatEligibilityStatus(a.eligibility_status);
              return (
                <div key={a.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{cleanPersonName(a.candidate_name)}</p>
                    <p className="text-xs text-slate-600">
                      Applied for <strong>{cleanJobTitle(a.job_title)}</strong> • {a.candidate_specialization}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="teal">{Math.round(a.match_score_semantic * 100)}% Job Match</Badge>
                    <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                    <Badge tone="navy">{a.status}</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
