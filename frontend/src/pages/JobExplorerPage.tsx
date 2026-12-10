import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Ambulance,
  ArrowUpRight,
  Baby,
  Bookmark,
  BookmarkCheck,
  Building2,
  Clock,
  HeartHandshake,
  HeartPulse,
  Info,
  Layers,
  MapPin,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import { JobSearchCombobox } from '@/components/JobSearchCombobox';
import {
  Alert,
  Badge,
  BottomSheet,
  Button,
  Card,
  DisclosureSection,
  HelpTip,
  HorizontalPillBar,
  LoadingState,
  PageIntro,
} from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  formatCountryName,
  formatEligibilityStatus,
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
  salary_range?: string;
  min_experience_years?: number;
  employment_type?: string;
  visa_sponsorship?: boolean;
  semantic_score: number;
  eligibility_status: string;
  is_synthetic: boolean;
  is_saved?: boolean;
  has_applied?: boolean;
}

interface BrowseSpecialty {
  specialty: string;
  short_label: string;
  count: number;
}

interface FilterOptionsResponse {
  roles: Array<{ value: string; label: string; supported: boolean; open_count: number }>;
  specialties_by_role: Record<string, string[]>;
  specialties_with_counts?: BrowseSpecialty[];
  countries: Array<{ iso_code: string; name: string }>;
  cities_by_country: Record<string, string[]>;
  facility_types: string[];
  employment_types: string[];
  total_open_jobs?: number;
}

interface SearchMeta {
  query: string;
  interpreted_terms: string[];
  corrected_terms: Record<string, string>;
  unsupported_role_detected: string | null;
  match_mode: string;
  did_you_mean: string[];
  related_specialties: BrowseSpecialty[];
  unfiltered_search_count: number;
}

interface AdvancedFilterState {
  role: string;
  specialty: string;
  country: string;
  city: string;
  facility: string;
  experience: string;
  salary: string;
  employment: string;
  eligibility: string;
  visa: string;
}

const DEFAULT_FILTERS: AdvancedFilterState = {
  role: 'Registered Nurse',
  specialty: '',
  country: '',
  city: '',
  facility: '',
  experience: '',
  salary: '',
  employment: '',
  eligibility: '',
  visa: '',
};

const COUNTRY_SHORTCUTS = [
  { iso: 'UK', label: 'United Kingdom' },
  { iso: 'DE', label: 'Germany' },
  { iso: 'AE', label: 'United Arab Emirates' },
];

function specialtyIcon(specialty: string) {
  const s = specialty.toLowerCase();
  if (s.includes('critical') || s.includes('icu')) return HeartPulse;
  if (s.includes('emergency') || s.includes('trauma')) return Ambulance;
  if (s.includes('pediatric') || s.includes('neonatal')) return Baby;
  if (s.includes('perioperative')) return Scissors;
  if (s.includes('cardiac')) return Activity;
  if (s.includes('geriatric')) return HeartHandshake;
  if (s.includes('oncology')) return Sparkles;
  return Stethoscope;
}

