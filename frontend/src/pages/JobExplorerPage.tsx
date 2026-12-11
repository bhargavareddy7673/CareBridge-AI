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
  ClipboardPaste,
  Clock,
  ExternalLink,
  Globe2,
  HeartHandshake,
  HeartPulse,
  Info,
  Layers,
  MapPin,
  Radio,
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
  ModalDialog,
  PageIntro,
} from '@/components/ui';
import {
  cleanJobTitle,
  cleanOrganizationName,
  formatCountryName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  formatRequirementLabel,
  HEALTHCARE_GLOSSARY,
  RequirementItemLike,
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
  live_job_id?: number;
  is_live?: boolean;
  provider?: string;
  healthcare_role?: string;
  declared_min_experience_years?: number | null;
  salary_display?: string;
  salary_is_provider_estimated?: boolean;
  visa_sponsorship_status?: string;
  visa_sponsorship_label?: string;
  closing_at?: string | null;
  source_url?: string;
  apply_url?: string;
  attribution_text?: string;
  last_checked_at?: string | null;
  has_applied_externally?: boolean;
  assessment_supported?: boolean;
}

interface LiveSourceStatus {
  provider_key: string;
  display_name: string;
  country_coverage: string;
  is_configured: boolean;
  is_enabled: boolean;
  attribution_text: string;
  attribution_url: string;
  last_success_at: string | null;
  last_status: string;
  last_error: string;
  active_count: number;
}

interface OfficialPortal {
  id: string;
  name: string;
  country_iso: string;
  country_name: string;
  url: string;
  access_type: string;
  description: string;
}

interface PastedAnalysisResult {
  title: string;
  organization_name: string;
  country_iso: string;
  country_name: string;
  healthcare_role: string;
  specialty: string;
  semantic_score: number;
  eligibility_status: string;
  fit_tier: string;
  extracted_skills: string[];
  declared_min_experience_years: number | null;
  salary_display: string;
  visa_sponsorship_label: string;
  employer_requirements: string[];
  met_requirements: RequirementItemLike[];
  missing_requirements: RequirementItemLike[];
  reasons?: string[];
  assessment_supported: boolean;
  analysis_disclaimer: string;
}

type DiscoveryMode = 'live' | 'sample' | 'saved';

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

