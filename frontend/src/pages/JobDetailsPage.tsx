import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Cpu,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, HelpTip, LoadingState } from '@/components/ui';
import {
  cleanJobDescription,
  cleanJobTitle,
  cleanOrganizationName,
  formatAuthorityName,
  formatEligibilityStatus,
  formatHumanMatchReason,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface JobEvalResponse {
  job: {
    id: number;
    title: string;
    display_title?: string;
    organization_name: string;
    organization_verified: boolean;
    facility_type?: string;
    country_iso: string;
    country_name: string;
    jurisdiction_code: string;
    city_region?: string;
    professional_role?: string;
    specialty: string;
    description: string;
    min_experience_years: number;
    required_language: string;
    required_license: string;
    salary_range: string;
    employment_type?: string;
    visa_sponsorship: boolean;
    relocation_support: boolean;
    status: string;
    fraud_risk_score: number;
    fraud_risk_level: string;
    fraud_flags: Array<{ code: string; title: string; explanation?: string; detail?: string }>;
    is_synthetic: boolean;
  };
  evaluation: {
    semantic_score: number;
    eligibility_status: string;
    assessment_supported?: boolean;
    met_requirements: Array<{ code: string; label: string }>;
    missing_requirements: Array<{ code: string; label: string }>;
    unknown_requirements: Array<{ code: string; label: string }>;
    matched_skills: string[];
    missing_skills: string[];
    reasons: string[];
    is_saved?: boolean;
    has_applied?: boolean;
  };
}

export function JobDetailsPage() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<JobEvalResponse | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<JobEvalResponse>(`/jobs/${jobId}/evaluate`)
      .then((res) => {
        setData(res);
        setSaved(Boolean(res.evaluation.is_saved));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load job details right now.'))
      .finally(() => setLoading(false));
  }, [jobId]);

  const handleToggleSave = async () => {
    if (!data) return;
    try {
      if (saved) {
        await apiRequest(`/jobs/${data.job.id}/save`, { method: 'DELETE' });
        setSaved(false);
      } else {
        await apiRequest(`/jobs/${data.job.id}/save`, { method: 'POST' });
        setSaved(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update saved status.');
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setApplying(true);
    setError(null);
    try {
      await apiRequest('/applications', {
        method: 'POST',
        body: JSON.stringify({ job_id: data.job.id, cover_note: coverNote }),
      });
      setMessage('Your application has been submitted. You can track progress in My Applications.');
      setTimeout(() => navigate('/candidate/applications'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your application.');
    } finally {
      setApplying(false);
    }
  };

  if (loading) return <LoadingState label="Checking job details and licensing requirements..." />;
  if (!data) return <Alert tone="danger">{error || 'Job listing not found.'}</Alert>;

  const { job, evaluation } = data;
  const eligInfo = formatEligibilityStatus(evaluation.eligibility_status);
  const assessmentSupported =
    evaluation.assessment_supported !== false && evaluation.eligibility_status !== 'ASSESSMENT_UNAVAILABLE';
  const cleanTitle = cleanJobTitle(job.display_title || job.title);
  const cleanOrg = cleanOrganizationName(job.organization_name);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/candidate/jobs" className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-800 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Find Jobs
        </Link>
        <Button
          variant="outline"
          size="sm"
          onClick={handleToggleSave}
          className={saved ? 'border-teal-700 bg-teal-50 text-teal-900' : ''}
        >
          {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          {saved ? 'Saved to My Jobs' : 'Save Job'}
        </Button>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {message && <Alert tone="success">{message}</Alert>}

      {job.fraud_risk_level !== 'low' && (
        <Alert tone="danger" title="Safety Warning — Review Before Engaging">
          <p className="mb-1">
            Automated safety checks spotted warning signs on this listing (such as fee requests or unrealistic visa promises):
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-xs">
            {job.fraud_flags.map((f, i) => (
              <li key={i}>
                <strong>{f.title}:</strong> {f.explanation || f.detail}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <Card className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#0a1f3d]">{cleanTitle}</h1>
              {job.is_synthetic && <Badge tone="amber">Sample vacancy</Badge>}
            </div>
            <p className="text-sm text-slate-700">
              {cleanOrg} ({job.organization_verified ? 'Verified Employer' : 'Pending Verification'}) •{' '}
              {job.city_region || formatJurisdictionLabel(job.jurisdiction_code, job.country_name)} •{' '}
              {formatAuthorityName(job.jurisdiction_code)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {assessmentSupported && (
              <div className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
                <span>{formatPct(evaluation.semantic_score)} Job Match</span>
                <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
              </div>
            )}
            <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-700">{cleanJobDescription(job.description)}</p>

        <div className="grid gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="font-semibold text-slate-500 uppercase">Role &amp; Experience</span>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {job.professional_role || 'Registered Nurse'} • {job.min_experience_years}+ yrs
            </p>
          </div>
          <div>
            <span className="font-semibold text-slate-500 uppercase">Language Requirement</span>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{job.required_language || 'Authority standard'}</p>
          </div>
          <div>
            <span className="font-semibold text-slate-500 uppercase">Licensing Requirement</span>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{job.required_license}</p>
          </div>
          <div>
            <span className="font-semibold text-slate-500 uppercase">Salary &amp; Visa</span>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {job.salary_range} {job.visa_sponsorship ? '• Visa sponsorship' : ''}
            </p>
          </div>
        </div>
      </Card>

      {!assessmentSupported ? (
        <Alert tone="info" title="General Job Discovery Only">
          Our personalised healthcare licensing checks and nursing suitability scoring currently support Registered Nurses.
          You can inspect the full vacancy details above or confirm your profession in My Profile if you hold a nursing registration.
        </Alert>
      ) : (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-[#0a1f3d] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-700" />
            Why This Job Suits You
          </h2>
          <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
            {evaluation.reasons
              .filter((r) => !r.startsWith('Mandatory eligibility gate'))
              .map((r, i) => (
                <li key={i}>{formatHumanMatchReason(r)}</li>
              ))}
          </ul>
          <ul className="space-y-1.5 text-sm text-slate-700 pt-1">
            {evaluation.met_requirements.map((m) => (
              <li key={m.code} className="rounded-md bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950">
                ✓ {m.label}
              </li>
            ))}
          </ul>
          {evaluation.matched_skills.length > 0 && (
            <div className="pt-2">
              <p className="text-xs font-semibold text-slate-600 mb-1.5">Matching Clinical Skills</p>
              <div className="flex flex-wrap gap-1.5">
                {evaluation.matched_skills.map((s) => (
                  <Badge key={s} tone="teal">{s}</Badge>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-[#0a1f3d] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-700" />
            What You Still Need ({evaluation.missing_requirements.length})
          </h2>
          {evaluation.missing_requirements.length === 0 ? (
            <p className="text-sm text-emerald-800">You meet all tracked licensing and experience requirements for this role.</p>
          ) : (
            <ul className="space-y-1.5 text-sm text-slate-700">
              {evaluation.missing_requirements.map((m) => (
                <li key={m.code} className="rounded-md bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
                  ! {m.label}
                </li>
              ))}
            </ul>
          )}
          <div className="pt-2 flex flex-wrap gap-2">
            <Link to={`/candidate/career-plan?country=${job.country_iso}&jurisdiction=${job.jurisdiction_code}`}>
              <Button variant="outline" size="sm">
                <Cpu className="h-4 w-4" aria-hidden="true" />
                Open Career Plan for {formatJurisdictionLabel(job.jurisdiction_code, job.country_name)}
              </Button>
            </Link>
          </div>
        </Card>
      </div>
      )}

      {/* Application Form */}
      <Card id="apply" className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0a1f3d]">Apply for This Job</h2>
        {!assessmentSupported ? (
          <Alert tone="warning" title="Registered Nurse Profile Required for Direct Clinical Applications">
            This position requires statutory healthcare eligibility evaluation. Only profiles confirmed as{' '}
            <strong>Registered Nurse</strong> can submit clinical applications for this listing.
          </Alert>
        ) : job.status !== 'open' ? (
          <Alert tone="warning">
            Applications are disabled because this listing is currently marked as <strong>{job.status}</strong>.
          </Alert>
        ) : evaluation.has_applied ? (
          <Alert tone="success" title="Application Already Submitted">
            You have already applied to this role. Track updates on <Link to="/candidate/applications" className="font-semibold underline">My Applications</Link>.
          </Alert>
        ) : (
          <form onSubmit={handleApply} className="space-y-3">
            <div>
              <label htmlFor="cover-note" className="mb-1 block text-sm font-medium text-slate-800">
                Clinical Cover Note (Optional)
              </label>
              <textarea
                id="cover-note"
                rows={3}
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
                placeholder="Highlight your ward experience, exam progress, and availability..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit" variant="secondary" disabled={applying}>
              <Send className="h-4 w-4" />
              {applying ? 'Submitting Application...' : 'Apply for Job'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
