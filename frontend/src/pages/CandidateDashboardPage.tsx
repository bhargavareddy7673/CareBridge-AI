import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  FileCheck2,
  Globe2,
  MapPin,
  MessageSquareText,
  Search,
  Sparkles,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import { Alert, Badge, Button, Card, HelpTip, HorizontalPillBar, LoadingState } from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  cleanPersonName,
  formatAuthorityName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface BaselineResponse {
  assessment_supported?: boolean;
  scope_message?: string;
  profile: {
    display_name: string;
    profession: string;
    specialization: string;
    years_experience: number | null;
    resume_reviewed: boolean;
    is_synthetic: boolean;
  };
  eligibility_matrix: Array<{
    country_code: string;
    jurisdiction_code: string;
    eligibility_status: string;
    met_requirements: Array<{ code: string; label: string }>;
    missing_requirements: Array<{ code: string; label: string }>;
    unknown_requirements: Array<{ code: string; label: string }>;
  }>;
}

interface MatchedJobsResponse {
  results: Array<{
    job_id: number;
    title: string;
    display_title?: string;
    organization_name: string;
    country_iso: string;
    jurisdiction_code: string;
    city_region?: string;
    salary_range?: string;
    min_experience_years?: number;
    semantic_score: number;
    eligibility_status: string;
    is_synthetic?: boolean;
  }>;
}

interface ApplicationItem {
  id: number;
  job_id: number;
  job_title: string;
  organization_name: string;
  jurisdiction_code: string;
  status: string;
  updated_at: string;
}

