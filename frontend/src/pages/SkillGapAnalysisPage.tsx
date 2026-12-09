import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cpu } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, LoadingState, PageIntro } from '@/components/ui';
import { formatEligibilityStatus, formatJurisdictionLabel } from '@/lib/carebridgeLabels';

interface SkillGapsResponse {
  target_country_code: string;
  jurisdiction_code: string;
  jobs_analyzed: number;
  regulatory_eligibility: {
    eligibility_status: string;
    met_requirements: Array<{ code: string; label: string }>;
    missing_requirements: Array<{ code: string; label: string }>;
  };
  matched_in_demand_skills: Array<{ skill: string; vacancy_demand_count: number }>;
  missing_in_demand_skills: Array<{ skill: string; vacancy_demand_count: number }>;
}

export function SkillGapAnalysisPage() {
  const [country, setCountry] = useState<'UK' | 'DE' | 'AE'>('UK');
  const [data, setData] = useState<SkillGapsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<SkillGapsResponse>(`/innovation/skill-gaps?target_country_code=${country}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load skills & licensing comparison.'))
      .finally(() => setLoading(false));
  }, [country]);

  const chartData = data
    ? [
        ...data.matched_in_demand_skills.map((s) => ({
          skill: s.skill.slice(0, 22),
          YourSkills: s.vacancy_demand_count,
          SkillsToBuild: 0,
        })),
        ...data.missing_in_demand_skills.slice(0, 8).map((s) => ({
          skill: s.skill.slice(0, 22),
          YourSkills: 0,
          SkillsToBuild: s.vacancy_demand_count,
        })),
      ]
    : [];

  const eligInfo = data ? formatEligibilityStatus(data.regulatory_eligibility.eligibility_status) : null;

  return (
    <div className="space-y-6">
      <PageIntro
        title="Skills & Licensing Comparison"
        description="Compare your current nursing skills and licensing status against open jobs in your chosen destination."
        nextStep="Choose a target country to review what you still need, then test closing those gaps in My Career Simulator."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Target country for gap check"
              value={country}
              onChange={(e) => setCountry(e.target.value as 'UK' | 'DE' | 'AE')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="UK">United Kingdom</option>
              <option value="DE">Germany</option>
              <option value="AE">Dubai, UAE</option>
            </select>
            <Link to={`/candidate/digital-twin?country=${country}`}>
              <Button variant="secondary" size="sm">
                <Cpu className="h-4 w-4" />
                Open Career Simulator
              </Button>
            </Link>
          </div>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {loading || !data || !eligInfo ? (
        <LoadingState label="Comparing your profile against open healthcare roles..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0a1f3d]">
                Licensing Status ({formatJurisdictionLabel(data.jurisdiction_code)})
              </h2>
              <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.regulatory_eligibility.missing_requirements.map((m) => (
                <li key={m.code} className="rounded bg-amber-50 px-3 py-2 text-amber-950">
                  ! Still needed: {m.label}
                </li>
              ))}
              {data.regulatory_eligibility.met_requirements.map((m) => (
                <li key={m.code} className="rounded bg-emerald-50 px-3 py-2 text-emerald-950">
                  ✓ Completed: {m.label}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-[#0a1f3d]">
              Most Requested Clinical Skills ({data.jobs_analyzed} open jobs reviewed)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="skill" tick={{ fontSize: 10 }} angle={-15} textAnchor="end" height={55} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="YourSkills" name="Skills You Have" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="SkillsToBuild" name="Skills Requested in Other Roles" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
