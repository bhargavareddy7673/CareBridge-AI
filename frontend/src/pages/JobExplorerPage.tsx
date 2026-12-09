import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  MapPin,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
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
} from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  formatEligibilityStatus,
  formatHumanMatchReason,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface MatchedJob {
  job_id: number;
  title: string;
  display_title?: string;
  organization_name: string;
  facility_type?: string;
  country_iso: string;
  country_name: string;
  jurisdiction_code: string;
  city_region?: string;
  professional_role?: string;
  specialty: string;
  description?: string;
  min_experience_years?: number;
  required_language?: string;
  required_license?: string;
  salary_range: string;
  employment_type?: string;
  visa_sponsorship: boolean;
  relocation_support?: boolean;
  desired_skills?: string[];
  status?: string;
  fraud_risk_level: string;
  fraud_risk_score: number;
  is_synthetic: boolean;
  is_saved?: boolean;
  has_applied?: boolean;
  semantic_score: number;
  eligibility_status: string;
  matched_skills: string[];
  missing_skills: string[];
  missing_requirements: Array<{ code: string; label: string }>;
  reasons: string[];
}

interface FilterOptions {
  roles: Array<{ value: string; label: string; supported: boolean; open_count: number }>;
  specialties_by_role: Record<string, string[]>;
  countries: Array<{ iso_code: string; name: string }>;
  cities_by_country: Record<string, string[]>;
  facility_types: string[];
  employment_types: string[];
}

