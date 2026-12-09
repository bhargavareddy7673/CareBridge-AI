import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Cpu,
  Globe2,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '@/api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  DisclosureSection,
  HelpTip,
  LoadingState,
  PageIntro,
} from '@/components/ui';
import {
  cleanJobTitle,
  formatAuthorityName,
  formatEligibilityStatus,
  formatJurisdictionLabel,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatCurrency, formatPct } from '@/lib/utils';

interface TwinSnapshot {
  state: {
    years_experience: number;
    specialization: string;
    budget_usd: number;
    available_weeks: number;
    skills: string[];
    language_proficiency: Record<string, string | number | null>;
    exam_status: Record<string, boolean>;
    registration_status: Record<string, boolean>;
  };
  eligibility: {
    country_code: string;
    jurisdiction_code: string;
    eligibility_status: string;
    met_requirements: Array<{ code: string; label: string }>;
    missing_requirements: Array<{ code: string; label: string }>;
    unknown_requirements: Array<{ code: string; label: string }>;
  };
  pathway_summary: {
    jurisdiction_code: string;
    feasible_any: boolean;
    infeasibility_reason: string | null;
    best_known_cost_usd: number | null;
    best_known_weeks: number | null;
    pending_steps_count: number | null;
    pathways?: Array<{
      steps: Array<{
        step_order: number;
        code: string;
        title: string;
        is_completed: boolean;
        estimated_cost_usd: number | null;
        estimated_weeks: number | null;
      }>;
    }>;
  };
  job_summary: {
    total_evaluated: number;
    eligible_count: number;
    pending_count: number;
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
  separation_notice: string;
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
  mutations: Record<string, unknown>;
  created_at: string;
}

const DESTINATION_OPTIONS = [
  { country: 'UK', jurisdiction: 'UK-NMC', label: 'United Kingdom (NMC)' },
  { country: 'DE', jurisdiction: 'DE-FED', label: 'Germany (State Recognition)' },
  { country: 'AE', jurisdiction: 'AE-DHA', label: 'Dubai, UAE (DHA)' },
  { country: 'AE', jurisdiction: 'AE-DOH', label: 'Abu Dhabi, UAE (DoH)' },
  { country: 'AE', jurisdiction: 'AE-MOHAP', label: 'Northern Emirates, UAE (MOHAP)' },
  { country: 'AE', jurisdiction: 'AE-SHA', label: 'Sharjah, UAE (SHA)' },
];

export function DigitalTwinStudioPage() {
  const [searchParams] = useSearchParams();
  const initialCountry = (searchParams.get('country') as 'UK' | 'DE' | 'AE') || 'UK';
  const initialJur =
    searchParams.get('jurisdiction') ||
    DESTINATION_OPTIONS.find((d) => d.country === initialCountry)?.jurisdiction ||
    'UK-NMC';

  const [targetCountry, setTargetCountry] = useState<'UK' | 'DE' | 'AE'>(initialCountry);
  const [targetJurisdiction, setTargetJurisdiction] = useState<string>(initialJur);
  const [addYears, setAddYears] = useState<number>(0);
  const [budgetUsd, setBudgetUsd] = useState<number>(2200);
  const [availableWeeks, setAvailableWeeks] = useState<number>(30);
  const [englishUpgrade, setEnglishUpgrade] = useState<string>('none');
  const [germanLevel, setGermanLevel] = useState<string>('none');
  const [passExams, setPassExams] = useState<string[]>([]);
  const [obtainRegs, setObtainRegs] = useState<string[]>([]);
  const [addSkills, setAddSkills] = useState<string[]>([]);
  const [addSpec, setAddSpec] = useState<string>('');

  const [scenarioName, setScenarioName] = useState('');
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildPayload = (cCode = targetCountry, jCode = targetJurisdiction) => {
    const langOverride: Record<string, unknown> = {};
    if (englishUpgrade === 'ielts7') {
      langOverride.IELTS_overall = 7.0;
      langOverride.IELTS_writing = 6.5;
    } else if (englishUpgrade === 'oetB') {
      langOverride.OET_grade = 'B';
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
      add_skills: addSkills,
      add_specialization: addSpec.trim() || null,
      budget_usd: budgetUsd,
      available_weeks: availableWeeks,
      target_country_code: cCode,
      target_jurisdiction_code: jCode,
    };
  };

  const runSimulation = async (cCode = targetCountry, jCode = targetJurisdiction) => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiRequest<SimulationResult>('/innovation/digital-twin/simulate', {
        method: 'POST',
        body: JSON.stringify(buildPayload(cCode, jCode)),
      });
      setSimResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run simulation right now.');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    Promise.all([
      apiRequest<{ profile: { budget_usd: number; available_weeks: number } }>('/innovation/digital-twin/baseline'),
      apiRequest<SavedScenario[]>('/innovation/digital-twin/scenarios'),
    ])
      .then(([base, sc]) => {
        setBudgetUsd(base.profile.budget_usd);
        setAvailableWeeks(base.profile.available_weeks);
        setScenarios(sc);
        return apiRequest<SimulationResult>('/innovation/digital-twin/simulate', {
          method: 'POST',
          body: JSON.stringify({
            target_country_code: initialCountry,
            target_jurisdiction_code: initialJur,
            budget_usd: base.profile.budget_usd,
            available_weeks: base.profile.available_weeks,
          }),
        }).then(setSimResult);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to initialize My Career Simulator.'))
      .finally(() => setLoading(false));
  }, [initialCountry, initialJur]);

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setList((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  const handleReset = async () => {
    setAddYears(0);
    setEnglishUpgrade('none');
    setGermanLevel('none');
    setPassExams([]);
    setObtainRegs([]);
    setAddSkills([]);
    setAddSpec('');
    setStatusMsg('Controls reset to match your current saved profile.');
    const res = await apiRequest<SimulationResult>('/innovation/digital-twin/reset', { method: 'POST' });
    setSimResult(res);
    setTargetCountry('UK');
    setTargetJurisdiction('UK-NMC');
  };

  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenarioName.trim()) return;
    try {
      const saved = await apiRequest<SavedScenario>('/innovation/digital-twin/scenarios', {
        method: 'POST',
        body: JSON.stringify({ name: scenarioName, mutations: buildPayload() }),
      });
      setScenarios((prev) => [saved, ...prev]);
      setScenarioName('');
      setStatusMsg(`Plan "${saved.name}" saved below for easy comparison.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save this career plan.');
    }
  };

  const handleDeleteScenario = async (id: number) => {
    await apiRequest(`/innovation/digital-twin/scenarios/${id}`, { method: 'DELETE' });
    setScenarios((prev) => prev.filter((s) => s.id !== id));
  };

  if (loading) return <LoadingState label="Preparing My Career Simulator..." />;

  const beforeElig = simResult ? formatEligibilityStatus(simResult.before.eligibility.eligibility_status) : null;
  const afterElig = simResult ? formatEligibilityStatus(simResult.after.eligibility.eligibility_status) : null;

  const chartData = simResult
    ? [
        {
          metric: 'Completed Steps',
          Current: simResult.before.eligibility.met_requirements.length,
          Simulated: simResult.after.eligibility.met_requirements.length,
        },
        {
          metric: 'Still Needed',
          Current: simResult.before.eligibility.missing_requirements.length,
          Simulated: simResult.after.eligibility.missing_requirements.length,
        },
        {
          metric: 'Eligible Jobs',
          Current: simResult.before.job_summary.eligible_count,
          Simulated: simResult.after.job_summary.eligible_count,
        },
      ]
    : [];

  const recommendedNextSteps =
    simResult?.after.pathway_summary.pathways?.[0]?.steps
      ?.filter((st) => !st.is_completed)
      .slice(0, 4) || [];

  return (
    <div className="space-y-6">
      <PageIntro
        title="My Career Simulator"
        description="Explore how completing qualifications, gaining experience, or learning a new language could change your future career opportunities."
        nextStep="Choose a target destination, select hypothetical milestones on the left, and click Run Career Simulation."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="teal">Powered by Career Digital Twin Technology</Badge>
            <Badge tone="amber">Simulated Preview</Badge>
          </div>
        }
        actions={
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="h-4 w-4" />
            Reset to My Profile
          </Button>
        }
      />

      <Alert tone="info" title="Your Real Profile Stays Unchanged">
        Simulations help you test &ldquo;what-if&rdquo; milestones safely. Your verified qualifications, documents, and
        saved profile are never altered by running a simulation.
      </Alert>

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Simple Human Controls */}
        <Card className="xl:col-span-5 space-y-5">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Choose Milestones to Simulate</h2>

          <div>
            <label htmlFor="twin-dest" className="mb-1 block text-xs font-semibold text-slate-700">
              Target Country &amp; Region
            </label>
            <select
              id="twin-dest"
              value={targetJurisdiction}
              onChange={(e) => {
                const chosen = DESTINATION_OPTIONS.find((d) => d.jurisdiction === e.target.value);
                if (chosen) {
                  setTargetCountry(chosen.country as 'UK' | 'DE' | 'AE');
                  setTargetJurisdiction(chosen.jurisdiction);
                }
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {DESTINATION_OPTIONS.map((d) => (
                <option key={d.jurisdiction} value={d.jurisdiction}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="twin-exp" className="mb-1 block text-xs font-semibold text-slate-700">
                Additional Experience: +{addYears} years
              </label>
              <input
                id="twin-exp"
                type="range"
                min={0}
                max={6}
                step={0.5}
                value={addYears}
                onChange={(e) => setAddYears(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <label htmlFor="twin-eng" className="mb-1 block text-xs font-semibold text-slate-700">
                Language Qualifications (English)
              </label>
              <select
                id="twin-eng"
                value={englishUpgrade}
                onChange={(e) => setEnglishUpgrade(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="none">Keep my current English level</option>
                <option value="ielts7">Pass IELTS Academic 7.0 (6.5 Writing)</option>
                <option value="oetB">Pass OET Nursing Grade B (C+ Writing)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="twin-de" className="mb-1 block text-xs font-semibold text-slate-700">
              Language Qualifications (German)
            </label>
            <select
              id="twin-de"
              value={germanLevel}
              onChange={(e) => setGermanLevel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="none">Keep my current German level</option>
              <option value="B1">Reach German B1</option>
              <option value="B2">Reach German B2 (+ Nursing German Exam)</option>
            </select>
          </div>

          {/* Completed Certifications & Licensing Milestones */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold text-slate-700">Completed Exams &amp; Registrations</p>
              <HelpTip label={HEALTHCARE_GLOSSARY.cbtOsce.term} text={HEALTHCARE_GLOSSARY.cbtOsce.explanation} />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { id: 'UK_CBT', type: 'exam', label: 'UK CBT Exam Passed' },
                { id: 'UK_OSCE', type: 'exam', label: 'UK Practical OSCE Passed' },
                { id: 'NMC_eval', type: 'reg', label: 'UK NMC Evaluation Cleared' },
                { id: 'NMC', type: 'reg', label: 'Full UK NMC PIN' },
                { id: 'DATAFLOW_PSV', type: 'reg', label: 'UAE DataFlow Verified' },
                { id: 'UAE_PROMETRIC', type: 'exam', label: 'UAE Licensing Exam Passed' },
                { id: 'DHA', type: 'reg', label: 'Dubai DHA License' },
                { id: 'DOH', type: 'reg', label: 'Abu Dhabi DoH License' },
                { id: 'DE_EQUIVALENCE', type: 'reg', label: 'Germany Equivalence Review' },
                { id: 'DE_KENNTNISPRUEFUNG', type: 'exam', label: 'Germany Knowledge Exam' },
                { id: 'DE_ANERKENNUNG', type: 'reg', label: 'Full German Recognition' },
              ].map((item) => {
                const isExam = item.type === 'exam';
                const checked = isExam ? passExams.includes(item.id) : obtainRegs.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        isExam
                          ? toggleItem(passExams, setPassExams, item.id)
                          : toggleItem(obtainRegs, setObtainRegs, item.id)
                      }
                      className="accent-teal-700"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="twin-budget" className="mb-1 block text-xs font-semibold text-slate-700">
                Available Budget: {formatCurrency(budgetUsd)}
              </label>
              <input
                id="twin-budget"
                type="range"
                min={200}
                max={6000}
                step={100}
                value={budgetUsd}
                onChange={(e) => setBudgetUsd(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
            <div>
              <label htmlFor="twin-weeks" className="mb-1 block text-xs font-semibold text-slate-700">
                Preparation Time: {availableWeeks} weeks
              </label>
              <input
                id="twin-weeks"
                type="range"
                min={4}
                max={78}
                step={2}
                value={availableWeeks}
                onChange={(e) => setAvailableWeeks(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
          </div>

          <DisclosureSection summary="Optional: simulate new clinical skills or specialty focus">
            <div className="space-y-3">
              <div>
                <label htmlFor="twin-spec" className="mb-1 block font-semibold text-slate-700">
                  Simulate Clinical Specialisation Shift
                </label>
                <input
                  id="twin-spec"
                  type="text"
                  value={addSpec}
                  onChange={(e) => setAddSpec(e.target.value)}
                  placeholder="e.g. Cardiac & Telemetry Nursing"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Cardiac Telemetry & ECG Interpretation',
                  'Pediatric & Neonatal Care',
                  'Perioperative & Surgical Assistance',
                  'Renal Dialysis Nursing',
                ].map((sk) => {
                  const active = addSkills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      onClick={() => toggleItem(addSkills, setAddSkills, sk)}
                      className={`rounded-full border px-2.5 py-1 text-xs cursor-pointer ${
                        active ? 'border-teal-700 bg-teal-50 text-teal-900 font-medium' : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {sk}
                    </button>
                  );
                })}
              </div>
            </div>
          </DisclosureSection>

          <Button variant="secondary" size="lg" className="w-full" disabled={running} onClick={() => runSimulation()}>
            <Play className="h-4 w-4" />
            {running ? 'Calculating Career Impact...' : 'Run Career Simulation'}
          </Button>
        </Card>

        {/* Right: Understandable Results */}
        <div className="xl:col-span-7 space-y-5">
          {simResult && beforeElig && afterElig && (
            <>
              {/* Readiness & Opportunity Summary Cards */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Current Career Readiness</p>
                  <div className="mt-1.5">
                    <Badge tone={beforeElig.tone}>{beforeElig.label}</Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {simResult.before.eligibility.missing_requirements.length} requirement(s) remaining
                  </p>
                </Card>

                <Card className="p-4 border-teal-500">
                  <p className="text-xs font-semibold uppercase text-slate-500">Simulated Future Readiness</p>
                  <div className="mt-1.5">
                    <Badge tone={afterElig.tone}>{afterElig.label}</Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] text-teal-800 font-medium">
                    {simResult.after.eligibility.missing_requirements.length} remaining after milestones
                  </p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">New Opportunities</p>
                  <p className="mt-1 text-xl font-bold text-[#0a1f3d] tabular-nums">
                    {simResult.before.job_summary.eligible_count} → {simResult.after.job_summary.eligible_count}{' '}
                    <span className="text-xs font-semibold text-teal-700">
                      ({simResult.delta.eligible_jobs_delta >= 0 ? '+' : ''}
                      {simResult.delta.eligible_jobs_delta} jobs)
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600">Eligible jobs unlocked</p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Est. Remaining Cost / Time</p>
                  <p className="mt-1 text-sm font-bold text-[#0a1f3d] tabular-nums">
                    {formatCurrency(simResult.after.pathway_summary.best_known_cost_usd)}
                  </p>
                  <p className="text-xs text-slate-600">
                    {simResult.after.pathway_summary.best_known_weeks !== null
                      ? `${simResult.after.pathway_summary.best_known_weeks} weeks est.`
                      : 'Varies by region'}
                  </p>
                </Card>
              </div>

              {/* Impact Chart */}
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#0a1f3d]">
                    Before vs. Simulated Future ({formatJurisdictionLabel(simResult.target_jurisdiction_code)})
                  </h2>
                  <span className="text-xs text-slate-500">{formatAuthorityName(simResult.target_jurisdiction_code)}</span>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="metric" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Current" name="Current Saved Profile" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Simulated" name="Simulated Career Plan" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* Remaining Requirements & Recommended Next Steps */}
              <div className="grid gap-4 md:grid-cols-2">
                <Card className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0a1f3d]">Remaining Requirements (Simulated)</h3>
                    <Badge tone={afterElig.tone}>{simResult.after.eligibility.missing_requirements.length} left</Badge>
                  </div>
                  <p className="text-xs text-slate-600">
                    Budget &amp; time fit:{' '}
                    <strong>{simResult.after.pathway_summary.feasible_any ? 'Fits your plan' : 'Needs more budget or time'}</strong>
                  </p>
                  {simResult.delta.newly_satisfied_codes.length > 0 && (
                    <div className="rounded bg-emerald-50 p-2 text-xs text-emerald-900">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                      Unlocked {simResult.delta.newly_satisfied_codes.length} new milestone(s) in this simulation.
                    </div>
                  )}
                  <ul className="space-y-1 text-xs text-slate-700">
                    {simResult.after.eligibility.missing_requirements.map((m) => (
                      <li key={m.code} className="rounded bg-amber-50/70 px-2.5 py-1.5">• {m.label}</li>
                    ))}
                    {simResult.after.eligibility.missing_requirements.length === 0 && (
                      <li className="rounded bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-900">
                        ✓ You would meet all core licensing requirements for {formatJurisdictionLabel(simResult.target_jurisdiction_code)}!
                      </li>
                    )}
                  </ul>
                </Card>

                <Card className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#0a1f3d]">Recommended Next Steps</h3>
                  {recommendedNextSteps.length > 0 ? (
                    <ol className="space-y-1.5 text-xs text-slate-700">
                      {recommendedNextSteps.map((st, idx) => (
                        <li key={st.code} className="flex items-start gap-2 rounded bg-slate-50 px-2.5 py-1.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0a1f3d] text-[10px] font-bold text-white">
                            {idx + 1}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900">{st.title}</p>
                            <p className="text-slate-500">
                              Est. {formatCurrency(st.estimated_cost_usd)} •{' '}
                              {st.estimated_weeks !== null ? `${st.estimated_weeks} wks` : 'Timeline varies'}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-xs text-emerald-800">
                      All licensing steps are satisfied in this scenario — explore eligible roles in Find Jobs!
                    </p>
                  )}
                  <div className="pt-1 flex flex-wrap gap-2">
                    <Link to="/candidate/pathway-optimizer">
                      <Button variant="outline" size="sm">
                        Open Full Roadmap <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                    <Link to="/candidate/jobs">
                      <Button variant="ghost" size="sm">
                        <Globe2 className="h-3.5 w-3.5" /> Browse Jobs
                      </Button>
                    </Link>
                  </div>
                </Card>
              </div>

              {/* Simulated Matching Jobs */}
              <Card className="space-y-2.5">
                <h3 className="text-sm font-bold text-[#0a1f3d]">Jobs You Could Qualify For (Simulated)</h3>
                <div className="divide-y divide-slate-200 text-xs">
                  {simResult.after.job_summary.top_matches.map((j) => {
                    const eInfo = formatEligibilityStatus(j.eligibility_status);
                    return (
                      <div key={j.job_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <Link to={`/candidate/jobs/${j.job_id}`} className="font-medium text-slate-900 hover:text-teal-700">
                          {cleanJobTitle(j.display_title || j.title)}
                        </Link>
                        <div className="flex gap-1.5">
                          <Badge tone="teal">{formatPct(j.semantic_score)} Job Match</Badge>
                          <Badge tone={eInfo.tone}>{eInfo.label}</Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {/* Save & Compare Plans */}
              <Card className="space-y-4">
                <h3 className="text-base font-semibold text-[#0a1f3d]">Save &amp; Compare Career Plans</h3>
                <form onSubmit={handleSaveScenario} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    minLength={2}
                    aria-label="Scenario name"
                    value={scenarioName}
                    onChange={(e) => setScenarioName(e.target.value)}
                    placeholder="e.g. UK IELTS 7.0 + CBT Plan"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <Button type="submit" variant="primary" size="md">
                    <BookmarkPlus className="h-4 w-4" />
                    Save Plan
                  </Button>
                </form>

                {scenarios.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="responsive-table w-full text-left text-xs">
                      <thead className="border-b border-slate-200 uppercase text-slate-500">
                        <tr>
                          <th scope="col" className="py-2 pr-3">Saved Plan</th>
                          <th scope="col" className="py-2 pr-3">Destination</th>
                          <th scope="col" className="py-2 pr-3">Readiness Change</th>
                          <th scope="col" className="py-2 pr-3">Unlocked Jobs</th>
                          <th scope="col" className="py-2">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {scenarios.map((sc) => {
                          const bLabel = formatEligibilityStatus(sc.delta.eligibility_before).label;
                          const aLabel = formatEligibilityStatus(sc.delta.eligibility_after).label;
                          return (
                            <tr key={sc.id}>
                              <td data-label="Saved Plan" className="py-2.5 pr-3 font-semibold text-[#0a1f3d]">{sc.name}</td>
                              <td data-label="Destination" className="py-2.5 pr-3">
                                {formatJurisdictionLabel(sc.target_jurisdiction_code)}
                              </td>
                              <td data-label="Readiness" className="py-2.5 pr-3">
                                {bLabel} → <strong>{aLabel}</strong>
                              </td>
                              <td data-label="Unlocked Jobs" className="py-2.5 pr-3">
                                {sc.delta.eligible_jobs_delta >= 0 ? '+' : ''}
                                {sc.delta.eligible_jobs_delta}
                              </td>
                              <td data-label="Remove" className="py-2.5">
                                <button
                                  type="button"
                                  aria-label={`Delete plan ${sc.name}`}
                                  onClick={() => handleDeleteScenario(sc.id)}
                                  className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
