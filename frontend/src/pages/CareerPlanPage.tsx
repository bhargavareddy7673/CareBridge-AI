import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Compass,
  Cpu,
  ExternalLink,
  GitBranch,
  Info,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import {
  Alert,
  Badge,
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
  formatAuthorityName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  formatPathwayExplanation,
  formatPathwayName,
  formatPathwayTag,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatCurrency, formatPct } from '@/lib/utils';

type CareerSection = 'checklist' | 'compare' | 'simulator' | 'skills' | 'graph';

interface EligibilityRow {
  country_code: string;
  jurisdiction_code: string;
  eligibility_status: string;
  met_requirements: Array<{ code: string; label: string }>;
  missing_requirements: Array<{ code: string; label: string }>;
  unknown_requirements: Array<{ code: string; label: string }>;
  completed_codes: string[];
}

interface BaselineResponse {
  assessment_supported?: boolean;
  scope_message?: string;
  profile: {
    display_name: string;
    profession: string;
    specialization: string;
    years_experience: number | null;
    budget_usd: number;
    available_weeks: number;
    skills: string[];
    language_proficiency: Record<string, string | number | null>;
    is_synthetic: boolean;
  };
  eligibility_matrix: EligibilityRow[];
}

interface PathwayStep {
  step_order: number;
  code: string;
  title: string;
  category?: string;
  status: string;
  is_completed: boolean;
  official_fee_display: string;
  estimated_cost_usd: number | null;
  estimated_weeks: number | null;
  source_url: string;
  uncertainty_notes: string;
}

interface PathwayOption {
  route_name: string;
  jurisdiction_code: string;
  pending_steps_count: number;
  completed_steps_count: number;
  known_estimated_cost_usd: number;
  has_unknown_costs: boolean;
  unknown_cost_steps: string[];
  known_estimated_weeks: number;
  has_unknown_durations: boolean;
  within_budget: boolean;
  budget_shortfall_usd: number | null;
  within_time: boolean;
  time_shortfall_weeks: number | null;
  feasible: boolean;
  is_pareto_optimal: boolean;
  recommendation_tags: string[];
  explanation: string;
  steps: PathwayStep[];
}

interface OptimizerResponse {
  jurisdiction_code: string;
  target_milestone: string;
  feasible_any: boolean;
  infeasibility_reason: string | null;
  recommended_lowest_cost: string;
  recommended_shortest_time: string;
  recommended_balanced: string;
  pathways: PathwayOption[];
  transparency_note: string;
}

interface SkillGapsResponse {
  target_country_code: string;
  jurisdiction_code: string;
  jobs_analyzed: number;
  matched_in_demand_skills: Array<{ skill: string; vacancy_demand_count: number }>;
  missing_in_demand_skills: Array<{ skill: string; vacancy_demand_count: number }>;
}

interface GraphNode {
  code: string;
  title: string;
  description: string;
  profession: string;
  jurisdiction_code: string;
  authority_name: string;
  official_fee_display: string;
  estimated_cost_usd: number | null;
  estimated_weeks: number | null;
  status: string;
  source_url: string;
  review_date: string;
  uncertainty_notes: string;
  x: number;
  y: number;
}

interface GraphEdge {
  source: string;
  target: string;
  relation: string;
}