export function JobExplorerPage() {
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [jobs, setJobs] = useState<MatchedJob[]>([]);
  const [totalEvaluated, setTotalEvaluated] = useState(0);
  const [savedCount, setSavedCount] = useState(0);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('Registered Nurse');
  const [specialtyFilter, setSpecialtyFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('');
  const [experienceFilter, setExperienceFilter] = useState('');
  const [salaryFilter, setSalaryFilter] = useState('');
  const [employmentFilter, setEmploymentFilter] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState('');
  const [visaFilter, setVisaFilter] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);

  // Quick Apply modal
  const [applyTarget, setApplyTarget] = useState<MatchedJob | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [applying, setApplying] = useState(false);

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 220);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    apiRequest<FilterOptions>('/jobs/filter-options')
      .then(setOptions)
      .catch(() => setOptions(null));
  }, []);

  const loadJobs = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set('limit', '60');
    params.set('include_flagged', 'false');
    if (roleFilter) params.set('role', roleFilter);
    if (specialtyFilter) params.set('specialty', specialtyFilter);
    if (countryFilter) params.set('country_iso', countryFilter);
    if (cityFilter) params.set('city_region', cityFilter);
    if (facilityFilter) params.set('facility_type', facilityFilter);
    if (experienceFilter) params.set('experience_level', experienceFilter);
    if (salaryFilter) params.set('salary_band', salaryFilter);
    if (employmentFilter) params.set('employment_type', employmentFilter);
    if (eligibilityFilter) params.set('eligibility_status', eligibilityFilter);
    if (visaFilter === 'yes') params.set('visa_sponsorship', 'true');
    if (visaFilter === 'no') params.set('visa_sponsorship', 'false');
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (savedOnly) params.set('saved_only', 'true');

    apiRequest<{
      total_evaluated: number;
      saved_job_ids?: number[];
      results: MatchedJob[];
    }>(`/jobs/matched?${params.toString()}`)
      .then((res) => {
        setJobs(res.results);
        setTotalEvaluated(res.total_evaluated);
        setSavedCount(res.saved_job_ids?.length || 0);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load healthcare jobs right now.'))
      .finally(() => setLoading(false));
  }, [
    roleFilter,
    specialtyFilter,
    countryFilter,
    cityFilter,
    facilityFilter,
    experienceFilter,
    salaryFilter,
    employmentFilter,
    eligibilityFilter,
    visaFilter,
    debouncedSearch,
    savedOnly,
  ]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleRoleChange = (nextRole: string) => {
    setRoleFilter(nextRole);
    setSpecialtyFilter('');
  };

  const handleCountryChange = (nextCountry: string) => {
    setCountryFilter(nextCountry);
    setCityFilter('');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setRoleFilter('Registered Nurse');
    setSpecialtyFilter('');
    setCountryFilter('');
    setCityFilter('');
    setFacilityFilter('');
    setExperienceFilter('');
    setSalaryFilter('');
    setEmploymentFilter('');
    setEligibilityFilter('');
    setVisaFilter('');
    setSavedOnly(false);
  };

  const toggleSaveJob = async (job: MatchedJob) => {
    try {
      if (job.is_saved) {
        await apiRequest(`/jobs/${job.job_id}/save`, { method: 'DELETE' });
        setJobs((prev) =>
          savedOnly
            ? prev.filter((j) => j.job_id !== job.job_id)
            : prev.map((j) => (j.job_id === job.job_id ? { ...j, is_saved: false } : j))
        );
        setSavedCount((c) => Math.max(0, c - 1));
      } else {
        await apiRequest(`/jobs/${job.job_id}/save`, { method: 'POST' });
        setJobs((prev) => prev.map((j) => (j.job_id === job.job_id ? { ...j, is_saved: true } : j)));
        setSavedCount((c) => c + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved job.');
    }
  };

  const handleQuickApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    setApplying(true);
    setError(null);
    try {
      await apiRequest('/applications', {
        method: 'POST',
        body: JSON.stringify({ job_id: applyTarget.job_id, cover_note: coverNote }),
      });
      setJobs((prev) =>
        prev.map((j) => (j.job_id === applyTarget.job_id ? { ...j, has_applied: true } : j))
      );
      setStatusMsg(`Your application for "${cleanJobTitle(applyTarget.display_title || applyTarget.title)}" has been submitted.`);
      setApplyTarget(null);
      setCoverNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setApplying(false);
    }
  };

  const selectedRoleInfo = options?.roles.find((r) => r.value === roleFilter);
  const isUnsupportedRole = selectedRoleInfo ? !selectedRoleInfo.supported : roleFilter !== 'Registered Nurse';
  const availableSpecialties = options?.specialties_by_role[roleFilter] || [];
  const availableCities = countryFilter
    ? options?.cities_by_country[countryFilter] || []
    : Array.from(new Set(Object.values(options?.cities_by_country || {}).flat())).sort();

  return (
    <div className="space-y-6">
      <PageIntro
        title="Find Healthcare Jobs"
        description="Browse international healthcare roles matched to your clinical background, shown alongside your professional licensing status."
        nextStep="Use the filters below to narrow roles by country, specialty, or eligibility, then save or view jobs that fit your goals."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant={!savedOnly ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setSavedOnly(false)}
            >
              All Matching Jobs
            </Button>
            <Button
              variant={savedOnly ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setSavedOnly(true)}
            >
              <Bookmark className="h-4 w-4" />
              Saved Jobs ({savedCount})
            </Button>
          </div>
        }
      />

      <Alert tone="info" title="Understanding Job Match vs. Eligibility">
        <span className="inline-flex flex-wrap items-center gap-1">
          <span>
            <strong>Job Match</strong> measures how well your clinical skills align with a role description — it is not a hiring
            guarantee and never replaces <strong>Professional Licensing Requirements</strong>.
          </span>
          <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
        </span>
      </Alert>

      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      {/* Search & Multi-Filter Controls */}
      <Card>
        <search className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search by job title, hospital, or clinical skill"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by job title, employer, or skill (e.g. ICU, ventilator, NHS)..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <Button variant="outline" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="filter-role" className="mb-1 block text-xs font-semibold text-slate-700">
                Professional Role
              </label>
              <select
                id="filter-role"
                value={roleFilter}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                {(options?.roles || [{ value: 'Registered Nurse', label: 'Registered Nurse', supported: true }]).map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-spec" className="mb-1 block text-xs font-semibold text-slate-700">
                Clinical Specialisation
              </label>
              <select
                id="filter-spec"
                value={specialtyFilter}
                onChange={(e) => setSpecialtyFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Specialisations</option>
                {availableSpecialties.map((sp) => (
                  <option key={sp} value={sp}>{sp}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-country" className="mb-1 block text-xs font-semibold text-slate-700">
                Country
              </label>
              <select
                id="filter-country"
                value={countryFilter}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Countries</option>
                <option value="UK">United Kingdom</option>
                <option value="DE">Germany</option>
                <option value="AE">United Arab Emirates</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-city" className="mb-1 block text-xs font-semibold text-slate-700">
                City or Region
              </label>
              <select
                id="filter-city"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Cities &amp; Regions</option>
                {availableCities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-facility" className="mb-1 block text-xs font-semibold text-slate-700">
                Facility Type
              </label>
              <select
                id="filter-facility"
                value={facilityFilter}
                onChange={(e) => setFacilityFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Facility Types</option>
                {(options?.facility_types || []).map((ft) => (
                  <option key={ft} value={ft}>{ft}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-exp" className="mb-1 block text-xs font-semibold text-slate-700">
                Experience Level
              </label>
              <select
                id="filter-exp"
                value={experienceFilter}
                onChange={(e) => setExperienceFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Any Experience</option>
                <option value="entry">Entry Level (0–1 years)</option>
                <option value="mid">Mid-Level (2–3 years)</option>
                <option value="senior">Senior (4+ years)</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-salary" className="mb-1 block text-xs font-semibold text-slate-700">
                Salary Range
              </label>
              <select
                id="filter-salary"
                value={salaryFilter}
                onChange={(e) => setSalaryFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Any Salary</option>
                <option value="under_36k">Up to ~$36k / yr eq.</option>
                <option value="36k_to_52k">~$36k – $52k / yr eq.</option>
                <option value="over_52k">Over ~$52k / yr eq.</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-emp-type" className="mb-1 block text-xs font-semibold text-slate-700">
                Employment Type
              </label>
              <select
                id="filter-emp-type"
                value={employmentFilter}
                onChange={(e) => setEmploymentFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Employment Types</option>
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Not specified">Not specified in listing</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-elig" className="mb-1 block text-xs font-semibold text-slate-700">
                Eligibility Status
              </label>
              <select
                id="filter-elig"
                value={eligibilityFilter}
                onChange={(e) => setEligibilityFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">All Eligibility Statuses</option>
                <option value="ELIGIBLE">Eligible to Apply</option>
                <option value="PARTIALLY_ELIGIBLE_PENDING">Additional Requirements Needed</option>
                <option value="INELIGIBLE">Missing Core Requirements</option>
                <option value="UNKNOWN">Needs Authority Confirmation</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-visa" className="mb-1 block text-xs font-semibold text-slate-700">
                Visa Sponsorship
              </label>
              <select
                id="filter-visa"
                value={visaFilter}
                onChange={(e) => setVisaFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Any Visa Policy</option>
                <option value="yes">Visa Sponsorship Available</option>
                <option value="no">No Visa Sponsorship</option>
              </select>
            </div>
          </div>
        </search>
      </Card>

      {isUnsupportedRole && (
        <Alert tone="warning" title={`${roleFilter} — Planned Future Expansion`}>
          CareBridge AI currently provides validated licensing checks and sample job listings only for{' '}
          <strong>Registered Nurses</strong> across the UK, Germany, and the UAE. Support for{' '}
          <strong>{roleFilter}</strong> roles is planned for future expansion and is not fabricated here. Switch Professional
          Role back to <strong>Registered Nurse</strong> to explore active listings.
        </Alert>
      )}

      {!loading && !isUnsupportedRole && (
        <p className="text-xs font-medium text-slate-600">
          Showing {jobs.length} of {totalEvaluated} matching healthcare {totalEvaluated === 1 ? 'role' : 'roles'}
          {savedOnly ? ' in your Saved Jobs' : ''}.
        </p>
      )}

      {loading ? (
        <LoadingState label="Finding healthcare jobs and checking your licensing status..." />
      ) : jobs.length === 0 ? (
        <EmptyState
          title={savedOnly ? 'No saved jobs yet' : 'No jobs match your selected filters'}
          description={
            isUnsupportedRole
              ? `Validated openings are currently available for Registered Nurses only. Select Registered Nurse to view available positions.`
              : savedOnly
              ? 'Click Save Job on any vacancy card to bookmark roles you want to revisit.'
              : 'Try broadening your filters or resetting your search criteria.'
          }
          action={
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset All Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const eligInfo = formatEligibilityStatus(job.eligibility_status);
            const cleanTitle = cleanJobTitle(job.display_title || job.title);
            const cleanOrg = cleanOrganizationName(job.organization_name);
            const locationText = job.city_region || formatJurisdictionLabel(job.jurisdiction_code, job.country_name);
            const canApply = (job.status || 'open') === 'open' && !job.has_applied;

            return (
              <article key={job.job_id}>
                <Card className="space-y-4">
                {/* Header */}
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/candidate/jobs/${job.job_id}`}
                        className="text-lg font-semibold text-[#0a1f3d] hover:text-teal-700"
                      >
                        {cleanTitle}
                      </Link>
                      {job.is_synthetic && <Badge tone="slate">Sample vacancy</Badge>}
                      {job.has_applied && <Badge tone="navy">Applied</Badge>}
                      {job.fraud_risk_level !== 'low' && (
                        <Badge tone="rose">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Safety Review Flagged
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {cleanOrg}
                        {job.facility_type ? ` (${job.facility_type})` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {locationText}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                        {job.professional_role || 'Registered Nurse'} • {job.specialty}
                      </span>
                    </div>
                  </div>

                  {/* Match & Eligibility Badges */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
                      <span>{formatPct(job.semantic_score)} Job Match</span>
                      <HelpTip
                        label={HEALTHCARE_GLOSSARY.jobMatch.term}
                        text={HEALTHCARE_GLOSSARY.jobMatch.explanation}
                      />
                    </div>
                    <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                  </div>
                </div>

                {/* Key Practical Metadata Strip */}
                <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700">
                  {job.salary_range && (
                    <span>
                      <strong className="text-slate-900">Salary:</strong> {job.salary_range}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <strong className="text-slate-900">Experience:</strong>{' '}
                    {job.min_experience_years && job.min_experience_years > 0
                      ? `${job.min_experience_years}+ yrs`
                      : 'Open to entry-level'}
                  </span>
                  {job.employment_type && job.employment_type !== 'Not specified' && (
                    <span>
                      <strong className="text-slate-900">Type:</strong> {job.employment_type}
                    </span>
                  )}
                  <span>
                    <strong className="text-slate-900">Visa sponsorship:</strong>{' '}
                    {job.visa_sponsorship ? 'Available' : 'Not listed'}
                  </span>
                </div>

                {/* Two-Column Human Summary: Why Suits You vs What You Still Need */}
                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-teal-100 bg-teal-50/40 p-3">
                    <p className="font-semibold text-[#0a1f3d] flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" />
                      Why This Job Suits You
                    </p>
                    <ul className="mt-1.5 list-disc pl-4 text-slate-700 space-y-0.5">
                      {job.reasons
                        .filter((r) => !r.startsWith('Mandatory eligibility gate'))
                        .map((r, i) => (
                          <li key={i}>{formatHumanMatchReason(r)}</li>
                        ))}
                      {job.matched_skills.length > 0 && (
                        <li>Key matching skills: {job.matched_skills.slice(0, 3).join(', ')}</li>
                      )}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-amber-200/70 bg-amber-50/50 p-3">
                    <p className="font-semibold text-[#0a1f3d] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                      What You Still Need ({job.missing_requirements.length})
                    </p>
                    <ul className="mt-1.5 list-disc pl-4 text-slate-700 space-y-0.5">
                      {job.missing_requirements.slice(0, 3).map((m) => (
                        <li key={m.code}>{m.label}</li>
                      ))}
                      {job.missing_requirements.length > 3 && (
                        <li className="text-slate-500">
                          +{job.missing_requirements.length - 3} more requirement(s) — see details below
                        </li>
                      )}
                      {job.missing_requirements.length === 0 && (
                        <li className="text-emerald-800 font-medium">
                          You meet all tracked licensing and experience requirements for this role.
                        </li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Expandable Secondary Details */}
                <DisclosureSection summary="More job details, language requirements & full missing items">
                  <div className="space-y-3">
                    {job.description && <p className="leading-relaxed text-slate-700">{job.description}</p>}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <p>
                        <strong>Language requirement:</strong> {job.required_language || 'Authority standard'}
                      </p>
                      <p>
                        <strong>Licensing requirement:</strong> {job.required_license || 'Jurisdiction registration'}
                      </p>
                    </div>
                    {job.desired_skills && job.desired_skills.length > 0 && (
                      <div>
                        <p className="font-semibold text-slate-800 mb-1">Clinical Skills Desired</p>
                        <div className="flex flex-wrap gap-1.5">
                          {job.desired_skills.map((sk) => (
                            <Badge key={sk} tone={job.matched_skills.includes(sk) ? 'teal' : 'slate'}>
                              {sk}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {job.missing_requirements.length > 3 && (
                      <div>
                        <p className="font-semibold text-slate-800 mb-1">All Remaining Requirements</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                          {job.missing_requirements.map((m) => (
                            <li key={m.code}>{m.label}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </DisclosureSection>

                {/* Card Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/candidate/jobs/${job.job_id}`}>
                      <Button variant="primary" size="sm">
                        <ExternalLink className="h-3.5 w-3.5" />
                        View Job Details
                      </Button>
                    </Link>
                    <Link to={`/candidate/digital-twin?country=${job.country_iso}&jurisdiction=${job.jurisdiction_code}`}>
                      <Button variant="outline" size="sm">
                        <Cpu className="h-3.5 w-3.5" />
                        Plan My Career
                      </Button>
                    </Link>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!canApply}
                      onClick={() => setApplyTarget(job)}
                    >
                      <Send className="h-3.5 w-3.5" />
                      {job.has_applied ? 'Applied' : 'Apply for Job'}
                    </Button>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleSaveJob(job)}
                    aria-pressed={Boolean(job.is_saved)}
                    className={job.is_saved ? 'text-teal-800 bg-teal-50 hover:bg-teal-100' : 'text-slate-700'}
                  >
                    {job.is_saved ? (
                      <>
                        <BookmarkCheck className="h-4 w-4" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-4 w-4" />
                        Save Job
                      </>
                    )}
                  </Button>
                </div>
                </Card>
              </article>
            );
          })}
        </div>
      )}

      {/* Quick Apply Modal */}
      <ModalDialog
        open={Boolean(applyTarget)}
        onClose={() => setApplyTarget(null)}
        title={`Apply: ${cleanJobTitle(applyTarget?.display_title || applyTarget?.title || '')}`}
      >
        <form onSubmit={handleQuickApply} className="space-y-4">
          {applyTarget && applyTarget.eligibility_status !== 'ELIGIBLE' && (
            <Alert tone="warning" title="Licensing Reminder">
              You still have {applyTarget.missing_requirements.length} licensing or experience item(s) to complete for this
              country. Some hospitals still accept early applications for sponsored exam tracks.
            </Alert>
          )}
          <div>
            <label htmlFor="quick-apply-note" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Short Note to Employer (Optional)
            </label>
            <textarea
              id="quick-apply-note"
              rows={4}
              value={coverNote}
              onChange={(e) => setCoverNote(e.target.value)}
              placeholder="Briefly share your clinical ward background, exam progress, and availability..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setApplyTarget(null)}>Cancel</Button>
            <Button type="submit" variant="secondary" disabled={applying}>
              <Send className="h-4 w-4" />
              {applying ? 'Submitting...' : 'Submit Application'}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