const DEFAULT_LIVE_FILTERS: AdvancedFilterState = {
  ...DEFAULT_FILTERS,
  role: '',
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
  const initialMode: DiscoveryMode =
    searchParams.get('mode') === 'sample'
      ? 'sample'
      : searchParams.get('saved') === 'true' || searchParams.get('mode') === 'saved'
      ? 'saved'
      : 'live';

  const [mode, setMode] = useState<DiscoveryMode>(initialMode);
  const [jobs, setJobs] = useState<MatchedJob[]>([]);
  const [savedLiveJobs, setSavedLiveJobs] = useState<MatchedJob[]>([]);
  const [totalEvaluated, setTotalEvaluated] = useState(0);
  const [totalActiveLive, setTotalActiveLive] = useState(0);
  const [savedSampleCount, setSavedSampleCount] = useState(0);
  const [savedLiveCount, setSavedLiveCount] = useState(0);
  const [candidateProfession, setCandidateProfession] = useState<string>('Registered Nurse');
  const [personalizedAvailable, setPersonalizedAvailable] = useState<boolean>(true);
  const [scopeNotice, setScopeNotice] = useState<string | null>(null);
  const [options, setOptions] = useState<FilterOptionsResponse | null>(null);
  const [liveBrowseSpecialties, setLiveBrowseSpecialties] = useState<BrowseSpecialty[]>([]);
  const [liveSources, setLiveSources] = useState<LiveSourceStatus[]>([]);
  const [officialPortals, setOfficialPortals] = useState<OfficialPortal[]>([]);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null);

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [filters, setFilters] = useState<AdvancedFilterState>(() => ({
    ...(initialMode === 'live' ? DEFAULT_LIVE_FILTERS : DEFAULT_FILTERS),
    country: searchParams.get('country') || '',
    specialty: searchParams.get('specialty') || '',
  }));
  const [draftFilters, setDraftFilters] = useState<AdvancedFilterState>(filters);
  const [sortBy, setSortBy] = useState('recommended');

  const [showAllSpecialties, setShowAllSpecialties] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [portalsModalOpen, setPortalsModalOpen] = useState(false);

  // Zero-cost Pasted Job Analyzer modal state
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteEmployer, setPasteEmployer] = useState('');
  const [pasteCountry, setPasteCountry] = useState('UK');
  const [pasteRole, setPasteRole] = useState('');
  const [pasteDesc, setPasteDesc] = useState('');
  const [pasteLoading, setPasteLoading] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pasteResult, setPasteResult] = useState<PastedAnalysisResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<FilterOptionsResponse>('/jobs/filter-options', { signal: controller.signal }),
      apiRequest<{ official_portals?: OfficialPortal[] }>('/live-jobs/sources', { signal: controller.signal }).catch(() => null),
    ])
      .then(([opts, srcInfo]) => {
        setOptions(opts);
        if (srcInfo?.official_portals) setOfficialPortals(srcInfo.official_portals);
      })
      .catch(() => {
        // Non-fatal fallback; page controls still work
      });
    return () => controller.abort();
  }, []);

  const switchMode = (nextMode: DiscoveryMode) => {
    const base = nextMode === 'live' ? DEFAULT_LIVE_FILTERS : DEFAULT_FILTERS;
    setMode(nextMode);
    setFilters(base);
    setDraftFilters(base);
    setSearchQuery('');
    setDebouncedSearch('');
    setShowAllSpecialties(false);
    setDesktopFiltersOpen(false);
    setFilterSheetOpen(false);
    setSearchParams(nextMode === 'live' ? {} : { mode: nextMode }, { replace: true });
  };

  const loadJobs = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    if (mode === 'saved') {
      Promise.all([
        apiRequest<{
          total_evaluated: number;
          saved_live_job_ids?: number[];
          official_portals?: OfficialPortal[];
          results: MatchedJob[];
        }>('/live-jobs?saved_only=true&limit=60', { signal: controller.signal }),
        apiRequest<{
          total_evaluated: number;
          saved_job_ids?: number[];
          results: MatchedJob[];
        }>('/jobs/matched?saved_only=true&limit=60', { signal: controller.signal }),
      ])
        .then(([liveRes, sampleRes]) => {
          setSavedLiveJobs(liveRes.results);
          setJobs(sampleRes.results);
          setTotalEvaluated(liveRes.results.length + sampleRes.results.length);
          setSavedLiveCount(liveRes.saved_live_job_ids?.length ?? liveRes.results.length);
          setSavedSampleCount(sampleRes.saved_job_ids?.length ?? sampleRes.results.length);
          if (liveRes.official_portals) setOfficialPortals(liveRes.official_portals);
          setSearchMeta(null);
        })
        .catch((err) => {
          if (!isAbortError(err)) {
            setError(err instanceof Error ? err.message : 'Unable to load saved jobs right now.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
      return;
    }

    const params = new URLSearchParams({
      limit: '60',
      sort_by: sortBy,
    });
    if (filters.role) params.set('role', filters.role);
    if (filters.specialty) params.set('specialty', filters.specialty);
    if (filters.country) params.set('country_iso', filters.country);
    if (filters.city) params.set('city_region', filters.city);
    if (filters.facility && mode === 'sample') params.set('facility_type', filters.facility);
    if (filters.experience) params.set('experience_level', filters.experience);
    if (filters.salary) params.set('salary_band', filters.salary);
    if (filters.employment) params.set('employment_type', filters.employment);
    if (filters.eligibility) params.set('eligibility_status', filters.eligibility);
    if (filters.visa === 'yes') params.set('visa_sponsorship', mode === 'live' ? 'confirmed' : 'true');
    if (filters.visa === 'no') params.set('visa_sponsorship', mode === 'live' ? 'not_confirmed' : 'false');
    if (debouncedSearch) params.set('search', debouncedSearch);

    if (mode === 'live') {
      apiRequest<{
        total_active_live: number;
        total_evaluated: number;
        saved_live_job_ids?: number[];
        candidate_profession?: string;
        personalized_recommendations_available?: boolean;
        scope_notice?: string | null;
        search_meta?: SearchMeta;
        browse_specialties?: BrowseSpecialty[];
        sources?: LiveSourceStatus[];
        stale_warning?: string | null;
        official_portals?: OfficialPortal[];
        results: MatchedJob[];
      }>(`/live-jobs?${params.toString()}`, { signal: controller.signal })
        .then((res) => {
          setJobs(res.results);
          setTotalEvaluated(res.total_evaluated);
          setTotalActiveLive(res.total_active_live);
          setSearchMeta(res.search_meta || null);
          setLiveBrowseSpecialties(res.browse_specialties || []);
          setLiveSources(res.sources || []);
          setStaleWarning(res.stale_warning || null);
          if (res.candidate_profession) setCandidateProfession(res.candidate_profession);
          if (res.personalized_recommendations_available !== undefined) {
            setPersonalizedAvailable(res.personalized_recommendations_available);
          }
          setScopeNotice(res.scope_notice || null);
          if (res.official_portals) setOfficialPortals(res.official_portals);
          if (res.saved_live_job_ids) setSavedLiveCount(res.saved_live_job_ids.length);
        })
        .catch((err) => {
          if (!isAbortError(err)) {
            setError(err instanceof Error ? err.message : 'Unable to load live healthcare jobs right now.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
      return;
    }

    params.set('include_flagged', 'false');
    apiRequest<{
      total_evaluated: number;
      saved_job_ids?: number[];
      candidate_profession?: string;
      personalized_recommendations_available?: boolean;
      scope_notice?: string | null;
      search_meta?: SearchMeta;
      results: MatchedJob[];
    }>(`/jobs/matched?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        setJobs(res.results);
        setTotalEvaluated(res.total_evaluated);
        setSearchMeta(res.search_meta || null);
        if (res.candidate_profession) setCandidateProfession(res.candidate_profession);
        if (res.personalized_recommendations_available !== undefined) {
          setPersonalizedAvailable(res.personalized_recommendations_available);
        }
        setScopeNotice(res.scope_notice || null);
        if (res.saved_job_ids) setSavedSampleCount(res.saved_job_ids.length);
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load healthcare jobs right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, [mode, filters, sortBy, debouncedSearch]);

  useEffect(() => {
    loadJobs();
    return () => abortRef.current?.abort();
  }, [loadJobs]);

  const resetAllFilters = () => {
    const base = mode === 'live' ? DEFAULT_LIVE_FILTERS : DEFAULT_FILTERS;
    setSearchQuery('');
    setDebouncedSearch('');
    setFilters(base);
    setDraftFilters(base);
    setSortBy('recommended');
    setDesktopFiltersOpen(false);
    setFilterSheetOpen(false);
    setSearchParams(mode === 'live' ? {} : { mode }, { replace: true });
  };

  const removeRestrictiveFiltersOnly = () => {
    const base = mode === 'live' ? DEFAULT_LIVE_FILTERS : DEFAULT_FILTERS;
    setFilters(base);
    setDraftFilters(base);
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
    const base = mode === 'live' ? DEFAULT_LIVE_FILTERS : DEFAULT_FILTERS;
    setDraftFilters(base);
    setFilters(base);
  };

  const handleAnalyzePasted = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasteLoading(true);
    setPasteError(null);
    setPasteResult(null);
    try {
      const res = await apiRequest<PastedAnalysisResult>('/live-jobs/analyze-pasted', {
        method: 'POST',
        body: JSON.stringify({
          title: pasteTitle,
          employer_name: pasteEmployer,
          country_iso: pasteCountry,
          role: pasteRole || undefined,
          description: pasteDesc,
        }),
      });
      setPasteResult(res);
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : 'Unable to analyze pasted job description.');
    } finally {
      setPasteLoading(false);
    }
  };

  const toggleSaveJob = async (job: MatchedJob) => {
    const isLiveItem = Boolean(job.is_live || job.live_job_id);
    const idVal = isLiveItem ? job.live_job_id || job.job_id : job.job_id;
    const saveEndpoint = isLiveItem ? `/live-jobs/${idVal}/save` : `/jobs/${idVal}/save`;

    try {
      if (job.is_saved) {
        await apiRequest(saveEndpoint, { method: 'DELETE' });
        if (isLiveItem) {
          setSavedLiveJobs((prev) => prev.filter((j) => (j.live_job_id || j.job_id) !== idVal));
          setJobs((prev) => prev.map((j) => ((j.live_job_id || j.job_id) === idVal ? { ...j, is_saved: false } : j)));
          setSavedLiveCount((c) => Math.max(0, c - 1));
        } else {
          if (mode === 'saved') {
            setJobs((prev) => prev.filter((j) => j.job_id !== idVal));
          } else {
            setJobs((prev) => prev.map((j) => (j.job_id === idVal ? { ...j, is_saved: false } : j)));
          }
          setSavedSampleCount((c) => Math.max(0, c - 1));
        }
      } else {
        await apiRequest(saveEndpoint, { method: 'POST' });
        if (isLiveItem) {
          setJobs((prev) => prev.map((j) => ((j.live_job_id || j.job_id) === idVal ? { ...j, is_saved: true } : j)));
          setSavedLiveCount((c) => c + 1);
        } else {
          setJobs((prev) => prev.map((j) => (j.job_id === idVal ? { ...j, is_saved: true } : j)));
          setSavedSampleCount((c) => c + 1);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved job.');
    }
  };

  const defaultRoleVal = mode === 'live' ? '' : 'Registered Nurse';

  const activeFilterCount = useMemo(
    () =>
      [
        filters.role !== defaultRoleVal ? filters.role : '',
        filters.specialty,
        filters.country,
        filters.city,
        mode === 'sample' ? filters.facility : '',
        filters.experience,
        filters.salary,
        filters.employment,
        filters.eligibility,
        filters.visa,
      ].filter(Boolean).length,
    [filters, defaultRoleVal, mode]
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
    if (filters.role && filters.role !== defaultRoleVal) {
      chips.push({
        key: 'role',
        label: `Role: ${filters.role}`,
        onRemove: () => setFilters((f) => ({ ...f, role: defaultRoleVal, specialty: '' })),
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
    if (filters.facility && mode === 'sample') {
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
        label: filters.visa === 'yes' ? 'Visa Sponsorship Confirmed' : 'Visa Not Confirmed',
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
    return chips;
  }, [debouncedSearch, filters, defaultRoleVal, mode]);

  const browseCategories = useMemo(() => {
    if (mode === 'live') {
      return liveBrowseSpecialties.filter((c) => c.count > 0);
    }
    return (options?.specialties_with_counts || []).filter((c) => c.count > 0);
  }, [mode, liveBrowseSpecialties, options]);
  const displayedCategories = showAllSpecialties ? browseCategories : browseCategories.slice(0, 5);

  const selectedRoleInfo = options?.roles.find((r) => r.value === filters.role);
  const isUnsupportedRole =
    mode === 'sample'
      ? (selectedRoleInfo ? !selectedRoleInfo.supported : filters.role !== 'Registered Nurse') ||
        Boolean(searchMeta?.unsupported_role_detected)
      : Boolean(searchMeta?.unsupported_role_detected) ||
        (Boolean(filters.role) && filters.role !== 'Registered Nurse' && jobs.length === 0);
  const unsupportedRoleName = searchMeta?.unsupported_role_detected || filters.role;
  const totalSavedCount = savedLiveCount + savedSampleCount;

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
            {mode === 'live' && <option value="">All Available Roles</option>}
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
        description="Search verified live hospital adverts, compare sample training datasets, or paste any external job post for an instant licensing & profile match check."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPasteModalOpen(true)}>
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              Analyze Pasted Job
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPortalsModalOpen(true)}>
              <Globe2 className="h-4 w-4" aria-hidden="true" />
              Official Portals
            </Button>
          </div>
        }
      />

      {/* Clearly Separated Dataset Switcher: Live Jobs | Sample Jobs | Saved Jobs */}
      <div
        role="tablist"
        aria-label="Job discovery source"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'live'}
          onClick={() => switchMode('live')}
          className={`flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
            mode === 'live'
              ? 'bg-[#0a1f3d] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Radio className="h-4 w-4 text-teal-400" aria-hidden="true" />
          Live Jobs {totalActiveLive > 0 ? `(${totalActiveLive})` : ''}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'sample'}
          onClick={() => switchMode('sample')}
          className={`flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
            mode === 'sample'
              ? 'bg-[#0a1f3d] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Sample Jobs
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'saved'}
          onClick={() => switchMode('saved')}
          className={`flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
            mode === 'saved'
              ? 'bg-[#0a1f3d] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
          Saved Jobs ({totalSavedCount})
        </button>
      </div>

      {/* Live Source Attribution / Sample Dataset Clarity Banner */}
      {mode === 'live' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-xs text-teal-950">
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
            {liveSources.some((s) => s.active_count > 0) ? (
              <span>
                Connected:{' '}
                <strong>
                  {liveSources
                    .filter((s) => s.active_count > 0)
                    .map((s) => s.attribution_text || s.display_name)
                    .join(', ')}
                </strong>
                {(() => {
                  const latest = liveSources.find((s) => s.last_success_at)?.last_success_at;
                  return latest ? ` • Recently Updated (${new Date(latest).toLocaleString()})` : '';
                })()}
              </span>
            ) : (
              <span>
                No cached external feed entries loaded right now — browse{' '}
                <button type="button" onClick={() => setPortalsModalOpen(true)} className="font-semibold underline cursor-pointer">
                  Official Job Portals
                </button>{' '}
                or{' '}
                <button type="button" onClick={() => setPasteModalOpen(true)} className="font-semibold underline cursor-pointer">
                  Analyze a Pasted Vacancy
                </button>
                .
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPortalsModalOpen(true)}
            className="text-xs font-semibold text-teal-900 hover:underline cursor-pointer"
          >
            View Official Portals
          </button>
        </div>
      )}

      {mode === 'live' && staleWarning && (
        <Alert tone="warning" title="Live Feed Availability Notice">
          {staleWarning} Previously updated vacancies remain shown below without marking them closed.
        </Alert>
      )}

      {mode === 'sample' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
          <span>
            Showing <strong>clearly labeled sample vacancies</strong> across UK, Germany, and UAE for training walkthroughs and reproducible AI evaluation.
          </span>
          <button
            type="button"
            onClick={() => switchMode('live')}
            className="font-semibold text-teal-800 hover:underline cursor-pointer"
          >
            Switch to Live Jobs
          </button>
        </div>
      )}

      {/* Simplified Search-First Toolbar (for Live and Sample modes) */}
      {mode !== 'saved' && (
      <Card className="space-y-3 overflow-visible">
        <search>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <JobSearchCombobox
              suggestionsEndpoint={mode === 'live' ? '/live-jobs/suggestions' : '/jobs/search-suggestions'}
              placeholder={
                personalizedAvailable
                  ? 'Search ICU, ER, Paediatric, Germany, NHS hospital, or skill...'
                  : 'Search available jobs, employers, locations, or roles...'
              }
              value={searchQuery}
              onChange={setSearchQuery}
              onCommitSearch={(nextQ) => setDebouncedSearch(nextQ)}
              onSelectSpecialty={(sp) => {
                setFilters((f) => ({ ...f, role: mode === 'sample' ? 'Registered Nurse' : '', specialty: sp }));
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
              active: filters.country === '',
              onClick: () => setFilters((f) => ({ ...f, country: '', city: '' })),
            },
            ...COUNTRY_SHORTCUTS.map((c) => ({
              label: c.label,
              active: filters.country === c.iso,
              onClick: () =>
                setFilters((f) => ({ ...f, country: f.country === c.iso ? '' : c.iso, city: '' })),
            })),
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
                onClick={() => setFilters((f) => ({ ...f, role: defaultRoleVal, specialty: '' }))}
                aria-pressed={filters.specialty === ''}
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                  filters.specialty === ''
                    ? 'border-[#0a1f3d] bg-[#0a1f3d] text-white'
                    : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-teal-300 hover:bg-teal-50'
                }`}
              >
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{mode === 'live' ? 'All Live Roles' : 'All Nurse Roles'}</p>
                  <p
                    className={`text-[11px] tabular-nums ${
                      filters.specialty === '' ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {mode === 'live' ? totalActiveLive : options?.total_open_jobs ?? 0} open
                  </p>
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
                        role: defaultRoleVal,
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
      )}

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
            {mode === 'saved'
              ? `Saved Jobs: ${savedLiveJobs.length} Live Vacancy${savedLiveJobs.length === 1 ? '' : 's'} & ${jobs.length} Sample Vacancy${jobs.length === 1 ? '' : 's'}`
              : `Showing ${jobs.length} of ${totalEvaluated} matching ${mode === 'live' ? 'live' : 'sample'} role${totalEvaluated === 1 ? '' : 's'}.`}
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

      {!personalizedAvailable && (
        <Alert tone="info" title={`General Job Discovery (${candidateProfession})`}>
          {scopeNotice ||
            'Our personalised healthcare career planning currently supports Registered Nurses. You can still explore available job opportunities below.'}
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
      ) : mode === 'saved' ? (
        savedLiveJobs.length === 0 && jobs.length === 0 ? (
          <Card className="space-y-4 p-6 sm:p-8 text-center">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">No saved jobs yet</h2>
            <p className="text-sm text-slate-600">
              Tap Save on any Live Job or Sample Job card to compare pay, licensing needs, and locations side by side.
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="primary" size="sm" onClick={() => switchMode('live')}>
                Browse Live Jobs
              </Button>
              <Button variant="outline" size="sm" onClick={() => switchMode('sample')}>
                Browse Sample Jobs
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-6">
            {savedLiveJobs.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-[#0a1f3d]">
                  Saved Live Vacancies ({savedLiveJobs.length})
                </h2>
                <div className="cb-responsive-grid">
                  <div className="cb-grid-cards grid gap-4">
                    {savedLiveJobs.map((job) => {
                      const elig = formatEligibilityStatus(job.eligibility_status);
                      const detailUrl = `/candidate/live-jobs/${job.live_job_id || job.job_id}`;
                      return (
                        <article key={`live-${job.live_job_id || job.job_id}`} className="h-full">
                          <Card className="h-full flex flex-col justify-between gap-4 hover:border-teal-300 transition-colors">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone="teal">Live Job</Badge>
                                {job.attribution_text && <Badge tone="slate">{job.attribution_text}</Badge>}
                              </div>
                              <Link to={detailUrl} className="block text-base font-semibold leading-snug text-[#0a1f3d] hover:text-teal-700">
                                {job.title}
                              </Link>
                              <p className="text-xs text-slate-600">
                                {job.organization_name} • {job.city_region || formatCountryName(job.country_iso)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {job.eligibility_status !== 'ASSESSMENT_UNAVAILABLE' && personalizedAvailable && (
                                  <Badge tone="teal">{formatPct(job.semantic_score)} Job Match</Badge>
                                )}
                                <Badge tone={elig.tone}>{elig.label}</Badge>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                              <Button variant="ghost" size="sm" onClick={() => toggleSaveJob({ ...job, is_live: true, is_saved: true })}>
                                <BookmarkCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                                Saved
                              </Button>
                              <Link to={detailUrl}>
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
              </section>
            )}

            {jobs.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                  Saved Sample Vacancies ({jobs.length})
                </h2>
                <div className="cb-responsive-grid">
                  <div className="cb-grid-cards grid gap-4">
                    {jobs.map((job) => {
                      const elig = formatEligibilityStatus(job.eligibility_status);
                      return (
                        <article key={`sample-${job.job_id}`} className="h-full">
                          <Card className="h-full flex flex-col justify-between gap-4 hover:border-teal-300 transition-colors">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone="slate">Sample vacancy</Badge>
                              </div>
                              <Link to={`/candidate/jobs/${job.job_id}`} className="block text-base font-semibold leading-snug text-[#0a1f3d] hover:text-teal-700">
                                {cleanJobTitle(job.display_title || job.title)}
                              </Link>
                              <p className="text-xs text-slate-600">
                                {cleanOrganizationName(job.organization_name)} • {job.city_region || formatJurisdictionLabel(job.jurisdiction_code, job.country_name)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {job.eligibility_status !== 'ASSESSMENT_UNAVAILABLE' && personalizedAvailable && (
                                  <Badge tone="teal">{formatPct(job.semantic_score)} Job Match</Badge>
                                )}
                                <Badge tone={elig.tone}>{elig.label}</Badge>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                              <Button variant="ghost" size="sm" onClick={() => toggleSaveJob({ ...job, is_saved: true })}>
                                <BookmarkCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                                Saved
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
              </section>
            )}
          </div>
        )
      ) : jobs.length === 0 ? (
        <Card className="space-y-4 p-6 sm:p-8 text-center">
          <div className="mx-auto max-w-lg space-y-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              {isUnsupportedRole
                ? `${unsupportedRoleName} vacancies are outside current validated scope`
                : mode === 'live' && totalActiveLive === 0
                ? 'No live vacancies synced from configured feeds right now'
                : 'No exact jobs matched your search'}
            </h2>
            <p className="text-sm text-slate-600">
              {isUnsupportedRole
                ? 'Personalised nursing licensing validation currently covers Registered Nurses across the UK, Germany, and the UAE.'
                : mode === 'live' && totalActiveLive === 0
                ? 'Live Jobs never hides missing feeds by mixing in synthetic listings. Use Official Portals below, paste a real job post to analyze, or switch to Sample Jobs for demo exploration.'
                : debouncedSearch
                ? `We could not find open positions matching "${debouncedSearch}" with your active filters.`
                : 'No positions matched that combination of filters.'}
            </p>
          </div>

          {mode === 'live' && totalActiveLive === 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setPortalsModalOpen(true)}>
                <Globe2 className="h-4 w-4" aria-hidden="true" />
                Open Official Job Portals
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPasteModalOpen(true)}>
                <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                Analyze Pasted Job
              </Button>
              <Button variant="ghost" size="sm" onClick={() => switchMode('sample')}>
                Explore Sample Jobs
              </Button>
            </div>
          )}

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
              const isLiveCard = Boolean(job.is_live || mode === 'live');
              const cleanTitle = isLiveCard ? job.title : cleanJobTitle(job.display_title || job.title);
              const cleanOrg = isLiveCard ? job.organization_name : cleanOrganizationName(job.organization_name);
              const locationText =
                job.city_region || formatJurisdictionLabel(job.jurisdiction_code, job.country_name);
              const detailRoute = isLiveCard
                ? `/candidate/live-jobs/${job.live_job_id || job.job_id}`
                : `/candidate/jobs/${job.job_id}`;
              const payLabel = isLiveCard
                ? job.salary_display || 'Salary Not Provided'
                : job.salary_range || '';
              const expDisplay = isLiveCard
                ? job.declared_min_experience_years !== null && job.declared_min_experience_years !== undefined
                  ? `${job.declared_min_experience_years}+ yrs exp`
                  : 'Exp not specified'
                : job.min_experience_years && job.min_experience_years > 0
                ? `${job.min_experience_years}+ yrs exp`
                : 'Entry-friendly';

              return (
                <article key={`${isLiveCard ? 'live' : 'sample'}-${job.live_job_id || job.job_id}`} className="h-full">
                  <Card className="h-full flex flex-col justify-between gap-4 hover:border-teal-300 transition-colors">
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isLiveCard ? (
                            <>
                              <Badge tone="teal">Live Job</Badge>
                              {job.attribution_text && <Badge tone="slate">{job.attribution_text}</Badge>}
                              {job.has_applied_externally && <Badge tone="navy">Self-Logged</Badge>}
                            </>
                          ) : (
                            <>
                              {job.is_synthetic && <Badge tone="slate">Sample vacancy</Badge>}
                              {job.has_applied && <Badge tone="navy">Applied</Badge>}
                            </>
                          )}
                        </div>
                        <Link
                          to={detailRoute}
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
                        {payLabel && (
                          <span>
                            <strong className="text-slate-900">Pay:</strong> {payLabel}
                            {job.salary_is_provider_estimated ? ' (Est.)' : ''}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {expDisplay}
                        </span>
                        {isLiveCard && job.visa_sponsorship_label && (
                          <span className="text-slate-600">{job.visa_sponsorship_label}</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {job.eligibility_status !== 'ASSESSMENT_UNAVAILABLE' && personalizedAvailable && (
                          <Badge tone="teal">{formatPct(job.semantic_score)} Job Match</Badge>
                        )}
                        <Badge tone={elig.tone}>{elig.label}</Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSaveJob({ ...job, is_live: isLiveCard })}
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

                      <div className="flex items-center gap-1.5">
                        {isLiveCard && job.apply_url && (
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Apply on Site
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                        <Link to={detailRoute}>
                          <Button variant="primary" size="sm">
                            View Job
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </Card>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Official External Job Portals Dialog (Zero Cost Forever) */}
      <ModalDialog
        open={portalsModalOpen}
        onClose={() => setPortalsModalOpen(false)}
        title="Official Healthcare Career Portals"
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            Browse verified government and hospital recruitment sites directly, or copy any vacancy description into{' '}
            <strong>Analyze Pasted Job</strong> for a local CareBridge AI match and licensing assessment.
          </p>
          <div className="space-y-2.5">
            {officialPortals.map((portal) => (
              <div key={portal.id} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0a1f3d]">{portal.name}</p>
                  <Badge tone="teal">{portal.country_name}</Badge>
                </div>
                <p className="text-xs text-slate-600">{portal.description}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500">{portal.access_type}</span>
                  <a
                    href={portal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                  >
                    Open Portal <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ModalDialog>

      {/* Zero-Cost Analyze Any Pasted Real Job Description Modal */}
      <ModalDialog
        open={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        title="Analyze Any Real Job Description"
      >
        <form onSubmit={handleAnalyzePasted} className="space-y-3">
          <p className="text-xs text-slate-600">
            Paste a vacancy from NHS Jobs, BA Jobsuche, Mediclinic, Cleveland Clinic Abu Dhabi, or any hospital portal to run a zero-cost local AI match and check statutory licensing gaps against your profile.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="paste-title" className="mb-1 block text-xs font-semibold text-slate-700">
                Job Title
              </label>
              <input
                id="paste-title"
                required
                minLength={3}
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="e.g. Band 5 Registered Nurse — ICU"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="paste-country" className="mb-1 block text-xs font-semibold text-slate-700">
                Target Country
              </label>
              <select
                id="paste-country"
                value={pasteCountry}
                onChange={(e) => setPasteCountry(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="UK">United Kingdom</option>
                <option value="DE">Germany</option>
                <option value="AE">United Arab Emirates</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="paste-employer" className="mb-1 block text-xs font-semibold text-slate-700">
                Employer / Hospital (optional)
              </label>
              <input
                id="paste-employer"
                value={pasteEmployer}
                onChange={(e) => setPasteEmployer(e.target.value)}
                placeholder="e.g. Oxford University Hospitals NHS"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="paste-role" className="mb-1 block text-xs font-semibold text-slate-700">
                Role (optional auto-detect)
              </label>
              <select
                id="paste-role"
                value={pasteRole}
                onChange={(e) => setPasteRole(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Auto-detect from title</option>
                <option value="Registered Nurse">Registered Nurse</option>
                <option value="Doctor">Doctor</option>
                <option value="Pharmacist">Pharmacist</option>
                <option value="Physiotherapist">Physiotherapist</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="paste-desc" className="mb-1 block text-xs font-semibold text-slate-700">
              Full Vacancy Description
            </label>
            <textarea
              id="paste-desc"
              required
              minLength={20}
              rows={4}
              value={pasteDesc}
              onChange={(e) => setPasteDesc(e.target.value)}
              placeholder="Paste clinical requirements, specialty, shift details, language expectations, and visa or salary info..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {pasteError && <Alert tone="danger">{pasteError}</Alert>}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPasteModalOpen(false)}>
              Close
            </Button>
            <Button type="submit" variant="primary" disabled={pasteLoading}>
              {pasteLoading ? 'Analyzing...' : 'Analyze Fit & Eligibility'}
            </Button>
          </div>
        </form>

        {pasteResult && (
          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {pasteResult.eligibility_status !== 'ASSESSMENT_UNAVAILABLE' && (
                <Badge tone="teal">{formatPct(pasteResult.semantic_score)} Job Match</Badge>
              )}
              <Badge tone={formatEligibilityStatus(pasteResult.eligibility_status).tone}>
                {formatEligibilityStatus(pasteResult.eligibility_status).label}
              </Badge>
              <Badge tone="slate">{pasteResult.visa_sponsorship_label}</Badge>
            </div>

            <div className="rounded-xl bg-slate-50 p-3 space-y-1.5">
              <p className="font-semibold text-[#0a1f3d]">
                {pasteResult.title} • {pasteResult.organization_name} ({pasteResult.country_name})
              </p>
              <p className="text-slate-700">
                <strong>Pay extracted:</strong> {pasteResult.salary_display} •{' '}
                <strong>Role:</strong> {pasteResult.healthcare_role}
              </p>
              {pasteResult.extracted_skills.length > 0 && (
                <p className="text-slate-700">
                  <strong>Detected clinical skills:</strong> {pasteResult.extracted_skills.join(', ')}
                </p>
              )}
            </div>

            {pasteResult.missing_requirements.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-amber-800">What You Still Need (Licensing / Profile Gaps)</p>
                <ul className="space-y-1 text-slate-700">
                  {pasteResult.missing_requirements.map((req, idx) => (
                    <li key={idx} className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5">
                      {formatRequirementLabel(req)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-[11px] text-slate-500">{pasteResult.analysis_disclaimer}</p>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
