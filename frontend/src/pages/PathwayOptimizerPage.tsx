import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ExternalLink, Globe2, Route as RouteIcon, ShieldAlert } from 'lucide-react';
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
import { Alert, Badge, Button, Card, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import {
  formatAuthorityName,
  formatJurisdictionLabel,
  formatPathwayExplanation,
  formatPathwayName,
  formatPathwayTag,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatCurrency } from '@/lib/utils';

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

const DESTINATION_OPTIONS = [
  { country: 'UK', jurisdiction: 'UK-NMC', label: 'United Kingdom (NMC)' },
  { country: 'DE', jurisdiction: 'DE-FED', label: 'Germany (State Recognition)' },
  { country: 'AE', jurisdiction: 'AE-DHA', label: 'Dubai, UAE (DHA)' },
  { country: 'AE', jurisdiction: 'AE-DOH', label: 'Abu Dhabi, UAE (DoH)' },
  { country: 'AE', jurisdiction: 'AE-MOHAP', label: 'Northern Emirates, UAE (MOHAP)' },
  { country: 'AE', jurisdiction: 'AE-SHA', label: 'Sharjah, UAE (SHA)' },
];

export function PathwayOptimizerPage() {
  const [country, setCountry] = useState<'UK' | 'DE' | 'AE'>('UK');
  const [jurisdiction, setJurisdiction] = useState('UK-NMC');
  const [budget, setBudget] = useState(2500);
  const [weeks, setWeeks] = useState(30);
  const [data, setData] = useState<OptimizerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runOptimizer = (c = country, j = jurisdiction, b = budget, w = weeks) => {
    setLoading(true);
    setError(null);
    apiRequest<OptimizerResponse>('/innovation/pathway-optimizer', {
      method: 'POST',
      body: JSON.stringify({
        target_country_code: c,
        target_jurisdiction_code: j,
        budget_usd: b,
        available_weeks: w,
      }),
    })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to build your career roadmap right now.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    runOptimizer('UK', 'UK-NMC', 2500, 30);
  }, []);

  const chartData =
    data?.pathways.map((p) => ({
      route: formatPathwayName(p.route_name).slice(0, 26),
      EstCostUSD: p.known_estimated_cost_usd,
      EstWeeks: p.known_estimated_weeks,
    })) || [];

  return (
    <div className="space-y-6">
      <PageIntro
        title="My Career Roadmap"
        description="See a clear, step-by-step plan from language preparation and document checks to official registration and job applications."
        nextStep="Choose your destination, enter your budget and timeline, and compare Lowest Cost, Shortest Time, and Balanced options."
        badge={<Badge tone="teal">Registered Nurse Pathways</Badge>}
      />

      {/* High-Level 5-Stage Roadmap Guide */}
      <Card className="bg-slate-50/70">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Typical 5-Stage International Licensing Journey
        </p>
        <div className="grid gap-2.5 text-xs sm:grid-cols-5">
          {[
            'Step 1: Complete language requirements.',
            'Step 2: Prepare qualification documents.',
            'Step 3: Complete the applicable professional assessment.',
            'Step 4: Apply for professional registration.',
            'Step 5: Pursue eligible employment opportunities.',
          ].map((label) => (
            <div key={label} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-medium text-[#0a1f3d]">
              {label}
            </div>
          ))}
        </div>
      </Card>

      {/* Controls */}
      <Card className="grid gap-4 sm:grid-cols-4 items-end">
        <div>
          <label htmlFor="opt-dest" className="mb-1 block text-xs font-semibold text-slate-700">
            Destination &amp; Authority
          </label>
          <select
            id="opt-dest"
            value={jurisdiction}
            onChange={(e) => {
              const found = DESTINATION_OPTIONS.find((d) => d.jurisdiction === e.target.value);
              if (found) {
                setCountry(found.country as 'UK' | 'DE' | 'AE');
                setJurisdiction(found.jurisdiction);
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
        <div>
          <label htmlFor="opt-budget" className="mb-1 block text-xs font-semibold text-slate-700">
            Max Budget (USD)
          </label>
          <input
            id="opt-budget"
            type="number"
            min={0}
            step={100}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="opt-weeks" className="mb-1 block text-xs font-semibold text-slate-700">
            Available Time (Weeks)
          </label>
          <input
            id="opt-weeks"
            type="number"
            min={1}
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <Button variant="secondary" onClick={() => runOptimizer()}>
          <RouteIcon className="h-4 w-4" />
          Update Career Plan
        </Button>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}

      {loading || !data ? (
        <LoadingState label="Building your personalized step-by-step career plan..." />
      ) : (
        <>
          {!data.feasible_any && data.infeasibility_reason && (
            <Alert tone="warning" title="Budget or Timeline Needs Adjustment">
              {data.infeasibility_reason} Check the shortfall notes on each option below to see how much extra budget or time is needed.
            </Alert>
          )}

          {/* Plan Summary Strip */}
          <div className="grid gap-3 md:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Lowest Estimated Cost</p>
              <p className="mt-1 text-sm font-bold text-[#0a1f3d]">
                {formatPathwayName(data.recommended_lowest_cost)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Shortest Estimated Preparation Time</p>
              <p className="mt-1 text-sm font-bold text-[#0a1f3d]">
                {formatPathwayName(data.recommended_shortest_time)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Balanced Career Plan</p>
              <p className="mt-1 text-sm font-bold text-teal-800">
                {formatPathwayName(data.recommended_balanced)}
              </p>
            </Card>
          </div>

          <Alert tone="info" title="Official Fees vs. Estimates">
            Official authority fees (where fixed publicly) are shown alongside estimated preparation times. Where local state
            fees vary, CareBridge AI marks them honestly as unknown rather than guessing.
          </Alert>

          {chartData.length > 1 && (
            <Card className="space-y-2">
              <h2 className="text-base font-semibold text-[#0a1f3d]">Compare Plan Options (Estimated Cost &amp; Time)</h2>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="route" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="EstCostUSD" name="Est. Cost (USD)" fill="#0a1f3d" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="EstWeeks" name="Est. Weeks" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <div className="space-y-4">
            {data.pathways.map((p) => (
              <Card key={p.route_name} className="space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[#0a1f3d]">{formatPathwayName(p.route_name)}</h2>
                      <Badge tone={p.feasible ? 'emerald' : 'rose'}>
                        {p.feasible ? 'Fits Your Budget & Time' : 'Exceeds Budget / Time'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      {formatJurisdictionLabel(p.jurisdiction_code)} • {formatAuthorityName(p.jurisdiction_code)}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {p.recommendation_tags.map((t) => (
                        <Badge key={t} tone="navy">{formatPathwayTag(t)}</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs">
                    <p className="text-sm font-bold text-[#0a1f3d] tabular-nums">
                      Est. Cost: {formatCurrency(p.known_estimated_cost_usd)}
                      {p.has_unknown_costs && ' (+ local authority fees)'}
                    </p>
                    <p className="text-slate-600">
                      Est. Time: {p.known_estimated_weeks} weeks ({p.pending_steps_count} remaining steps)
                    </p>
                  </div>
                </div>

                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  {formatPathwayExplanation(p.explanation)}
                </p>

                <ol className="space-y-2">
                  {p.steps.map((st) => (
                    <li
                      key={st.code}
                      className={`flex flex-col justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center ${
                        st.is_completed ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0a1f3d] text-[11px] font-bold text-white">
                          {st.step_order}
                        </span>
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-900">Step {st.step_order}: {st.title}</p>
                            {st.code.includes('OSCE') && (
                              <HelpTip label={HEALTHCARE_GLOSSARY.cbtOsce.term} text={HEALTHCARE_GLOSSARY.cbtOsce.explanation} />
                            )}
                            {st.code.includes('DATAFLOW') && (
                              <HelpTip label={HEALTHCARE_GLOSSARY.dataflow.term} text={HEALTHCARE_GLOSSARY.dataflow.explanation} />
                            )}
                            {st.code.startsWith('DE_') && (
                              <HelpTip label={HEALTHCARE_GLOSSARY.anerkennung.term} text={HEALTHCARE_GLOSSARY.anerkennung.explanation} />
                            )}
                          </div>
                          <p className="text-slate-600">
                            Official fee: {st.official_fee_display}
                            {st.uncertainty_notes ? ` • ${st.uncertainty_notes}` : ''}
                          </p>
                          <a
                            href={st.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline"
                          >
                            Official Authority Portal <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {st.is_completed ? (
                          <Badge tone="emerald">
                            <CheckCircle2 className="h-3 w-3" /> Completed
                          </Badge>
                        ) : (
                          <>
                            <Badge tone="slate">{formatCurrency(st.estimated_cost_usd)}</Badge>
                            <Badge tone="slate">
                              {st.estimated_weeks !== null ? `${st.estimated_weeks} wks` : 'Time varies'}
                            </Badge>
                            {st.status === 'unknown_awaiting_review' && (
                              <Badge tone="rose">
                                <ShieldAlert className="h-3 w-3" /> Fee varies
                              </Badge>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Link to={`/candidate/jobs?country=${country}`}>
                    <Button variant="outline" size="sm">
                      <Globe2 className="h-3.5 w-3.5" />
                      Step 5: Pursue Eligible Jobs in {country === 'UK' ? 'UK' : country === 'DE' ? 'Germany' : 'UAE'}
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
