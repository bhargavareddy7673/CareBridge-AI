import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileSearch,
  Globe2,
  Route as RouteIcon,
  User,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  cleanPersonName,
  formatAuthorityName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatCurrency, formatPct } from '@/lib/utils';

interface BaselineResponse {
  profile: {
    display_name: string;
    profession: string;
    specialization: string;
    years_experience: number;
    nationality_name: string;
    nationality_who_safeguard: boolean;
    budget_usd: number;
    available_weeks: number;
    skills: string[];
    language_proficiency: Record<string, string | number | null>;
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
    semantic_score: number;
    eligibility_status: string;
  }>;
}

export function CandidateDashboardPage() {
  const [baseline, setBaseline] = useState<BaselineResponse | null>(null);
  const [matches, setMatches] = useState<MatchedJobsResponse['results']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<BaselineResponse>('/innovation/digital-twin/baseline'),
      apiRequest<MatchedJobsResponse>('/jobs/matched?limit=4&include_flagged=false'),
    ])
      .then(([b, m]) => {
        setBaseline(b);
        setMatches(m.results);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your overview right now.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Preparing your career overview and country licensing check..." />;
  if (error || !baseline) return <Alert tone="danger">{error || 'Profile unavailable.'}</Alert>;

  const { profile, eligibility_matrix } = baseline;

  return (
    <div className="space-y-6">
      <PageIntro
        title={`Welcome back, ${cleanPersonName(profile.display_name)}`}
        description="See your current career profile, check what licensing steps you need across countries, and explore matching healthcare jobs."
        nextStep="Review your profile details, explore matching jobs, or test future exam upgrades in My Career Simulator."
        badge={profile.is_synthetic ? <Badge tone="amber">Sample Profile</Badge> : undefined}
        actions={
          <>
            <Link to="/candidate/digital-twin">
              <Button variant="secondary">
                <Cpu className="h-4 w-4" />
                My Career Simulator
              </Button>
            </Link>
            <Link to="/candidate/resume">
              <Button variant="outline">
                <FileSearch className="h-4 w-4" />
                My Resume
              </Button>
            </Link>
          </>
        }
      />

      {profile.nationality_who_safeguard && (
        <Alert tone="info" title="Your International Mobility Rights Are Protected">
          <span>
            {profile.nationality_name} is on the WHO 2023 Workforce Safeguards List. While employers follow responsible
            recruitment rules, you always retain your independent right to apply and are never penalized in job matching.
          </span>
        </Alert>
      )}

      {/* Key Profile Snapshot */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Clinical Experience</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d] tabular-nums">{profile.years_experience} years</p>
          <p className="mt-1 text-xs text-slate-600">{profile.specialization}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Planning Budget</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d] tabular-nums">{formatCurrency(profile.budget_usd)}</p>
          <p className="mt-1 text-xs text-slate-600">Target timeline: {profile.available_weeks} weeks</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Profile &amp; Resume</p>
          <p className="mt-1 text-lg font-bold text-[#0a1f3d]">
            {profile.resume_reviewed ? 'Reviewed by You' : 'Needs Your Review'}
          </p>
          <Link to="/candidate/profile" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
            <User className="h-3 w-3" /> Edit My Profile <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Language Scores</p>
          <p className="mt-1 text-sm font-semibold text-[#0a1f3d]">
            {profile.language_proficiency.IELTS_overall
              ? `IELTS ${profile.language_proficiency.IELTS_overall}`
              : profile.language_proficiency.OET_grade
              ? `OET ${profile.language_proficiency.OET_grade}`
              : 'No English score'}
            {' • '}
            German {profile.language_proficiency.German_CEFR || 'None'}
          </p>
          <Link to="/candidate/skill-gaps" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
            View skills &amp; gaps <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      </div>

      {/* Country Licensing Readiness Overview */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-[#0a1f3d]">Where You Stand by Country</h2>
            <p className="text-xs text-slate-600">
              Your current licensing readiness for Registered Nurses across supported destinations.
            </p>
          </div>
          <Link to="/candidate/pathway-optimizer">
            <Button variant="outline" size="sm">
              <RouteIcon className="h-4 w-4" />
              View My Career Roadmap
            </Button>
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {eligibility_matrix.map((item) => {
            const eligInfo = formatEligibilityStatus(item.eligibility_status);
            return (
              <div key={item.jurisdiction_code} className="rounded-lg border border-slate-200 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#0a1f3d]">
                      {formatJurisdictionLabel(item.jurisdiction_code)}
                    </p>
                    <p className="text-[11px] text-slate-500">{formatAuthorityName(item.jurisdiction_code)}</p>
                  </div>
                  <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <p className="flex items-center gap-1.5 text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.met_requirements.length} requirement(s) completed</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.missing_requirements.length} item(s) still needed</span>
                  </p>
                  {item.unknown_requirements.length > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Some local authority fees vary and require confirmation.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Recommended Jobs */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-lg font-semibold text-[#0a1f3d]">Recommended Healthcare Jobs</h2>
              <HelpTip
                label={HEALTHCARE_GLOSSARY.jobMatch.term}
                text={HEALTHCARE_GLOSSARY.jobMatch.explanation}
              />
            </div>
            <p className="text-xs text-slate-600">
              Jobs you qualify for appear first, followed by strong matches where licensing steps are still needed.
            </p>
          </div>
          <Link to="/candidate/jobs">
            <Button variant="outline" size="sm">
              <Globe2 className="h-4 w-4" />
              Find All Jobs
            </Button>
          </Link>
        </div>

        <div className="divide-y divide-slate-200">
          {matches.map((m) => {
            const eligInfo = formatEligibilityStatus(m.eligibility_status);
            return (
              <div key={m.job_id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <Link to={`/candidate/jobs/${m.job_id}`} className="font-semibold text-[#0a1f3d] hover:text-teal-700">
                    {cleanJobTitle(m.display_title || m.title)}
                  </Link>
                  <p className="text-xs text-slate-600">
                    {cleanOrganizationName(m.organization_name)} •{' '}
                    {m.city_region || formatJurisdictionLabel(m.jurisdiction_code)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="teal">{formatPct(m.semantic_score)} Job Match</Badge>
                  <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
