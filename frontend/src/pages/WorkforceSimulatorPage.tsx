import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, LoadingState, PageIntro } from '@/components/ui';
import { formatGapCode } from '@/lib/carebridgeLabels';

interface WorkforceSimResponse {
  is_illustrative_simulation: boolean;
  is_synthetic_pool: boolean;
  disclaimer: string;
  target_country_code: string;
  target_jurisdiction_code: string | null;
  pool_size: number;
  baseline_breakdown: {
    eligible_now: number;
    pending_qualifications: number;
    ineligible: number;
    unknown: number;
  };
  post_intervention_eligible: number;
  net_uplift_candidates: number;
  top_regulatory_gaps: Array<{ code: string; count: number }>;
  top_workforce_skills: Array<{ skill: string; count: number }>;
  ethical_recruitment_summary: {
    who_safeguard_origin_profiles: number;
    guidance: string;
  };
}

export function WorkforceSimulatorPage() {
  const [country, setCountry] = useState<'UK' | 'DE' | 'AE'>('UK');
  const [specialty, setSpecialty] = useState('');
  const [langTrain, setLangTrain] = useState(true);
  const [examSponsor, setExamSponsor] = useState(true);
  const [data, setData] = useState<WorkforceSimResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSim = (c = country, sp = specialty, lt = langTrain, es = examSponsor) => {
    setLoading(true);
    setError(null);
    apiRequest<WorkforceSimResponse>('/trust/workforce-simulator', {
      method: 'POST',
      body: JSON.stringify({
        target_country_code: c,
        specialty_filter: sp.trim() || null,
        assume_language_training: lt,
        assume_exam_prep_sponsorship: es,
        use_synthetic_pool: true,
        max_candidates: 250,
      }),
    })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to run workforce scenario right now.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    runSim('UK', '', true, true);
  }, []);

  const chartData = data
    ? [
        { stage: 'Ready Now', Candidates: data.baseline_breakdown.eligible_now },
        { stage: 'Needs Exams / Lang', Candidates: data.baseline_breakdown.pending_qualifications },
        { stage: 'Missing Core Docs', Candidates: data.baseline_breakdown.ineligible },
        { stage: 'Ready After Support', Candidates: data.post_intervention_eligible },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageIntro
        title="Workforce Planner"
        description="Estimate how many nurses in a sample hiring pool are ready today versus how many could qualify if you sponsor language or exam preparation."
        nextStep="Choose a target country, optionally filter by specialty, and click Run Workforce Scenario."
        badge={<Badge tone="amber">Sample Candidate Pool</Badge>}
      />

      {data && (
        <Alert tone="info" title="Planning Estimate Over Sample Profiles">
          This planner models sample candidate records to help hospital teams understand training impact — it is not a
          guaranteed national labor supply forecast.
        </Alert>
      )}
      {error && <Alert tone="danger">{error}</Alert>}

      <Card className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 items-end">
        <div>
          <label htmlFor="wf-country" className="mb-1 block text-xs font-semibold text-slate-700">Hiring Country</label>
          <select
            id="wf-country"
            value={country}
            onChange={(e) => setCountry(e.target.value as 'UK' | 'DE' | 'AE')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="UK">United Kingdom</option>
            <option value="DE">Germany</option>
            <option value="AE">Dubai, UAE</option>
          </select>
        </div>
        <div>
          <label htmlFor="wf-spec" className="mb-1 block text-xs font-semibold text-slate-700">Specialisation Filter</label>
          <input
            id="wf-spec"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            placeholder="All or e.g. ICU, Emergency"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1.5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={langTrain} onChange={(e) => setLangTrain(e.target.checked)} className="accent-teal-700" />
            <span>Sponsor Language Training</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={examSponsor} onChange={(e) => setExamSponsor(e.target.checked)} className="accent-teal-700" />
            <span>Sponsor Exam / OSCE Prep</span>
          </label>
        </div>
        <Button variant="secondary" onClick={() => runSim()} className="whitespace-nowrap">
          <Activity className="h-4 w-4 shrink-0" />
          Run Workforce Scenario
        </Button>
      </Card>

      {loading || !data ? (
        <LoadingState label="Calculating workforce readiness across sample profiles..." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500">Pool Evaluated</p>
              <p className="mt-1 text-2xl font-bold text-[#0a1f3d] tabular-nums">{data.pool_size}</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500">Ready to Practice Now</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">{data.baseline_breakdown.eligible_now}</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500">Needs Exams / Language</p>
              <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">{data.baseline_breakdown.pending_qualifications}</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500">Ready After Support</p>
              <p className="mt-1 text-2xl font-bold text-teal-700 tabular-nums">
                {data.post_intervention_eligible} (+{data.net_uplift_candidates})
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-2">
              <h2 className="text-base font-semibold text-[#0a1f3d]">Readiness &amp; Training Sponsorship Impact</h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="Candidates" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[#0a1f3d]">Most Common Missing Licensing Steps</h2>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {data.top_regulatory_gaps.slice(0, 5).map((g) => (
                    <li key={g.code} className="flex items-center justify-between gap-2 rounded bg-slate-50 px-3 py-1.5">
                      <span className="font-medium text-slate-800">{formatGapCode(g.code)}</span>
                      <Badge tone="amber">{g.count} candidates</Badge>
                    </li>
                  ))}
                </ul>
              </div>
              <Alert tone="warning" title="Responsible Hiring Note">
                {data.ethical_recruitment_summary.guidance}
              </Alert>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