export function JobExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState<MatchedJob[]>([]);
  const [totalEvaluated, setTotalEvaluated] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [options, setOptions] = useState<FilterOptionsResponse | null>(null);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null);

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [filters, setFilters] = useState<AdvancedFilterState>(() => ({
    ...DEFAULT_FILTERS,
    country: searchParams.get('country') || '',
    specialty: searchParams.get('specialty') || '',
  }));
  const [draftFilters, setDraftFilters] = useState<AdvancedFilterState>(filters);
  const [sortBy, setSortBy] = useState('recommended');
  const [savedOnly, setSavedOnly] = useState(() => searchParams.get('saved') === 'true');

  const [showAllSpecialties, setShowAllSpecialties] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<FilterOptionsResponse>('/jobs/filter-options', { signal: controller.signal })
      .then(setOptions)
      .catch(() => {
        // Non-fatal fallback; page controls still work
      });
    return () => controller.abort();
  }, []);

  const loadJobs = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      limit: '60',
      include_flagged: 'false',
      sort_by: sortBy,
    });
    if (filters.role) params.set('role', filters.role);
    if (filters.specialty) params.set('specialty', filters.specialty);
    if (filters.country) params.set('country_iso', filters.country);
    if (filters.city) params.set('city_region', filters.city);
    if (filters.facility) params.set('facility_type', filters.facility);
    if (filters.experience) params.set('experience_level', filters.experience);
    if (filters.salary) params.set('salary_band', filters.salary);
    if (filters.employment) params.set('employment_type', filters.employment);
    if (filters.eligibility) params.set('eligibility_status', filters.eligibility);
    if (filters.visa === 'yes') params.set('visa_sponsorship', 'true');
    if (filters.visa === 'no') params.set('visa_sponsorship', 'false');
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (savedOnly) params.set('saved_only', 'true');

    apiRequest<{
      total_evaluated: number;
      saved_job_ids?: number[];
      search_meta?: SearchMeta;
      results: MatchedJob[];
    }>(`/jobs/matched?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        setJobs(res.results);
        setTotalEvaluated(res.total_evaluated);
        setSearchMeta(res.search_meta || null);
        if (res.saved_job_ids) setSavedCount(res.saved_job_ids.length);
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load healthcare jobs right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
  }, [filters, sortBy, debouncedSearch, savedOnly]);

  useEffect(() => {
    loadJobs();
    return () => abortRef.current?.abort();
  }, [loadJobs]);

  const resetAllFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setFilters(DEFAULT_FILTERS);
    setDraftFilters(DEFAULT_FILTERS);
    setSortBy('recommended');
    setSavedOnly(false);
    setDesktopFiltersOpen(false);
    setFilterSheetOpen(false);
    setSearchParams({});
  };

  const removeRestrictiveFiltersOnly = () => {
    setFilters(DEFAULT_FILTERS);
    setDraftFilters(DEFAULT_FILTERS);
    setSavedOnly(false);
    setDesktopFiltersOpen(false);
    setFilterSheetOpen(false);
  };

  const openFilterPanel = () => {
    setDraftFilters(filters);
    const isDesktop =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1024px)').matches;
    if (isDesktop) {
      setDesktopFiltersOpen((prev) => !prev);
    } else {
      setFilterSheetOpen(true);
    }
  };

  const applyDraftFilters = () => {
    setFilters(draftFilters);
    setDesktopFiltersOpen(false);
    setFilterSheetOpen(false);
  };

  const clearDraftFilters = () => {
    setDraftFilters(DEFAULT_FILTERS);
    setFilters(DEFAULT_FILTERS);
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

  const activeFilterCount = useMemo(
    () =>
      [
        filters.role !== 'Registered Nurse' ? filters.role : '',
        filters.specialty,
        filters.country,
        filters.city,
        filters.facility,
        filters.experience,
        filters.salary,
        filters.employment,
        filters.eligibility,
        filters.visa,
      ].filter(Boolean).length,
    [filters]
  );

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (debouncedSearch) {
      chips.push({
        key: 'search',
        label: `Search: "${debouncedSearch}"`,
        onRemove: () => {
          setSearchQuery('');
          setDebouncedSearch('');
        },
      });
    }
    if (filters.role !== 'Registered Nurse') {
      chips.push({
        key: 'role',
        label: `Role: ${filters.role}`,
        onRemove: () => setFilters((f) => ({ ...f, role: 'Registered Nurse', specialty: '' })),
      });
    }
    if (filters.specialty) {
      chips.push({
        key: 'specialty',
        label: `Specialisation: ${filters.specialty}`,
        onRemove: () => setFilters((f) => ({ ...f, specialty: '' })),
      });
    }
    if (filters.country) {
      chips.push({
        key: 'country',
        label: `Country: ${formatCountryName(filters.country)}`,
        onRemove: () => setFilters((f) => ({ ...f, country: '', city: '' })),
      });
    }
    if (filters.city) {
      chips.push({
        key: 'city',
        label: `Location: ${filters.city}`,
        onRemove: () => setFilters((f) => ({ ...f, city: '' })),
      });
    }
    if (filters.experience) {
      const expLabels: Record<string, string> = { entry: '0–1 yr', mid: '1.5–3.5 yrs', senior: '4+ yrs' };
      chips.push({
        key: 'experience',
        label: `Experience: ${expLabels[filters.experience] || filters.experience}`,
        onRemove: () => setFilters((f) => ({ ...f, experience: '' })),
      });
    }
    if (filters.salary) {
      const salLabels: Record<string, string> = {
        under_36k: 'Entry Pay Band',
        '36k_to_52k': 'Mid Pay Band',
        over_52k: 'Senior Pay Band',
      };
      chips.push({
        key: 'salary',
        label: `Pay: ${salLabels[filters.salary] || filters.salary}`,
        onRemove: () => setFilters((f) => ({ ...f, salary: '' })),
      });
    }
    if (filters.facility) {
      chips.push({
        key: 'facility',
        label: `Facility: ${filters.facility}`,
        onRemove: () => setFilters((f) => ({ ...f, facility: '' })),
      });
    }
    if (filters.eligibility) {
      chips.push({
        key: 'eligibility',
        label: `Status: ${formatEligibilityStatus(filters.eligibility).label}`,
        onRemove: () => setFilters((f) => ({ ...f, eligibility: '' })),
      });
    }
    if (filters.visa) {
      chips.push({
        key: 'visa',
        label: filters.visa === 'yes' ? 'Visa Sponsorship Available' : 'No Visa Sponsorship',
        onRemove: () => setFilters((f) => ({ ...f, visa: '' })),
      });
    }
    if (filters.employment) {
      chips.push({
        key: 'employment',
        label: `Employment: ${filters.employment}`,
        onRemove: () => setFilters((f) => ({ ...f, employment: '' })),
      });
    }
    if (savedOnly) {
      chips.push({
        key: 'saved',
        label: 'Saved Jobs Only',
        onRemove: () => setSavedOnly(false),
      });
    }
    return chips;
  }, [debouncedSearch, filters, savedOnly]);

  const browseCategories = useMemo(
    () => (options?.specialties_with_counts || []).filter((c) => c.count > 0),
    [options]
  );
  const displayedCategories = showAllSpecialties ? browseCategories : browseCategories.slice(0, 5);

  const selectedRoleInfo = options?.roles.find((r) => r.value === filters.role);
  const isUnsupportedRole =
    (selectedRoleInfo ? !selectedRoleInfo.supported : filters.role !== 'Registered Nurse') ||
    Boolean(searchMeta?.unsupported_role_detected);
  const unsupportedRoleName = searchMeta?.unsupported_role_detected || filters.role;

  const draftSpecialties = options?.specialties_by_role[draftFilters.role] || [];
  const draftCities = draftFilters.country
    ? options?.cities_by_country[draftFilters.country] || []
    : Array.from(new Set(Object.values(options?.cities_by_country || {}).flat())).sort();

  const renderAdvancedFilterFields = () => (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <label htmlFor="adv-role" className="mb-1 block text-xs font-semibold text-slate-700">
          Professional Role
        </label>
        <select
          id="adv-role"
          value={draftFilters.role}
          onChange={(e) => setDraftFilters((d) => ({ ...d, role: e.target.value, specialty: '' }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          {(options?.roles || [{ value: 'Registered Nurse', label: 'Registered Nurse', supported: true }]).map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="adv-spec" className="mb-1 block text-xs font-semibold text-slate-700">
          Clinical Specialisation
        </label>
        <select
          id="adv-spec"
          value={draftFilters.specialty}
          onChange={(e) => setDraftFilters((d) => ({ ...d, specialty: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Specialisations</option>
          {draftSpecialties.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="adv-country" className="mb-1 block text-xs font-semibold text-slate-700">
          Country
        </label>
        <select
          id="adv-country"
          value={draftFilters.country}
          onChange={(e) => setDraftFilters((d) => ({ ...d, country: e.target.value, city: '' }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Countries</option>
          <option value="UK">United Kingdom</option>
          <option value="DE">Germany</option>
          <option value="AE">United Arab Emirates</option>
        </select>
      </div>

      <div>
        <label htmlFor="adv-city" className="mb-1 block text-xs font-semibold text-slate-700">
          City or Region
        </label>
        <select
          id="adv-city"
          value={draftFilters.city}
          onChange={(e) => setDraftFilters((d) => ({ ...d, city: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Cities &amp; Regions</option>
          {draftCities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="adv-exp" className="mb-1 block text-xs font-semibold text-slate-700">
          Experience Level
        </label>
        <select
          id="adv-exp"
          value={draftFilters.experience}
          onChange={(e) => setDraftFilters((d) => ({ ...d, experience: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Experience Levels</option>
          <option value="entry">Entry Level (0–1 yr)</option>
          <option value="mid">Mid-Level (1.5–3.5 yrs)</option>
          <option value="senior">Senior (4+ yrs)</option>
        </select>
      </div>

      <div>
        <label htmlFor="adv-salary" className="mb-1 block text-xs font-semibold text-slate-700">
          Salary Range
        </label>
        <select
          id="adv-salary"
          value={draftFilters.salary}
          onChange={(e) => setDraftFilters((d) => ({ ...d, salary: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">Any Salary Range</option>
          <option value="under_36k">Entry / Standard Pay Band</option>
          <option value="36k_to_52k">Mid / Competitive Pay Band</option>
          <option value="over_52k">Senior / Specialist Pay Band</option>
        </select>
      </div>

      <div>
        <label htmlFor="adv-facility" className="mb-1 block text-xs font-semibold text-slate-700">
          Facility Type
        </label>
        <select
          id="adv-facility"
          value={draftFilters.facility}
          onChange={(e) => setDraftFilters((d) => ({ ...d, facility: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Facility Types</option>
          {(options?.facility_types || []).map((ft) => (
            <option key={ft} value={ft}>
              {ft}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="adv-elig" className="mb-1 block text-xs font-semibold text-slate-700">
          Licensing Readiness
        </label>
        <select
          id="adv-elig"
          value={draftFilters.eligibility}
          onChange={(e) => setDraftFilters((d) => ({ ...d, eligibility: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Readiness Levels</option>
          <option value="ELIGIBLE">Eligible to Apply</option>
          <option value="PARTIALLY_ELIGIBLE_PENDING">Additional Requirements Needed</option>
          <option value="INELIGIBLE">Missing Core Requirements</option>
        </select>
      </div>

      <div>
        <label htmlFor="adv-visa" className="mb-1 block text-xs font-semibold text-slate-700">
          Visa Sponsorship
        </label>
        <select
          id="adv-visa"
          value={draftFilters.visa}
          onChange={(e) => setDraftFilters((d) => ({ ...d, visa: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">Any Visa Policy</option>
          <option value="yes">Visa Sponsorship Available</option>
          <option value="no">No Visa Sponsorship</option>
        </select>
      </div>

      <div>
        <label htmlFor="adv-emp" className="mb-1 block text-xs font-semibold text-slate-700">
          Employment Type
        </label>
        <select
          id="adv-emp"
          value={draftFilters.employment}
          onChange={(e) => setDraftFilters((d) => ({ ...d, employment: e.target.value }))}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          <option value="">All Employment Types</option>
          {(options?.employment_types || ['Not specified']).map((et) => (
            <option key={et} value={et}>
              {et}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 cb-fade-in">
      <PageIntro
        title="Find Healthcare Jobs"
        description="Search hospitals, specialties, skills, or countries with instant licensing clarity."
        actions={
          <div className="flex items-center gap-2">
            <Button variant={!savedOnly ? 'primary' : 'outline'} size="sm" onClick={() => setSavedOnly(false)}>
              All Jobs
            </Button>
            <Button variant={savedOnly ? 'secondary' : 'outline'} size="sm" onClick={() => setSavedOnly(true)}>
              <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              Saved ({savedCount})
            </Button>
          </div>
        }
      />

      {/* Simplified Search-First Toolbar */}
      <Card className="space-y-3 overflow-visible">
        <search>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <JobSearchCombobox
              value={searchQuery}
              onChange={setSearchQuery}
              onCommitSearch={(nextQ) => setDebouncedSearch(nextQ)}
              onSelectSpecialty={(sp) => {
                setFilters((f) => ({ ...f, role: 'Registered Nurse', specialty: sp }));
                setSearchQuery('');
                setDebouncedSearch('');
              }}
              onSelectFacility={(fac) => {
                setSearchQuery(fac);
                setDebouncedSearch(fac);
              }}
              onSelectLocation={(countryIso, cityRegion) => {
                setFilters((f) => ({ ...f, country: countryIso, city: cityRegion }));
                setSearchQuery('');
                setDebouncedSearch('');
              }}
              onSelectSkill={(skill) => {
                setSearchQuery(skill);
                setDebouncedSearch(skill);
              }}
              onSelectRole={(roleName) => {
                setFilters((f) => ({ ...f, role: roleName }));
              }}
              onClear={() => {
                setSearchQuery('');
                setDebouncedSearch('');
              }}
            />

            <div className="flex items-center gap-2">
              <div className="flex-1 sm:flex-initial">
                <label htmlFor="sort-jobs" className="visually-hidden">
                  Sort jobs
                </label>
                <select
                  id="sort-jobs"
                  aria-label="Sort jobs"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700"
                >
                  <option value="recommended">Sort: Recommended</option>
                  <option value="match_desc">Highest Job Match</option>
                  <option value="eligible_first">Ready to Apply First</option>
                  <option value="experience_asc">Lowest Experience</option>
                  <option value="salary_desc">Highest Salary</option>
                </select>
              </div>

              <Button
                variant={desktopFiltersOpen || activeFilterCount > 0 ? 'secondary' : 'outline'}
                size="sm"
                onClick={openFilterPanel}
                aria-expanded={desktopFiltersOpen || filterSheetOpen}
                className="whitespace-nowrap"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </Button>
            </div>
          </div>
        </search>

        {/* Country & Quick Shortcuts */}
        <HorizontalPillBar label="Country shortcuts">
          {[
            {
              label: 'All Countries',
              active: filters.country === '' && !savedOnly,
              onClick: () => {
                setFilters((f) => ({ ...f, country: '', city: '' }));
                setSavedOnly(false);
              },
            },
            ...COUNTRY_SHORTCUTS.map((c) => ({
              label: c.label,
              active: filters.country === c.iso,
              onClick: () =>
                setFilters((f) => ({ ...f, country: f.country === c.iso ? '' : c.iso, city: '' })),
            })),
            {
              label: `Saved (${savedCount})`,
              active: savedOnly,
              onClick: () => setSavedOnly((prev) => !prev),
            },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClick}
              aria-pressed={chip.active}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                chip.active
                  ? 'border-[#0a1f3d] bg-[#0a1f3d] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300 hover:bg-teal-50'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </HorizontalPillBar>

        {/* Browse by Specialisation Category Cards */}
        {browseCategories.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Browse by Specialisation
              </h2>
              {browseCategories.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllSpecialties((prev) => !prev)}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  {showAllSpecialties ? 'Show Popular' : `View All (${browseCategories.length})`}
                </button>
              )}
            </div>

            <div
              role="region"
              aria-label="Browse nursing specialisations"
              className={
                showAllSpecialties
                  ? 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4'
                  : 'cb-scroll-strip min-w-0 max-w-full pb-1 lg:grid lg:grid-cols-6 lg:overflow-visible'
              }
            >
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, role: 'Registered Nurse', specialty: '' }))}
                aria-pressed={filters.specialty === ''}
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                  filters.specialty === ''
                    ? 'border-[#0a1f3d] bg-[#0a1f3d] text-white'
                    : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-teal-300 hover:bg-teal-50'
                }`}
              >
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">All Nurse Roles</p>
                  {typeof options?.total_open_jobs === 'number' && (
                    <p
                      className={`text-[11px] tabular-nums ${
                        filters.specialty === '' ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {options.total_open_jobs} open
                    </p>
                  )}
                </div>
              </button>

              {displayedCategories.map((cat) => {
                const Icon = specialtyIcon(cat.specialty);
                const isSelected = filters.specialty === cat.specialty;
                return (
                  <button
                    key={cat.specialty}
                    type="button"
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        role: 'Registered Nurse',
                        specialty: f.specialty === cat.specialty ? '' : cat.specialty,
                      }))
                    }
                    aria-pressed={isSelected}
                    className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-teal-300 hover:bg-teal-50/70'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${isSelected ? 'text-white' : 'text-teal-700'}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{cat.short_label}</p>
                      <p className={`text-[11px] tabular-nums ${isSelected ? 'text-teal-50' : 'text-slate-500'}`}>
                        {cat.count} open
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Desktop Filters Panel */}
        {desktopFiltersOpen && (
          <div className="hidden lg:block space-y-3 border-t border-slate-200 pt-3">
            {renderAdvancedFilterFields()}
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="ghost" size="sm" onClick={clearDraftFilters}>
                Clear All
              </Button>
              <Button variant="secondary" size="sm" onClick={applyDraftFilters}>
                Apply Filters
              </Button>
            </div>
          </div>
        )}

        {/* Active Removable Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100 cursor-pointer"
              >
                <span>{chip.label}</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
            <Button variant="ghost" size="sm" onClick={resetAllFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear All
            </Button>
          </div>
        )}
      </Card>

      {/* Mobile Filter Bottom Sheet */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Healthcare Jobs"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={clearDraftFilters}>
              Clear All
            </Button>
            <Button variant="secondary" size="sm" onClick={applyDraftFilters}>
              Apply Filters
            </Button>
          </>
        }
      >
        <div className="space-y-4">{filterSheetOpen && renderAdvancedFilterFields()}</div>
      </BottomSheet>

      {/* Spelling Correction Notice (Only when applied) */}
      {searchMeta?.corrected_terms && Object.keys(searchMeta.corrected_terms).length > 0 && !isUnsupportedRole && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-xs text-teal-950">
          <span>
            Showing results for{' '}
            <strong>{Object.values(searchMeta.corrected_terms).join(', ')}</strong> (matched from &ldquo;
            {Object.keys(searchMeta.corrected_terms).join(', ')}&rdquo;).
          </span>
        </div>
      )}

      {/* Concise Matching & Licensing Explainer + Live Result Count */}
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        {!loading && !isUnsupportedRole ? (
          <p className="text-xs font-semibold text-slate-700">
            Showing {jobs.length} of {totalEvaluated} matching role{totalEvaluated === 1 ? '' : 's'}
            {savedOnly ? ' in Saved Jobs' : ''}.
          </p>
        ) : (
          <span />
        )}

        <p className="inline-flex flex-wrap items-center gap-1 text-xs text-slate-600">
          <Info className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>Job Match shows profile relevance — check each job&apos;s licensing status before applying.</span>
          <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
        </p>
      </div>

      {error && (
        <Alert tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={loadJobs}>
              Try Again
            </Button>
          </div>
        </Alert>
      )}

      {isUnsupportedRole && (
        <Alert tone="warning" title={`${unsupportedRoleName} — Planned Future Expansion`}>
          CareBridge AI currently validates licensing rules and open positions only for <strong>Registered Nurses</strong>{' '}
          across the United Kingdom, Germany, and the UAE. Verified <strong>{unsupportedRoleName}</strong> listings are not
          available yet — switch back to Registered Nurse roles to explore active vacancies.
        </Alert>
      )}

      {loading ? (
        <LoadingState label="Finding healthcare jobs and checking your licensing status..." />
      ) : jobs.length === 0 ? (
        <Card className="space-y-4 p-6 sm:p-8 text-center">
          <div className="mx-auto max-w-lg space-y-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              {isUnsupportedRole
                ? `${unsupportedRoleName} vacancies are outside current validated scope`
                : savedOnly
                ? 'No saved jobs match these filters'
                : 'No exact jobs matched your search'}
            </h2>
            <p className="text-sm text-slate-600">
              {isUnsupportedRole
                ? 'Only Registered Nurse positions across the UK, Germany, and the UAE are available today.'
                : savedOnly
                ? 'Tap Save on any job card to bookmark positions for quick comparison.'
                : debouncedSearch
                ? `We could not find open Registered Nurse roles matching "${debouncedSearch}" with your active filters.`
                : 'No open Registered Nurse roles matched that combination of filters.'}
            </p>
          </div>

          {/* Did you mean suggestions */}
          {!isUnsupportedRole && searchMeta?.did_you_mean && searchMeta.did_you_mean.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Did you mean</p>
              <div className="flex flex-wrap justify-center gap-2">
                {searchMeta.did_you_mean.map((term) => (
                  <Button
                    key={term}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery(term);
                      setDebouncedSearch(term);
                    }}
                  >
                    {term}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Related specialisations */}
          {!isUnsupportedRole && searchMeta?.related_specialties && searchMeta.related_specialties.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Related Specialisations</p>
              <div className="flex flex-wrap justify-center gap-2">
                {searchMeta.related_specialties.map((rel) => (
                  <Button
                    key={rel.specialty}
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setDebouncedSearch('');
                      setFilters((f) => ({ ...f, role: 'Registered Nurse', specialty: rel.specialty }));
                    }}
                    className="border border-slate-200 bg-slate-50"
                  >
                    {rel.short_label} ({rel.count})
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Practical Recovery Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {!isUnsupportedRole && searchMeta && searchMeta.unfiltered_search_count > 0 && activeFilterCount > 0 && (
              <Button variant="secondary" size="sm" onClick={removeRestrictiveFiltersOnly}>
                Remove Restrictive Filters ({searchMeta.unfiltered_search_count} matches)
              </Button>
            )}

            {filters.country && (
              <>
                {COUNTRY_SHORTCUTS.filter((c) => c.iso !== filters.country).map((other) => (
                  <Button
                    key={other.iso}
                    variant="outline"
                    size="sm"
                    onClick={() => setFilters((f) => ({ ...f, role: 'Registered Nurse', country: other.iso, city: '' }))}
                  >
                    Browse {other.label}
                  </Button>
                ))}
              </>
            )}

            <Button variant="primary" size="sm" onClick={resetAllFilters}>
              {isUnsupportedRole ? 'Browse Registered Nurse Jobs' : 'View All Available Jobs'}
            </Button>
          </div>

          <DisclosureSection summary="Need help finding a role?" className="mx-auto max-w-lg text-left">
            Try searching by clinical terms (such as ICU, ER, Paediatric, Operating Theatre, ACLS) or pick a destination country
            to see roles alongside your licensing requirements.
          </DisclosureSection>
        </Card>
      ) : (
        <div className="cb-responsive-grid">
          <div className="cb-grid-cards grid gap-4">
            {jobs.map((job) => {
              const elig = formatEligibilityStatus(job.eligibility_status);
              const cleanTitle = cleanJobTitle(job.display_title || job.title);
              const cleanOrg = cleanOrganizationName(job.organization_name);
              const locationText =
                job.city_region || formatJurisdictionLabel(job.jurisdiction_code, job.country_name);

              return (
                <article key={job.job_id} className="h-full">
                  <Card className="h-full flex flex-col justify-between gap-4 hover:border-teal-300 transition-colors">
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {job.is_synthetic && <Badge tone="slate">Sample vacancy</Badge>}
                          {job.has_applied && <Badge tone="navy">Applied</Badge>}
                        </div>
                        <Link
                          to={`/candidate/jobs/${job.job_id}`}
                          className="block text-base font-semibold leading-snug text-[#0a1f3d] hover:text-teal-700"
                        >
                          {cleanTitle}
                        </Link>
                      </div>

                      <div className="space-y-1 text-xs text-slate-600">
                        <p className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>{cleanOrg}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>{locationText}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700 tabular-nums">
                        {job.salary_range && (
                          <span>
                            <strong className="text-slate-900">Pay:</strong> {job.salary_range}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {job.min_experience_years && job.min_experience_years > 0
                            ? `${job.min_experience_years}+ yrs exp`
                            : 'Entry-friendly'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="teal">{formatPct(job.semantic_score)} Job Match</Badge>
                        <Badge tone={elig.tone}>{elig.label}</Badge>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSaveJob(job)}
                        aria-pressed={Boolean(job.is_saved)}
                        className={job.is_saved ? 'bg-teal-50 text-teal-800 hover:bg-teal-100' : 'text-slate-700'}
                      >
                        {job.is_saved ? (
                          <>
                            <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                            Saved
                          </>
                        ) : (
                          <>
                            <Bookmark className="h-4 w-4" aria-hidden="true" />
                            Save
                          </>
                        )}
                      </Button>

                      <Link to={`/candidate/jobs/${job.job_id}`}>
                        <Button variant="primary" size="sm">
                          View Job
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </Link>
                    </div>
                  </Card>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