export function CandidateDashboardPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [baseline, setBaseline] = useState<BaselineResponse | null>(null);
  const [matches, setMatches] = useState<MatchedJobsResponse['results']>([]);
  const [recentApps, setRecentApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<BaselineResponse>('/innovation/digital-twin/baseline', { signal: controller.signal }),
      apiRequest<MatchedJobsResponse>('/jobs/matched?limit=4&include_flagged=false&recommended_only=true', { signal: controller.signal }),
      apiRequest<ApplicationItem[]>('/applications/me', { signal: controller.signal }).catch(() => [] as ApplicationItem[]),
    ])
      .then(([b, m, apps]) => {
        setBaseline(b);
        setMatches(m.results);
        setRecentApps(apps.slice(0, 2));
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load your home screen right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/candidate/jobs?q=${encodeURIComponent(trimmed)}` : '/candidate/jobs');
  };

  if (loading) return <LoadingState label="Preparing your personal career home..." />;
  if (error || !baseline) return <Alert tone="danger">{error || 'Unable to load your home screen.'}</Alert>;

  const { profile, eligibility_matrix } = baseline;
  const fullName = cleanPersonName(profile.display_name);
  const firstName = fullName.split(' ')[0] || fullName || 'there';
  const assessmentSupported = baseline.assessment_supported ?? (profile.profession === 'Registered Nurse');
  const expText =
    profile.years_experience === null || profile.years_experience === undefined
      ? 'Experience not specified'
      : `${profile.years_experience} yrs experience`;

  // Choose one real, highest-priority next action from actual backend readiness data
  const closestCountry = assessmentSupported
    ? [...eligibility_matrix]
        .filter((item) => ['UK-NMC', 'DE-FED', 'AE-DHA'].includes(item.jurisdiction_code))
        .sort((a, b) => a.missing_requirements.length - b.missing_requirements.length)[0] || eligibility_matrix[0]
    : undefined;

  const primaryCountryCards = assessmentSupported
    ? eligibility_matrix.filter((item) => ['UK-NMC', 'DE-FED', 'AE-DHA'].includes(item.jurisdiction_code))
    : [];

  return (
    <div className="min-w-0 max-w-full space-y-6 cb-fade-in">
      {/* Personal Greeting & Search-First Discovery Hero */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0a1f3d]">
              Hi, {firstName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {profile.profession}
              {profile.specialization ? ` • ${profile.specialization}` : ''} • {expText}
            </p>
          </div>
          {profile.is_synthetic && <Badge tone="amber">Sample Profile</Badge>}
        </div>

        <search>
          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search jobs, employers, or destinations"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  assessmentSupported
                    ? 'Search ICU jobs, hospitals, UK, Germany, Dubai...'
                    : 'Search available jobs, employers, UK, Germany, or UAE...'
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm focus:bg-white"
              />
            </div>
            <Button type="submit" variant="secondary" className="sm:px-5">
              Find Jobs
            </Button>
          </form>
        </search>

        <HorizontalPillBar label="Quick destination filters">
          {[
            { label: assessmentSupported ? 'All Nurse Jobs' : 'Browse All Jobs', to: '/candidate/jobs' },
            { label: 'United Kingdom', to: '/candidate/jobs?country=UK' },
            { label: 'Germany', to: '/candidate/jobs?country=DE' },
            { label: 'Dubai, UAE', to: '/candidate/jobs?country=AE' },
            { label: 'Saved Jobs', to: '/candidate/jobs?saved=true' },
          ].map((pill) => (
            <Link
              key={pill.label}
              to={pill.to}
              className="inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900"
            >
              {pill.label}
            </Link>
          ))}
        </HorizontalPillBar>
      </section>

      {/* One Recommended Next Action (grounded in real profile & eligibility state) */}
      <section aria-label="Recommended next action">
        {!profile.resume_reviewed ? (
          <Card className="border-teal-200 bg-teal-50/60 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-800">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Recommended Next Action
              </p>
              <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
                Review and confirm your uploaded resume details
              </h2>
              <p className="text-xs sm:text-sm text-slate-700">
                {assessmentSupported
                  ? 'Verify your extracted clinical skills, nursing degree, and English test scores before saving to your profile.'
                  : 'Upload your PDF resume or review your detected profession and qualifications so your profile stays accurate.'}
              </p>
            </div>
            <Link to="/candidate/resume" className="shrink-0">
              <Button variant="secondary" className="w-full sm:w-auto">
                Review Resume
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </Card>
        ) : !assessmentSupported ? (
          <Card className="border-amber-200 bg-amber-50/60 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-900">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Detected Profession: {profile.profession}
              </p>
              <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
                General vacancy browsing active
              </h2>
              <p className="text-xs sm:text-sm text-slate-700">
                {baseline.scope_message ||
                  'Our personalised healthcare career planning currently supports Registered Nurses. You can still explore available job opportunities.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link to="/candidate/jobs">
                <Button variant="secondary" className="w-full sm:w-auto">
                  Explore Available Jobs
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/candidate/profile">
                <Button variant="outline" className="w-full sm:w-auto">
                  Update Profile
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          closestCountry && (
            <Card className="border-teal-200 bg-teal-50/50 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-800">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Recommended Next Action
                </p>
                <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
                  {closestCountry.missing_requirements.length === 0
                    ? `You meet core licensing steps for ${formatJurisdictionLabel(closestCountry.jurisdiction_code)}`
                    : `Continue your ${formatJurisdictionLabel(closestCountry.jurisdiction_code)} Career Plan`}
                </h2>
                <p className="text-xs sm:text-sm text-slate-700">
                  {closestCountry.missing_requirements[0]?.label ||
                    'Explore matching hospital vacancies open for immediate applications.'}
                </p>
              </div>
              <Link
                to={`/candidate/career-plan?country=${closestCountry.country_code}&jurisdiction=${closestCountry.jurisdiction_code}`}
                className="shrink-0"
              >
                <Button variant="secondary" className="w-full sm:w-auto">
                  Open Career Plan
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </Card>
          )
        )}
      </section>

      {/* 4 Consumer Quick-Access Actions */}
      <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            title: 'Find Jobs',
            subtitle: 'Browse hospital roles',
            to: '/candidate/jobs',
            icon: <Briefcase className="h-5 w-5 text-teal-700" aria-hidden="true" />,
          },
          {
            title: 'Explore Countries',
            subtitle: 'UK, Germany & UAE rules',
            to: '/candidate/career-plan?section=checklist',
            icon: <Globe2 className="h-5 w-5 text-teal-700" aria-hidden="true" />,
          },
          {
            title: 'My Career Plan',
            subtitle: 'Cost, timeline & simulator',
            to: '/candidate/career-plan',
            icon: <Compass className="h-5 w-5 text-teal-700" aria-hidden="true" />,
          },
          {
            title: 'Career Help',
            subtitle: 'Ask official guidance Qs',
            to: '/candidate/assistant',
            icon: <MessageSquareText className="h-5 w-5 text-teal-700" aria-hidden="true" />,
          },
        ].map((action) => (
          <Link
            key={action.title}
            to={action.to}
            className="group rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs transition-colors hover:border-teal-300 hover:bg-teal-50/30"
          >
            <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
              {action.icon}
            </div>
            <p className="text-sm font-semibold text-[#0a1f3d] group-hover:text-teal-800">{action.title}</p>
            <p className="text-xs text-slate-600 mt-0.5">{action.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Recommended Destinations (Registered Nurses only) */}
      {assessmentSupported && primaryCountryCards.length > 0 && (
      <section className="space-y-3" aria-labelledby="dest-heading">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="dest-heading" className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              Recommended Destinations
            </h2>
            <p className="text-xs text-slate-600">
              Your current licensing readiness for Registered Nurses across covered countries.
            </p>
          </div>
          <Link to="/candidate/career-plan" className="text-xs font-semibold text-teal-800 hover:underline shrink-0">
            Compare All →
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {primaryCountryCards.map((item) => {
            const elig = formatEligibilityStatus(item.eligibility_status);
            return (
              <Card key={item.jurisdiction_code} className="flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#0a1f3d]">
                        {formatJurisdictionLabel(item.jurisdiction_code)}
                      </p>
                      <p className="text-xs text-slate-500">{formatAuthorityName(item.jurisdiction_code)}</p>
                    </div>
                    <Badge tone={elig.tone}>{elig.label}</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-700 pt-1">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.met_requirements.length} done
                    </span>
                    <span className="text-amber-800 font-medium">
                      {item.missing_requirements.length} still needed
                    </span>
                  </div>
                </div>
                <Link
                  to={`/candidate/career-plan?country=${item.country_code}&jurisdiction=${item.jurisdiction_code}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                >
                  See step-by-step plan
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Card>
            );
          })}
        </div>
      </section>
      )}

      {/* Recommended Jobs (Registered Nurses only) */}
      {assessmentSupported && matches.length > 0 && (
      <section className="space-y-3" aria-labelledby="rec-jobs-heading">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="rec-jobs-heading" className="flex items-center gap-1.5 text-base sm:text-lg font-semibold text-[#0a1f3d]">
              <span>Recommended Jobs for You</span>
              <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
            </h2>
            <p className="text-xs text-slate-600">
              Sorted by licensing readiness first, then profile alignment.
            </p>
          </div>
          <Link to="/candidate/jobs" className="text-xs font-semibold text-teal-800 hover:underline shrink-0">
            See All →
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {matches.map((job) => {
            const elig = formatEligibilityStatus(job.eligibility_status);
            return (
              <Card key={job.job_id} className="flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/candidate/jobs/${job.job_id}`}
                      className="text-sm sm:text-base font-semibold text-[#0a1f3d] hover:text-teal-700"
                    >
                      {cleanJobTitle(job.display_title || job.title)}
                    </Link>
                    {job.is_synthetic && <Badge tone="slate">Sample vacancy</Badge>}
                  </div>
                  <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-slate-800">{cleanOrganizationName(job.organization_name)}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      {job.city_region || formatJurisdictionLabel(job.jurisdiction_code)}
                    </span>
                  </p>
                  {job.salary_range && (
                    <p className="text-xs text-slate-600 tabular-nums">Salary: {job.salary_range}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="teal">{formatPct(job.semantic_score)} Job Match</Badge>
                    <Badge tone={elig.tone}>{elig.label}</Badge>
                  </div>
                  <Link
                    to={`/candidate/jobs/${job.job_id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0a1f3d] hover:text-teal-700"
                  >
                    View Job
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      </section>
      )}

      {/* Recent Application Progress */}
      {recentApps.length > 0 && (
        <section className="min-w-0 space-y-3" aria-labelledby="recent-apps-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="recent-apps-heading" className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              Recent Application Progress
            </h2>
            <Link to="/candidate/applications" className="text-xs font-semibold text-teal-800 hover:underline shrink-0">
              Track All →
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {recentApps.map((app) => (
              <Card key={app.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <Link
                    to="/candidate/applications"
                    className="block text-sm font-semibold text-[#0a1f3d] hover:text-teal-700"
                  >
                    {cleanJobTitle(app.job_title)}
                  </Link>
                  <p className="text-xs text-slate-600">
                    {cleanOrganizationName(app.organization_name)} • {formatJurisdictionLabel(app.jurisdiction_code)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <FileCheck2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <Badge tone={app.status === 'Rejected' || app.status === 'Withdrawn' ? 'rose' : 'navy'}>
                    {app.status}
                  </Badge>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
