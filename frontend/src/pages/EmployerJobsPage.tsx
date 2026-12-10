import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, PlusCircle, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, EmptyState, LoadingState, ModalDialog, PageIntro } from '@/components/ui';
import {
  cleanJobTitle,
  cleanPersonName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface EmployerJob {
  id: number;
  title: string;
  display_title?: string;
  country_iso: string;
  jurisdiction_code: string;
  city_region?: string;
  specialty: string;
  min_experience_years: number;
  required_language: string;
  required_license: string;
  salary_range: string;
  status: string;
  fraud_risk_score: number;
  fraud_risk_level: string;
  fraud_flags: Array<{ title: string; explanation?: string }>;
}

interface EmployerApplication {
  id: number;
  job_title: string;
  candidate_name: string;
  candidate_specialization: string;
  candidate_experience: number;
  status: string;
  match_score_semantic: number;
  eligibility_status: string;
  cover_note: string;
  interview_scheduled_at: string | null;
  interview_notes: string;
}

const STAGES = [
  'Submitted',
  'Under review',
  'Shortlisted',
  'Interview scheduled',
  'Interview completed',
  'Offer issued',
  'Rejected',
];

export function EmployerJobsPage({
  mode = 'jobs',
}: {
  mode?: 'jobs' | 'post' | 'applications';
}) {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<EmployerJob[]>([]);
  const [apps, setApps] = useState<EmployerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingJob, setSubmittingJob] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState('');
  const [countryIso, setCountryIso] = useState('UK');
  const [jurisdictionCode, setJurisdictionCode] = useState('UK-NMC');
  const [specialty, setSpecialty] = useState('Critical Care & ICU Nursing');
  const [description, setDescription] = useState('');
  const [minExp, setMinExp] = useState(2);
  const [reqLang, setReqLang] = useState('IELTS 7.0 (W 6.5) or OET B');
  const [reqLicense, setReqLicense] = useState('NMC PIN');
  const [salary, setSalary] = useState('GBP 31,000 - 37,000 / yr');

  // Interview modal state
  const [editingApp, setEditingApp] = useState<EmployerApplication | null>(null);
  const [nextStatus, setNextStatus] = useState('Shortlisted');
  const [interviewAt, setInterviewAt] = useState('');
  const [interviewNotes, setInterviewNotes] = useState('');

  const loadData = () => {
    setLoading(true);
    Promise.all([
      apiRequest<EmployerJob[]>('/jobs/employer/mine'),
      apiRequest<EmployerApplication[]>('/applications/employer'),
    ])
      .then(([j, a]) => {
        setJobs(j);
        setApps(a);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load employer jobs and applications.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittingJob(true);
    try {
      const created = await apiRequest<EmployerJob>('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title,
          country_iso: countryIso,
          jurisdiction_code: jurisdictionCode,
          specialty,
          description,
          min_experience_years: minExp,
          required_language: reqLang,
          required_license: reqLicense,
          salary_range: salary,
          desired_skills: ['Critical Care & ICU Monitoring', 'Medication Administration & IV Therapy'],
        }),
      });
      setTitle('');
      setDescription('');
      setStatusMsg(
        created.status === 'flagged'
          ? 'Your job posting was flagged by automatic safety checks and sent for administrator review before going live.'
          : 'Your job posting is live and passed all safety checks.'
      );
      loadData();
      if (mode === 'post') {
        setTimeout(() => navigate('/employer/jobs'), 900);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish job posting.');
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleToggleJobStatus = async (job: EmployerJob, nextState: 'open' | 'paused' | 'closed') => {
    try {
      await apiRequest(`/jobs/${job.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextState }),
      });
      setStatusMsg(`Updated "${cleanJobTitle(job.display_title || job.title)}" to ${nextState}.`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update job status.');
    }
  };

  const handleUpdateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    try {
      await apiRequest(`/applications/${editingApp.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          interview_scheduled_at: interviewAt || null,
          interview_notes: interviewNotes,
          note: `Recruiter updated stage to ${nextStatus}.`,
        }),
      });
      setEditingApp(null);
      setStatusMsg('Applicant status and interview details saved.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update applicant stage.');
    }
  };

  if (loading) return <LoadingState label="Loading employer workspace..." />;

  const pageMeta =
    mode === 'post'
      ? {
          title: 'Post a Healthcare Job',
          description: 'Create a transparent job listing with clear experience, language, and licensing expectations.',
          nextStep: 'Fill in the role details below. All listings are screened automatically to protect applicants from fees or misleading claims.',
        }
      : mode === 'applications'
      ? {
          title: 'Applications',
          description: 'Review healthcare professionals who applied to your vacancies, check their licensing readiness, and schedule interviews.',
          nextStep: 'Click Manage Stage on any applicant to shortlist, schedule an interview, or issue an offer.',
        }
      : {
          title: 'Manage Jobs',
          description: 'View your organization’s active, paused, or flagged job postings and manage their status.',
          nextStep: 'Post a new role, pause or close existing roles, or switch to Applications to review candidates.',
        };

  return (
    <div className="space-y-6">
      <PageIntro
        title={pageMeta.title}
        description={pageMeta.description}
        nextStep={pageMeta.nextStep}
        actions={
          mode !== 'post' ? (
            <Link to="/employer/post-job">
              <Button variant="secondary">
                <PlusCircle className="h-4 w-4" />
                Post a Job
              </Button>
            </Link>
          ) : (
            <Link to="/employer/jobs">
              <Button variant="outline">View Existing Jobs</Button>
            </Link>
          )
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      {/* Post a Job Form */}
      {mode === 'post' && (
        <Card className="max-w-3xl">
          <form onSubmit={handleCreateJob} className="space-y-4">
            <div>
              <label htmlFor="job-title" className="mb-1 block text-xs font-semibold text-slate-700">Job Title</label>
              <input
                id="job-title"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Registered Nurse — Surgical Intensive Care"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="job-country" className="mb-1 block text-xs font-semibold text-slate-700">Country</label>
                <select
                  id="job-country"
                  value={countryIso}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCountryIso(v);
                    setJurisdictionCode(v === 'UK' ? 'UK-NMC' : v === 'DE' ? 'DE-FED' : 'AE-DHA');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="UK">United Kingdom</option>
                  <option value="DE">Germany</option>
                  <option value="AE">United Arab Emirates</option>
                </select>
              </div>
              <div>
                <label htmlFor="job-jur" className="mb-1 block text-xs font-semibold text-slate-700">Region &amp; Licensing Authority</label>
                <select
                  id="job-jur"
                  value={jurisdictionCode}
                  onChange={(e) => setJurisdictionCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {countryIso === 'UK' && <option value="UK-NMC">United Kingdom (NMC)</option>}
                  {countryIso === 'DE' && <option value="DE-FED">Germany (State Recognition)</option>}
                  {countryIso === 'AE' && (
                    <>
                      <option value="AE-DHA">Dubai, UAE (DHA)</option>
                      <option value="AE-DOH">Abu Dhabi, UAE (DoH)</option>
                      <option value="AE-MOHAP">Northern Emirates, UAE (MOHAP)</option>
                      <option value="AE-SHA">Sharjah, UAE (SHA)</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="job-spec" className="mb-1 block text-xs font-semibold text-slate-700">Clinical Specialisation</label>
                <input id="job-spec" value={specialty} onChange={(e) => setSpecialty(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="job-exp" className="mb-1 block text-xs font-semibold text-slate-700">Minimum Experience (Years)</label>
                <input id="job-exp" type="number" step="0.5" min={0} value={minExp} onChange={(e) => setMinExp(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="job-lang" className="mb-1 block text-xs font-semibold text-slate-700">Language Requirement</label>
                <input id="job-lang" value={reqLang} onChange={(e) => setReqLang(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="job-lic" className="mb-1 block text-xs font-semibold text-slate-700">Mandatory License</label>
                <input id="job-lic" value={reqLicense} onChange={(e) => setReqLicense(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div>
              <label htmlFor="job-sal" className="mb-1 block text-xs font-semibold text-slate-700">Salary Range</label>
              <input id="job-sal" value={salary} onChange={(e) => setSalary(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div>
              <label htmlFor="job-desc" className="mb-1 block text-xs font-semibold text-slate-700">Role Description</label>
              <textarea
                id="job-desc"
                required
                minLength={20}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe clinical responsibilities, ward setting, visa sponsorship, and zero-fee ethical hiring support..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <Button type="submit" variant="secondary" size="lg" disabled={submittingJob}>
              <PlusCircle className="h-4 w-4" />
              {submittingJob ? 'Publishing Job...' : 'Publish Job'}
            </Button>
          </form>
        </Card>
      )}

      {/* Manage Jobs List */}
      {mode === 'jobs' && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Organization Job Postings ({jobs.length})</h2>
          {jobs.length === 0 ? (
            <EmptyState
              title="No jobs posted yet"
              description="Publish your first nursing role to start matching with qualified healthcare professionals."
              action={
                <Link to="/employer/post-job">
                  <Button variant="secondary" size="sm">Post a Job</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-slate-200">
              {jobs.map((j) => (
                <div key={j.id} className="py-3.5 space-y-2">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <p className="font-semibold text-[#0a1f3d]">{cleanJobTitle(j.display_title || j.title)}</p>
                      <p className="text-xs text-slate-600">
                        {j.city_region || formatJurisdictionLabel(j.jurisdiction_code)} • {j.specialty} • Min {j.min_experience_years} yrs • {j.salary_range}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={j.status === 'open' ? 'emerald' : j.status === 'paused' ? 'amber' : 'rose'}>
                        {j.status === 'open' ? 'Active' : j.status === 'flagged' ? 'Flagged for Review' : j.status}
                      </Badge>
                      <Badge tone={j.fraud_risk_level === 'low' ? 'teal' : 'rose'}>
                        {j.fraud_risk_level === 'low' ? 'Safety Check: Passed' : 'Safety Warning'}
                      </Badge>
                      {j.status === 'open' && (
                        <Button variant="outline" size="sm" onClick={() => handleToggleJobStatus(j, 'paused')}>
                          Pause
                        </Button>
                      )}
                      {j.status === 'paused' && (
                        <Button variant="outline" size="sm" onClick={() => handleToggleJobStatus(j, 'open')}>
                          Reopen
                        </Button>
                      )}
                    </div>
                  </div>
                  {j.fraud_flags.length > 0 && (
                    <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-900">
                      <ShieldAlert className="mr-1 inline h-3.5 w-3.5" />
                      Safety check flags: {j.fraud_flags.map((f) => f.title).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Applications Pipeline */}
      {(mode === 'applications' || mode === 'jobs') && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#0a1f3d]">Applicant Pipeline ({apps.length})</h2>
            {mode === 'jobs' && (
              <Link to="/employer/applications" className="text-xs font-medium text-teal-800 hover:underline">
                Open dedicated Applications view →
              </Link>
            )}
          </div>
          {apps.length === 0 ? (
            <EmptyState
              title="No applications received yet"
              description="When healthcare professionals apply to your open jobs, you can review their readiness and schedule interviews here."
            />
          ) : (
            <>
            <div className="space-y-3 md:hidden">
              {apps.map((a) => {
                const eligInfo = formatEligibilityStatus(a.eligibility_status);
                return (
                  <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0a1f3d]">{cleanPersonName(a.candidate_name)}</p>
                        <p className="text-xs text-slate-600">
                          {a.candidate_specialization} ({a.candidate_experience} yrs)
                        </p>
                      </div>
                      <Badge tone="navy">{a.status}</Badge>
                    </div>
                    <p className="text-xs text-slate-700">{cleanJobTitle(a.job_title)}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="teal">{formatPct(a.match_score_semantic)} Job Match</Badge>
                      <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        setEditingApp(a);
                        setNextStatus(a.status);
                        setInterviewAt(a.interview_scheduled_at || '');
                        setInterviewNotes(a.interview_notes || '');
                      }}
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Manage Stage
                    </Button>
                  </div>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="responsive-table w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th scope="col" className="py-2.5 pr-4">Applicant</th>
                    <th scope="col" className="py-2.5 pr-4">Role</th>
                    <th scope="col" className="py-2.5 pr-4">Job Match</th>
                    <th scope="col" className="py-2.5 pr-4">Licensing Status</th>
                    <th scope="col" className="py-2.5 pr-4">Stage</th>
                    <th scope="col" className="py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {apps.map((a) => {
                    const eligInfo = formatEligibilityStatus(a.eligibility_status);
                    return (
                      <tr key={a.id}>
                        <td data-label="Applicant" className="py-3 pr-4">
                          <p className="font-medium text-slate-900">{cleanPersonName(a.candidate_name)}</p>
                          <p className="text-xs text-slate-500">
                            {a.candidate_specialization} ({a.candidate_experience} yrs)
                          </p>
                        </td>
                        <td data-label="Role" className="py-3 pr-4 text-xs">{cleanJobTitle(a.job_title)}</td>
                        <td data-label="Job Match" className="py-3 pr-4">
                          <Badge tone="teal">{formatPct(a.match_score_semantic)}</Badge>
                        </td>
                        <td data-label="Licensing Status" className="py-3 pr-4">
                          <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                        </td>
                        <td data-label="Stage" className="py-3 pr-4">
                          <Badge tone="navy">{a.status}</Badge>
                        </td>
                        <td data-label="Action" className="py-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingApp(a);
                              setNextStatus(a.status);
                              setInterviewAt(a.interview_scheduled_at || '');
                              setInterviewNotes(a.interview_notes || '');
                            }}
                          >
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            Manage Stage
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>
      )}

      {/* Candidate Stage & Interview Dialog */}
      <ModalDialog
        open={Boolean(editingApp)}
        onClose={() => setEditingApp(null)}
        title={`Manage Applicant: ${cleanPersonName(editingApp?.candidate_name || '')}`}
      >
        <form onSubmit={handleUpdateApp} className="space-y-3">
          <div>
            <label htmlFor="stage-select" className="mb-1 block text-xs font-semibold text-slate-700">Hiring Stage</label>
            <select
              id="stage-select"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {STAGES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="int-time" className="mb-1 block text-xs font-semibold text-slate-700">Interview Date &amp; Time (Optional)</label>
            <input
              id="int-time"
              value={interviewAt}
              onChange={(e) => setInterviewAt(e.target.value)}
              placeholder="e.g. 2026-12-20 14:00 UTC"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="int-notes" className="mb-1 block text-xs font-semibold text-slate-700">Interview &amp; Panel Notes</label>
            <textarea
              id="int-notes"
              rows={3}
              value={interviewNotes}
              onChange={(e) => setInterviewNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditingApp(null)}>Cancel</Button>
            <Button type="submit" variant="secondary">Save Update</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