interface GraphResponse {
  node_count: number;
  verified_count: number;
  conditional_count: number;
  unknown_count: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface TwinSnapshot {
  eligibility: {
    eligibility_status: string;
    met_requirements: Array<{ code: string; label: string }>;
    missing_requirements: Array<{ code: string; label: string }>;
    unknown_requirements: Array<{ code: string; label: string }>;
  };
  pathway_summary: {
    best_known_cost_usd: number | null;
    best_known_weeks: number | null;
    feasible_any: boolean;
    pathways?: Array<{
      steps: Array<{ step_order: number; code: string; title: string; is_completed: boolean }>;
    }>;
  };
  job_summary: {
    eligible_count: number;
    top_matches: Array<{
      job_id: number;
      title: string;
      display_title?: string;
      semantic_score: number;
      eligibility_status: string;
    }>;
  };
}

interface SimulationResult {
  is_simulation: boolean;
  target_country_code: string;
  target_jurisdiction_code: string;
  before: TwinSnapshot;
  after: TwinSnapshot;
  delta: {
    eligibility_before: string;
    eligibility_after: string;
    newly_satisfied_codes: string[];
    remaining_gaps_count: number;
    eligible_jobs_delta: number;
    pathway_cost_delta_usd: number;
    pathway_weeks_delta: number;
    feasibility_before: boolean;
    feasibility_after: boolean;
  };
}

interface SavedScenario {
  id: number;
  name: string;
  target_country_code: string;
  target_jurisdiction_code: string;
  delta: SimulationResult['delta'];
}

const DESTINATIONS = [
  { country: 'UK' as const, jurisdiction: 'UK-NMC', label: 'United Kingdom' },
  { country: 'DE' as const, jurisdiction: 'DE-FED', label: 'Germany' },
  { country: 'AE' as const, jurisdiction: 'AE-DHA', label: 'Dubai, UAE' },
  { country: 'AE' as const, jurisdiction: 'AE-DOH', label: 'Abu Dhabi, UAE' },
  { country: 'AE' as const, jurisdiction: 'AE-MOHAP', label: 'Northern Emirates' },
  { country: 'AE' as const, jurisdiction: 'AE-SHA', label: 'Sharjah, UAE' },
];

export function CareerPlanPage({
  defaultSection = 'checklist',
}: {
  defaultSection?: CareerSection;
}) {
  const [searchParams] = useSearchParams();
  const initialCountry = (searchParams.get('country') as 'UK' | 'DE' | 'AE') || 'UK';
  const initialJur =
    searchParams.get('jurisdiction') ||
    DESTINATIONS.find((d) => d.country === initialCountry)?.jurisdiction ||
    'UK-NMC';
  const initialSec = (searchParams.get('section') as CareerSection) || defaultSection;

  const [country, setCountry] = useState<'UK' | 'DE' | 'AE'>(initialCountry);
  const [jurisdiction, setJurisdiction] = useState<string>(initialJur);
  const [activeSection, setActiveSection] = useState<CareerSection>(initialSec);

  const [baseline, setBaseline] = useState<BaselineResponse | null>(null);
  const [budget, setBudget] = useState<number>(2500);
  const [weeks, setWeeks] = useState<number>(30);
  const [optimizer, setOptimizer] = useState<OptimizerResponse | null>(null);
  const [skillGaps, setSkillGaps] = useState<SkillGapsResponse | null>(null);
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [selectedGraphNode, setSelectedGraphNode] = useState<GraphNode | null>(null);

  // Career Digital Twin ("Explore My Future Career") state
  const [addYears, setAddYears] = useState(0);
  const [englishMode, setEnglishMode] = useState<'keep' | 'ielts7' | 'oetB' | 'custom_ielts'>('keep');
  const [ieltsOverall, setIeltsOverall] = useState('7.0');
  const [ieltsListening, setIeltsListening] = useState('7.0');
  const [ieltsReading, setIeltsReading] = useState('7.0');
  const [ieltsWriting, setIeltsWriting] = useState('6.5');
  const [ieltsSpeaking, setIeltsSpeaking] = useState('7.0');
  const [germanLevel, setGermanLevel] = useState('none');
  const [passExams, setPassExams] = useState<string[]>([]);
  const [obtainRegs, setObtainRegs] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [scenarioName, setScenarioName] = useState('');
  const [runningSim, setRunningSim] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updatingPlan, setUpdatingPlan] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDestinationData = useCallback(
    async (cCode: 'UK' | 'DE' | 'AE', jCode: string, bUsd: number, wAvail: number, signal?: AbortSignal) => {
      setUpdatingPlan(true);
      setError(null);
      try {
        const [optRes, gapsRes] = await Promise.all([
          apiRequest<OptimizerResponse>('/innovation/pathway-optimizer', {
            method: 'POST',
            signal,
            body: JSON.stringify({
              target_country_code: cCode,
              target_jurisdiction_code: jCode,
              budget_usd: bUsd,
              available_weeks: wAvail,
            }),
          }),
          apiRequest<SkillGapsResponse>(
            `/innovation/skill-gaps?target_country_code=${cCode}&target_jurisdiction_code=${jCode}`,
            { signal }
          ),
        ]);
        setOptimizer(optRes);
        setSkillGaps(gapsRes);
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to update your career plan right now.');
        }
      } finally {
        if (!signal?.aborted) setUpdatingPlan(false);
      }
    },
    []
  );

  // Initial load: baseline + saved scenarios + destination checklist/optimizer
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      apiRequest<BaselineResponse>('/innovation/digital-twin/baseline', { signal: controller.signal }),
      apiRequest<SavedScenario[]>('/innovation/digital-twin/scenarios', { signal: controller.signal }),
    ])
      .then(([base, sc]) => {
        setBaseline(base);
        setScenarios(sc);
        const startBudget = base.profile.budget_usd || 2500;
        const startWeeks = base.profile.available_weeks || 30;
        setBudget(startBudget);
        setWeeks(startWeeks);
        if (base.assessment_supported === false || !base.eligibility_matrix?.length) {
          return Promise.resolve<[void, void]>([undefined, undefined]);
        }
        return Promise.all([
          loadDestinationData(initialCountry, initialJur, startBudget, startWeeks, controller.signal),
          apiRequest<SimulationResult>('/innovation/digital-twin/simulate', {
            method: 'POST',
            signal: controller.signal,
            body: JSON.stringify({
              target_country_code: initialCountry,
              target_jurisdiction_code: initialJur,
              budget_usd: startBudget,
              available_weeks: startWeeks,
            }),
          }).then(setSimResult),
        ]);
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load Career Plan right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [initialCountry, initialJur, loadDestinationData]);

  // Lazy-load the visual licensing graph only when user selects the Visual Map tab
  useEffect(() => {
    if (activeSection !== 'graph') return;
    const controller = new AbortController();
    apiRequest<GraphResponse>(`/innovation/knowledge-graph?country_code=${country}`, {
      signal: controller.signal,
    })
      .then((g) => {
        setGraph(g);
        setSelectedGraphNode(g.nodes[0] || null);
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load licensing diagram.');
        }
      });
    return () => controller.abort();
  }, [activeSection, country]);

  const handleSelectDestination = (dest: (typeof DESTINATIONS)[number]) => {
    setCountry(dest.country);
    setJurisdiction(dest.jurisdiction);
    setStatusMsg(null);
    void loadDestinationData(dest.country, dest.jurisdiction, budget, weeks);
    void runSimulation(dest.country, dest.jurisdiction);
  };

  const buildSimulationPayload = (cCode = country, jCode = jurisdiction) => {
    const langOverride: Record<string, unknown> = {};
    if (englishMode === 'ielts7') {
      langOverride.IELTS_overall = 7.0;
      langOverride.IELTS_listening = 7.0;
      langOverride.IELTS_reading = 7.0;
      langOverride.IELTS_speaking = 7.0;
      langOverride.IELTS_writing = 6.5;
    } else if (englishMode === 'custom_ielts') {
      langOverride.IELTS_overall = Number(ieltsOverall) || 7.0;
      langOverride.IELTS_listening = Number(ieltsListening) || 7.0;
      langOverride.IELTS_reading = Number(ieltsReading) || 7.0;
      langOverride.IELTS_writing = Number(ieltsWriting) || 6.5;
      langOverride.IELTS_speaking = Number(ieltsSpeaking) || 7.0;
    } else if (englishMode === 'oetB') {
      langOverride.OET_grade = 'B';
      langOverride.OET_listening = 'B';
      langOverride.OET_reading = 'B';
      langOverride.OET_speaking = 'B';
      langOverride.OET_writing = 'C+';
    }
    if (germanLevel !== 'none') {
      langOverride.German_CEFR = germanLevel;
    }

    return {
      add_years_experience: addYears,
      language_override: Object.keys(langOverride).length > 0 ? langOverride : null,
      pass_exams: passExams,
      obtain_registrations: obtainRegs,
      budget_usd: budget,
      available_weeks: weeks,
      target_country_code: cCode,
      target_jurisdiction_code: jCode,
    };
  };

  const runSimulation = async (cCode = country, jCode = jurisdiction) => {
    setRunningSim(true);
    setError(null);
    try {
      const res = await apiRequest<SimulationResult>('/innovation/digital-twin/simulate', {
        method: 'POST',
        body: JSON.stringify(buildSimulationPayload(cCode, jCode)),
      });
      setSimResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to explore future scenario right now.');
    } finally {
      setRunningSim(false);
    }
  };

  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenarioName.trim()) return;
    try {
      const saved = await apiRequest<SavedScenario>('/innovation/digital-twin/scenarios', {
        method: 'POST',
        body: JSON.stringify({
          name: scenarioName.trim(),
          mutations: buildSimulationPayload(),
        }),
      });
      setScenarios((prev) => [saved, ...prev]);
      setScenarioName('');
      setStatusMsg(`Saved future scenario "${saved.name}". Your actual saved profile was not modified.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save scenario right now.');
    }
  };

  const handleDeleteScenario = async (id: number) => {
    try {
      await apiRequest(`/innovation/digital-twin/scenarios/${id}`, { method: 'DELETE' });
      setScenarios((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete scenario.');
    }
  };

  const handleResetSimulation = () => {
    setAddYears(0);
    setEnglishMode('keep');
    setGermanLevel('none');
    setPassExams([]);
    setObtainRegs([]);
    if (baseline) {
      setBudget(baseline.profile.budget_usd || 2500);
      setWeeks(baseline.profile.available_weeks || 30);
    }
    setStatusMsg('Reset simulation controls back to your current saved profile.');
    void apiRequest<SimulationResult>('/innovation/digital-twin/simulate', {
      method: 'POST',
      body: JSON.stringify({
        target_country_code: country,
        target_jurisdiction_code: jurisdiction,
        budget_usd: baseline?.profile.budget_usd || 2500,
        available_weeks: baseline?.profile.available_weeks || 30,
      }),
    }).then(setSimResult);
  };

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setList((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  if (loading || !baseline) return <LoadingState label="Building your personalized Career Plan..." />;

  const currentEligRow =
    baseline.eligibility_matrix.find((r) => r.jurisdiction_code === jurisdiction) ||
    baseline.eligibility_matrix[0];

  if (baseline.assessment_supported === false || !currentEligRow) {
    return (
      <div className="space-y-5 cb-fade-in">
        <PageIntro
          title="My Career Plan"
          description="Country licensing roadmaps and readiness plans currently support Registered Nurses."
          nextStep="You can browse open healthcare vacancies or update your resume and profession in My Profile."
          badge={baseline.profile.is_synthetic ? <Badge tone="amber">Sample Profile</Badge> : undefined}
        />

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              Detected Profession: {baseline.profile.profession}
            </h2>
            <Badge tone="slate">Career Roadmap Unavailable</Badge>
          </div>
          <p className="text-sm text-slate-700">
            {baseline.scope_message ||
              'Our personalised healthcare career planning currently supports Registered Nurses. You can still explore available job opportunities.'}
          </p>
          <p className="text-xs text-slate-600">
            No nursing qualifications or statutory nurse licensing simulations are applied to non-nursing or unconfirmed profiles. If you are a Registered Nurse, please upload a nursing resume or confirm your profession in My Profile.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link to="/candidate/jobs">
              <Button variant="secondary">Browse Available Jobs</Button>
            </Link>
            <Link to="/candidate/resume">
              <Button variant="outline">Review My Resume</Button>
            </Link>
            <Link to="/candidate/profile">
              <Button variant="outline">Update Profession in My Profile</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const eligInfo = formatEligibilityStatus(currentEligRow.eligibility_status);
  const primaryPathway = optimizer?.pathways[0] || null;

  // Determine whether Save Money, Save Time, and Balanced Plan actually differ meaningfully
  const uniqueRoutes = new Set(
    [
      optimizer?.recommended_lowest_cost,
      optimizer?.recommended_shortest_time,
      optimizer?.recommended_balanced,
    ].filter(Boolean)
  );
  const hasDistinctOptions = (optimizer?.pathways.length || 0) > 1 && uniqueRoutes.size > 0;
  const distinctCostsOrTimes =
    (optimizer?.pathways.length || 0) > 1 &&
    (new Set(optimizer?.pathways.map((p) => p.known_estimated_cost_usd)).size > 1 ||
      new Set(optimizer?.pathways.map((p) => p.known_estimated_weeks)).size > 1);
  const showThreeWayComparison = hasDistinctOptions && distinctCostsOrTimes;

  const maxX = graph ? Math.max(960, ...graph.nodes.map((n) => n.x + 210)) : 960;
  const maxY = graph ? Math.max(460, ...graph.nodes.map((n) => n.y + 110)) : 460;
  const graphNodeMap = new Map((graph?.nodes || []).map((n) => [n.code, n]));

  return (
    <div className="space-y-5 cb-fade-in">
      <PageIntro
        title="My Career Plan"
        description="See where you stand today, what requirements remain, estimated fees and timelines, and test future milestones for Registered Nurses."
        nextStep="Choose a destination below to inspect your checklist, compare options, or explore hypothetical upgrades."
        badge={baseline.profile.is_synthetic ? <Badge tone="amber">Sample Profile</Badge> : undefined}
      />

      {/* Destination Picker */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Select Target Destination (Registered Nurse Pathways)
          </p>
          <span className="text-xs text-slate-600">{formatAuthorityName(jurisdiction)}</span>
        </div>
        <HorizontalPillBar label="Target country destinations">
          {DESTINATIONS.map((dest) => {
            const active = jurisdiction === dest.jurisdiction;
            return (
              <button
                key={dest.jurisdiction}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectDestination(dest)}
                className={`inline-flex min-h-10 items-center rounded-full border px-4 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-[#0a1f3d] bg-[#0a1f3d] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300 hover:bg-teal-50'
                }`}
              >
                {dest.label}
              </button>
            );
          })}
        </HorizontalPillBar>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      {/* Readiness Summary Hero */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1.5">
          <p className="text-xs font-semibold uppercase text-slate-500">Current Readiness</p>
          <div className="pt-0.5">
            <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
          </div>
          <p className="text-xs text-slate-600">{eligInfo.summary}</p>
        </Card>

        <Card className="space-y-1">
          <p className="text-xs font-semibold uppercase text-slate-500">Requirements Status</p>
          <p className="text-xl font-bold text-[#0a1f3d] tabular-nums">
            {currentEligRow.met_requirements.length} done • {currentEligRow.missing_requirements.length} left
          </p>
          <p className="text-xs text-slate-600">
            {currentEligRow.unknown_requirements.length > 0
              ? `${currentEligRow.unknown_requirements.length} local rule(s) need confirmation`
              : 'All tracked rules verified'}
          </p>
        </Card>

        <Card className="space-y-1">
          <p className="text-xs font-semibold uppercase text-slate-500">Est. Preparation Cost</p>
          <p className="text-xl font-bold text-teal-800 tabular-nums">
            {primaryPathway ? formatCurrency(primaryPathway.known_estimated_cost_usd) : '—'}
          </p>
          <p className="text-xs text-slate-600">
            {primaryPathway?.has_unknown_costs ? 'Plus variable local state fees' : 'Known exam & filing fees'}
          </p>
        </Card>

        <Card className="space-y-1">
          <p className="text-xs font-semibold uppercase text-slate-500">Est. Preparation Time</p>
          <p className="text-xl font-bold text-[#0a1f3d] tabular-nums">
            {primaryPathway ? `${primaryPathway.known_estimated_weeks} weeks` : '—'}
          </p>
          <p className="text-xs text-slate-600">
            {primaryPathway ? `${primaryPathway.pending_steps_count} remaining step(s)` : ''}
          </p>
        </Card>
      </div>

      {/* Budget & Time Filter Strip */}
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="plan-budget" className="mb-1 block text-xs font-semibold text-slate-700">
            Your Available Budget (USD)
          </label>
          <input
            id="plan-budget"
            type="number"
            min={0}
            step={100}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
          />
        </div>
        <div className="flex-1">
          <label htmlFor="plan-weeks" className="mb-1 block text-xs font-semibold text-slate-700">
            Available Preparation Time (Weeks)
          </label>
          <input
            id="plan-weeks"
            type="number"
            min={1}
            max={200}
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
          />
        </div>
        <Button
          variant="secondary"
          disabled={updatingPlan}
          onClick={() => loadDestinationData(country, jurisdiction, budget, weeks)}
          className="whitespace-nowrap"
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          {updatingPlan ? 'Updating...' : 'Update Career Plan'}
        </Button>
      </Card>

      {/* Scrollable Unified Experience Section Switcher */}
      <HorizontalPillBar label="Career plan sections">
        {[
          { id: 'checklist' as const, label: '1. Checklist & Next Steps' },
          { id: 'compare' as const, label: '2. Compare Plan Options' },
          { id: 'simulator' as const, label: '3. Explore My Future Career (Optional)' },
          { id: 'skills' as const, label: '4. Clinical Skills' },
          { id: 'graph' as const, label: '5. Visual Licensing Map (Optional)' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeSection === tab.id}
            onClick={() => setActiveSection(tab.id)}
            className={`inline-flex min-h-10 items-center rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
              activeSection === tab.id
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </HorizontalPillBar>

      {/* SECTION 1: Checklist & Next Steps */}
      {activeSection === 'checklist' && (
        <div className="space-y-5">
          {optimizer && !optimizer.feasible_any && (
            <Alert tone="warning" title="Budget or Timeline Needs Adjustment">
              {optimizer.infeasibility_reason} You can still review the full checklist below and increase your budget or timeline above.
            </Alert>
          )}

          {/* Satisfied / Needed / Unknown Breakdown */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-[#0a1f3d] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Already Satisfied ({currentEligRow.met_requirements.length})
              </h2>
              {currentEligRow.met_requirements.length === 0 ? (
                <p className="text-xs text-slate-600">
                  No baseline licensing requirements are recorded yet. Review your Profile &amp; Resume to add your credentials.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {currentEligRow.met_requirements.map((req) => (
                    <li key={req.code} className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-emerald-950">
                      ✓ {req.label}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-[#0a1f3d] flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" />
                What You Still Need ({currentEligRow.missing_requirements.length})
              </h2>
              {currentEligRow.missing_requirements.length === 0 ? (
                <p className="text-xs text-emerald-800">
                  No remaining requirements tracked for {formatJurisdictionLabel(jurisdiction)}.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {currentEligRow.missing_requirements.map((req) => (
                    <li key={req.code} className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-amber-950">
                      ! {req.label}
                    </li>
                  ))}
                </ul>
              )}
              {currentEligRow.unknown_requirements.map((u) => (
                <Alert key={u.code} tone="info" title="Requires Local Authority Confirmation">
                  <span className="text-xs">{u.label}</span>
                </Alert>
              ))}
            </Card>
          </div>

          {/* Readable Ordered Step-by-Step Checklist */}
          {primaryPathway && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
                    Recommended Step-by-Step Checklist
                  </h2>
                  <p className="text-xs text-slate-600">
                    Follow these steps in order for {formatJurisdictionLabel(jurisdiction)}. Official fees and estimated prep time are shown per step.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveSection('simulator')}>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Explore Future Milestones
                </Button>
              </div>

              <ol className="space-y-3">
                {primaryPathway.steps.map((step) => (
                  <li
                    key={step.code}
                    className={`rounded-xl border p-3.5 text-xs sm:text-sm ${
                      step.is_completed ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                      <div className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            step.is_completed ? 'bg-emerald-700 text-white' : 'bg-[#0a1f3d] text-white'
                          }`}
                        >
                          {step.step_order}
                        </span>
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-900">
                            {step.title}
                            {step.code.includes('OSCE') && (
                              <HelpTip label={HEALTHCARE_GLOSSARY.cbtOsce.term} text={HEALTHCARE_GLOSSARY.cbtOsce.explanation} />
                            )}
                            {step.code.includes('DATAFLOW') && (
                              <HelpTip label={HEALTHCARE_GLOSSARY.dataflow.term} text={HEALTHCARE_GLOSSARY.dataflow.explanation} />
                            )}
                          </p>
                          <p className="text-xs text-slate-600">
                            Official fee: {step.official_fee_display}
                            {step.uncertainty_notes ? ` • ${step.uncertainty_notes}` : ''}
                          </p>
                          <a
                            href={step.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                          >
                            Official Regulatory Portal
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 sm:pt-0 pt-1">
                        {step.is_completed ? (
                          <Badge tone="emerald">Completed</Badge>
                        ) : (
                          <>
                            <Badge tone="navy" className="tabular-nums">
                              {step.estimated_cost_usd === null ? 'Cost Varies' : formatCurrency(step.estimated_cost_usd)}
                            </Badge>
                            <Badge tone="slate" className="tabular-nums">
                              {step.estimated_weeks === null ? 'Time Varies' : `${step.estimated_weeks} wks`}
                            </Badge>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="pt-2 flex flex-wrap gap-2">
                <Link to={`/candidate/jobs?country=${country}`}>
                  <Button variant="secondary" size="sm">
                    Browse {formatJurisdictionLabel(jurisdiction)} Jobs
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* SECTION 2: Compare Plans (Only shows Save Money / Save Time / Balanced when meaningfully different!) */}
      {activeSection === 'compare' && optimizer && (
        <div className="space-y-4">
          {showThreeWayComparison ? (
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { label: 'Save Money', targetRoute: optimizer.recommended_lowest_cost, caption: 'Lowest known fees & exam expenses' },
                { label: 'Save Time', targetRoute: optimizer.recommended_shortest_time, caption: 'Fastest estimated completion timeline' },
                { label: 'Balanced Plan', targetRoute: optimizer.recommended_balanced, caption: 'Balances preparation cost and timeline' },
              ].map((card) => {
                const matchOpt =
                  optimizer.pathways.find((p) => p.route_name === card.targetRoute) || optimizer.pathways[0];
                return (
                  <Card key={card.label} className="space-y-2 border-teal-200/80">
                    <Badge tone="teal">{card.label}</Badge>
                    <h2 className="text-base font-bold text-[#0a1f3d]">{formatPathwayName(card.targetRoute)}</h2>
                    <p className="text-xs text-slate-600">{card.caption}</p>
                    <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1 tabular-nums">
                      <p>
                        <strong>Est. Known Cost:</strong> {formatCurrency(matchOpt.known_estimated_cost_usd)}
                      </p>
                      <p>
                        <strong>Est. Prep Time:</strong> {matchOpt.known_estimated_weeks} weeks
                      </p>
                      <p>
                        <strong>Remaining Steps:</strong> {matchOpt.pending_steps_count}
                      </p>
                    </div>
                    <Badge tone={matchOpt.feasible ? 'emerald' : 'amber'}>
                      {matchOpt.feasible ? 'Fits Budget & Timeline' : 'Adjust Budget or Time'}
                    </Badge>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Alert tone="info" title="One Clear Recommended Career Plan">
              For {formatJurisdictionLabel(jurisdiction)}, this licensing pathway offers both the lowest estimated cost and
              the fastest preparation timeline among available options, so separate Save Money / Save Time cards are combined
              into one plan below.
            </Alert>
          )}

          {optimizer.pathways.map((p) => (
            <Card key={p.route_name} className="space-y-3">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-bold text-[#0a1f3d]">{formatPathwayName(p.route_name)}</h3>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {showThreeWayComparison &&
                      p.recommendation_tags.map((t) => (
                        <Badge key={t} tone={t.includes('Within') ? 'emerald' : 'navy'}>
                          {formatPathwayTag(t)}
                        </Badge>
                      ))}
                    <Badge tone={p.feasible ? 'emerald' : 'amber'}>
                      {p.feasible ? 'Fits Your Plan' : 'Outside Budget/Time'}
                    </Badge>
                  </div>
                </div>
                <div className="text-left sm:text-right tabular-nums text-xs">
                  <p className="text-base font-bold text-[#0a1f3d]">
                    {formatCurrency(p.known_estimated_cost_usd)}
                    {p.has_unknown_costs ? ' + local fees' : ''}
                  </p>
                  <p className="text-slate-600">{p.known_estimated_weeks} weeks • {p.pending_steps_count} steps left</p>
                </div>
              </div>
              <p className="text-xs text-slate-700">{formatPathwayExplanation(p.explanation)}</p>
            </Card>
          ))}
        </div>
      )}

      {/* SECTION 3: Optional Career Digital Twin ("Explore My Future Career") */}
      {activeSection === 'simulator' && (
        <div className="space-y-5">
          <Alert tone="info" title="Explore Your Future Safely — Hypothetical Simulation Only">
            Powered by CareBridge AI Career Digital Twin technology. Testing exams, IELTS scores, or years of experience
            here shows how your eligibility and matching jobs could change without modifying your saved profile.
          </Alert>

          <div className="grid gap-5 xl:grid-cols-12">
            {/* Simulator Controls */}
            <Card className="xl:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0a1f3d]">Choose Hypothetical Milestones</h2>
                <Button variant="ghost" size="sm" onClick={handleResetSimulation}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </Button>
              </div>

              <div>
                <label htmlFor="sim-years" className="mb-1 block text-xs font-semibold text-slate-700">
                  Additional Clinical Experience: +{addYears} yrs
                </label>
                <input
                  id="sim-years"
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={addYears}
                  onChange={(e) => setAddYears(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="sim-eng" className="block text-xs font-semibold text-slate-700">
                  English Qualification
                </label>
                <select
                  id="sim-eng"
                  value={englishMode}
                  onChange={(e) => setEnglishMode(e.target.value as typeof englishMode)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="keep">Keep my current English level</option>
                  <option value="ielts7">Pass IELTS Academic (7.0 L/R/S, 6.5 Writing)</option>
                  <option value="oetB">Pass OET Nursing (Grade B L/R/S, C+ Writing)</option>
                  <option value="custom_ielts">Enter Custom 4-Component IELTS Scores</option>
                </select>

                {englishMode === 'custom_ielts' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    {[
                      { id: 'sim-ielts-ov', label: 'Overall', val: ieltsOverall, set: setIeltsOverall },
                      { id: 'sim-ielts-l', label: 'Listening (≥7.0)', val: ieltsListening, set: setIeltsListening },
                      { id: 'sim-ielts-r', label: 'Reading (≥7.0)', val: ieltsReading, set: setIeltsReading },
                      { id: 'sim-ielts-w', label: 'Writing (≥6.5)', val: ieltsWriting, set: setIeltsWriting },
                      { id: 'sim-ielts-s', label: 'Speaking (≥7.0)', val: ieltsSpeaking, set: setIeltsSpeaking },
                    ].map((band) => (
                      <div key={band.id}>
                        <label htmlFor={band.id} className="mb-0.5 block text-[11px] font-medium text-slate-700">
                          {band.label}
                        </label>
                        <input
                          id={band.id}
                          type="number"
                          step="0.5"
                          min="0"
                          max="9"
                          value={band.val}
                          onChange={(e) => band.set(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="sim-de" className="mb-1 block text-xs font-semibold text-slate-700">
                  German Language Level
                </label>
                <select
                  id="sim-de"
                  value={germanLevel}
                  onChange={(e) => setGermanLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="none">Keep my current German level</option>
                  <option value="B1">Reach German B1</option>
                  <option value="B2">Reach German B2 (+ Nursing German)</option>
                </select>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-slate-700">Exams &amp; Registrations to Simulate</legend>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { id: 'UK_CBT', type: 'exam', label: 'UK CBT Exam Passed' },
                    { id: 'UK_OSCE', type: 'exam', label: 'UK Practical OSCE Passed' },
                    { id: 'NMC_eval', type: 'reg', label: 'UK NMC Evaluation Cleared' },
                    { id: 'NMC', type: 'reg', label: 'Full UK NMC PIN' },
                    { id: 'DE_EQUIVALENCE', type: 'reg', label: 'Germany Equivalence' },
                    { id: 'DE_KENNTNISPRUEFUNG', type: 'exam', label: 'Germany Knowledge Exam' },
                    { id: 'DE_ANERKENNUNG', type: 'reg', label: 'Full German Recognition' },
                    { id: 'DATAFLOW_PSV', type: 'reg', label: 'UAE DataFlow PSV' },
                    { id: 'UAE_PROMETRIC', type: 'exam', label: 'UAE Prometric CBT' },
                    { id: 'DHA', type: 'reg', label: 'Dubai DHA License' },
                  ].map((item) => {
                    const checked =
                      item.type === 'exam' ? passExams.includes(item.id) : obtainRegs.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 cursor-pointer ${
                          checked ? 'border-teal-300 bg-teal-50/70' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            item.type === 'exam'
                              ? toggleItem(passExams, setPassExams, item.id)
                              : toggleItem(obtainRegs, setObtainRegs, item.id)
                          }
                          className="accent-teal-700"
                        />
                        <span className="leading-tight">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <Button
                variant="secondary"
                disabled={runningSim}
                onClick={() => runSimulation()}
                className="w-full"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                {runningSim ? 'Exploring Outcomes...' : 'Run Career Simulation'}
              </Button>
            </Card>

            {/* Simulation Results */}
            <div className="xl:col-span-7 space-y-4">
              {simResult && (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Card>
                      <p className="text-[11px] font-semibold uppercase text-slate-500">Current Readiness</p>
                      <div className="mt-1.5">
                        <Badge tone={formatEligibilityStatus(simResult.before.eligibility.eligibility_status).tone}>
                          {formatEligibilityStatus(simResult.before.eligibility.eligibility_status).label}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {simResult.before.eligibility.missing_requirements.length} requirement(s) needed
                      </p>
                    </Card>

                    <Card className="border-teal-200 bg-teal-50/40">
                      <p className="text-[11px] font-semibold uppercase text-teal-800">Simulated Future</p>
                      <div className="mt-1.5">
                        <Badge tone={formatEligibilityStatus(simResult.after.eligibility.eligibility_status).tone}>
                          {formatEligibilityStatus(simResult.after.eligibility.eligibility_status).label}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-teal-900">
                        {simResult.after.eligibility.missing_requirements.length} remaining
                      </p>
                    </Card>

                    <Card>
                      <p className="text-[11px] font-semibold uppercase text-slate-500">Eligible Jobs Unlocked</p>
                      <p className="mt-1 text-xl font-bold text-[#0a1f3d] tabular-nums">
                        {simResult.before.job_summary.eligible_count} → {simResult.after.job_summary.eligible_count}
                      </p>
                      <p className="text-xs font-medium text-teal-700">
                        +{Math.max(0, simResult.delta.eligible_jobs_delta)} matching roles unlocked
                      </p>
                    </Card>
                  </div>

                  <Card className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#0a1f3d]">
                        Remaining Requirements After These Milestones
                      </h3>
                      <Badge tone={simResult.after.eligibility.missing_requirements.length === 0 ? 'emerald' : 'amber'}>
                        {simResult.after.eligibility.missing_requirements.length} left
                      </Badge>
                    </div>
                    {simResult.after.eligibility.missing_requirements.length === 0 ? (
                      <Alert tone="success">
                        You would meet all core licensing requirements for {formatJurisdictionLabel(simResult.target_jurisdiction_code)}.
                      </Alert>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {simResult.after.eligibility.missing_requirements.map((m) => (
                          <li key={m.code} className="rounded-lg bg-amber-50/70 px-3 py-1.5 text-amber-950">
                            • {m.label}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>

                  {simResult.after.job_summary.top_matches.length > 0 && (
                    <Card className="space-y-2.5">
                      <h3 className="text-sm font-semibold text-[#0a1f3d]">Sample Matching Roles in This Future State</h3>
                      <div className="divide-y divide-slate-100">
                        {simResult.after.job_summary.top_matches.slice(0, 4).map((j) => {
                          const je = formatEligibilityStatus(j.eligibility_status);
                          return (
                            <div key={j.job_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                              <Link
                                to={`/candidate/jobs/${j.job_id}`}
                                className="font-medium text-slate-800 hover:text-teal-700"
                              >
                                {cleanJobTitle(j.display_title || j.title)}
                              </Link>
                              <div className="flex items-center gap-1.5">
                                <Badge tone="teal">{formatPct(j.semantic_score)} Match</Badge>
                                <Badge tone={je.tone}>{je.label}</Badge>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  )}
                </>
              )}

              {/* Save & Compare Future Plans */}
              <Card className="space-y-3">
                <h3 className="text-sm font-semibold text-[#0a1f3d]">Save &amp; Compare Scenarios</h3>
                <form onSubmit={handleSaveScenario} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    minLength={2}
                    aria-label="Scenario name"
                    value={scenarioName}
                    onChange={(e) => setScenarioName(e.target.value)}
                    placeholder="e.g. UK IELTS 7.0 + CBT Plan"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                    Save Plan
                  </Button>
                </form>

                {scenarios.length > 0 && (
                  <div className="space-y-2">
                    {scenarios.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0a1f3d]">{s.name}</p>
                          <p className="text-slate-600">
                            {formatJurisdictionLabel(s.target_jurisdiction_code)} •{' '}
                            {formatEligibilityStatus(s.delta.eligibility_after).label} • +
                            {Math.max(0, s.delta.eligible_jobs_delta)} jobs
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteScenario(s.id)}
                          aria-label={`Delete plan ${s.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Clinical Skills & Employer Demand */}
      {activeSection === 'skills' && skillGaps && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-[#0a1f3d]">Your Matching Clinical Skills</h2>
            <p className="text-xs text-slate-600">
              Verified across {skillGaps.jobs_analyzed} open {formatJurisdictionLabel(jurisdiction)} nurse listings.
            </p>
            {skillGaps.matched_in_demand_skills.length === 0 ? (
              <p className="text-xs text-slate-500">Add clinical skills in Profile &amp; Resume to match employer demand.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {skillGaps.matched_in_demand_skills.map((s) => (
                  <Badge key={s.skill} tone="emerald">
                    ✓ {s.skill} ({s.vacancy_demand_count} roles)
                  </Badge>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-[#0a1f3d]">Frequently Requested Skills to Add or Learn</h2>
            {skillGaps.missing_in_demand_skills.length === 0 ? (
              <p className="text-xs text-emerald-700">Your skill set covers all top clinical skills requested in this region.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {skillGaps.missing_in_demand_skills.slice(0, 10).map((s) => (
                  <Badge key={s.skill} tone="slate">
                    {s.skill} ({s.vacancy_demand_count} roles)
                  </Badge>
                ))}
              </div>
            )}
            <Link to="/candidate/profile" className="inline-block pt-1 text-xs font-semibold text-teal-800 hover:underline">
              Update my clinical skills in Profile →
            </Link>
          </Card>
        </div>
      )}

      {/* SECTION 5: Optional Visual Licensing Map */}
      {activeSection === 'graph' && (
        <DisclosureSection
          defaultOpen
          summary="Interactive Country Licensing Diagram (Optional Reference View)"
        >
          {!graph ? (
            <LoadingState label="Loading visual licensing map..." />
          ) : (
            <div className="grid gap-4 lg:grid-cols-12 pt-2">
              <div
                tabIndex={0}
                role="region"
                aria-label="Scrollable visual licensing map"
                className="lg:col-span-8 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2"
              >
                <svg
                  viewBox={`0 0 ${maxX} ${maxY}`}
                  className="w-full h-auto min-w-[540px]"
                  role="img"
                  aria-label="Visual map of country licensing requirements"
                >
                  <defs>
                    <marker id="arrow-solid-cp" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
                    </marker>
                  </defs>
                  {graph.edges.map((edge, idx) => {
                    const s = graphNodeMap.get(edge.source);
                    const t = graphNodeMap.get(edge.target);
                    if (!s || !t) return null;
                    const isAlt = edge.relation === 'alternative_prerequisite';
                    return (
                      <line
                        key={`${edge.source}-${edge.target}-${idx}`}
                        x1={s.x + 175}
                        y1={s.y + 38}
                        x2={t.x}
                        y2={t.y + 38}
                        stroke={isAlt ? '#0d9488' : '#64748b'}
                        strokeWidth={2}
                        strokeDasharray={isAlt ? '6 4' : undefined}
                        markerEnd="url(#arrow-solid-cp)"
                      />
                    );
                  })}
                  {graph.nodes.map((n) => {
                    const isSel = selectedGraphNode?.code === n.code;
                    return (
                      <g
                        key={n.code}
                        transform={`translate(${n.x}, ${n.y})`}
                        onClick={() => setSelectedGraphNode(n)}
                        className="cursor-pointer"
                      >
                        <rect
                          width={175}
                          height={76}
                          rx={10}
                          fill={isSel ? '#0a1f3d' : '#ffffff'}
                          stroke={isSel ? '#0d9488' : '#0d9488'}
                          strokeWidth={isSel ? 3 : 2}
                        />
                        <text x={10} y={20} fontSize={10} fontWeight="bold" fill={isSel ? '#99f6e4' : '#475569'}>
                          {formatJurisdictionLabel(n.jurisdiction_code)}
                        </text>
                        <text x={10} y={38} fontSize={11} fontWeight="600" fill={isSel ? '#ffffff' : '#0f172a'}>
                          {n.title.slice(0, 24)}
                        </text>
                        <text x={10} y={53} fontSize={11} fontWeight="600" fill={isSel ? '#ffffff' : '#0f172a'}>
                          {n.title.slice(24, 48)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <Card className="lg:col-span-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0a1f3d]">
                  <GitBranch className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>Step Inspector</span>
                </div>
                {selectedGraphNode ? (
                  <div className="space-y-2 text-xs">
                    <h3 className="text-sm font-bold text-[#0a1f3d]">{selectedGraphNode.title}</h3>
                    <p className="text-slate-700">{selectedGraphNode.description}</p>
                    <p><strong>Authority:</strong> {selectedGraphNode.authority_name}</p>
                    <p><strong>Official Fee:</strong> {selectedGraphNode.official_fee_display}</p>
                    <p><strong>Est. Cost:</strong> {formatCurrency(selectedGraphNode.estimated_cost_usd)}</p>
                    <p><strong>Timeline:</strong> {selectedGraphNode.estimated_weeks ? `${selectedGraphNode.estimated_weeks} week(s)` : 'Varies'}</p>
                    {selectedGraphNode.uncertainty_notes && (
                      <p className="rounded-lg bg-amber-50 p-2 text-amber-950">
                        <Info className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
                        {selectedGraphNode.uncertainty_notes}
                      </p>
                    )}
                    <a
                      href={selectedGraphNode.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
                    >
                      Official Authority Link
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">Select any step box to inspect its details.</p>
                )}
              </Card>
            </div>
          )}
        </DisclosureSection>
      )}
    </div>
  );
}
