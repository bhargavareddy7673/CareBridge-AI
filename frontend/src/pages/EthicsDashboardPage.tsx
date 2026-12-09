import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Card, DisclosureSection, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import { HEALTHCARE_GLOSSARY } from '@/lib/carebridgeLabels';

interface EthicsOverview {
  safeguard_list_count: number;
  region_breakdown: Record<string, number>;
  active_recruitment_warning: boolean;
  warnings: Array<{
    severity: string;
    title: string;
    explanation: string;
    individual_rights_note: string;
    source_url: string;
    review_date: string;
  }>;
  compliance_prompts: string[];
  policy_rules: Array<{
    id: number;
    title: string;
    guidance_text: string;
    source_url: string;
    review_date: string;
  }>;
  country_indicators: Array<{
    iso_code: string;
    name: string;
    who_safeguard_listed: boolean;
    who_region: string;
    workforce_density_per_10k: number | null;
    uhc_index: number | null;
    source_url: string;
    review_date: string;
  }>;
}

export function EthicsDashboardPage() {
  const [sourceCountry, setSourceCountry] = useState('GH');
  const [data, setData] = useState<EthicsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<EthicsOverview>(`/trust/ethics/overview?source_country_iso=${sourceCountry}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load responsible hiring guidelines.'))
      .finally(() => setLoading(false));
  }, [sourceCountry]);

  if (loading || !data) return <LoadingState label="Loading WHO Responsible Hiring guidance..." />;
  if (error) return <Alert tone="danger">{error}</Alert>;

  const safeguardCountries = data.country_indicators.filter((c) => c.who_safeguard_listed);

  return (
    <div className="space-y-6">
      <PageIntro
        title="Responsible Hiring & WHO Safeguards"
        description={`Follow World Health Organization (WHO) 2023 guidelines covering ${data.safeguard_list_count} safeguard-listed countries while protecting every candidate against unfair discrimination.`}
        nextStep="Select a candidate’s country of origin to check employer recruitment responsibilities and zero-fee compliance prompts."
        badge={
          <HelpTip label={HEALTHCARE_GLOSSARY.whoSafeguards.term} text={HEALTHCARE_GLOSSARY.whoSafeguards.explanation} />
        }
        actions={
          <div>
            <label htmlFor="ethics-source-select" className="mb-1 block text-xs font-semibold text-slate-600">
              Check Country Guidance
            </label>
            <select
              id="ethics-source-select"
              value={sourceCountry}
              onChange={(e) => setSourceCountry(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="GH">Ghana (WHO Safeguards List)</option>
              <option value="NG">Nigeria (WHO Safeguards List)</option>
              <option value="ZW">Zimbabwe (WHO Safeguards List)</option>
              <option value="NP">Nepal (WHO Safeguards List)</option>
              <option value="IN">India (Not on 2023 List)</option>
              <option value="PH">Philippines (Not on 2023 List)</option>
            </select>
          </div>
        }
      />

      {data.warnings.map((w, idx) => (
        <Alert key={idx} tone="warning" title={w.title}>
          <p>{w.explanation}</p>
          <p className="mt-2 font-semibold text-amber-950">{w.individual_rights_note}</p>
        </Alert>
      ))}

      {!data.active_recruitment_warning && (
        <Alert tone="success" title="Not on the WHO 2023 Safeguards List">
          No active-recruitment safeguard restriction applies to this country under the 2023 WHO list. Zero-fee ethical
          recruitment standards still apply to every hire.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Employer Compliance Checklist</h2>
          <ul className="space-y-2 text-sm text-slate-700">
            {data.compliance_prompts.map((p, i) => (
              <li key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                {p}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">WHO 2023 Safeguards Breakdown by Region</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(data.region_breakdown).map(([region, count]) => (
              <div key={region} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
                <span className="font-medium text-slate-700">{region}</span>
                <Badge tone="amber">{count} countries</Badge>
              </div>
            ))}
          </div>
          <div className="space-y-2 pt-2">
            {data.policy_rules.map((r) => (
              <div key={r.id} className="rounded-lg bg-slate-50 p-3 text-xs space-y-1">
                <p className="font-semibold text-[#0a1f3d]">{r.title}</p>
                <p className="text-slate-600">{r.guidance_text}</p>
                <a href={r.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-teal-800 font-medium hover:underline">
                  WHO Official Source ({r.review_date}) <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <DisclosureSection summary={`View all ${safeguardCountries.length} countries on the WHO 2023 Safeguards List`}>
        <div className="flex flex-wrap gap-1.5">
          {safeguardCountries.map((c) => (
            <Badge key={c.iso_code} tone="amber">
              {c.name} ({c.iso_code})
            </Badge>
          ))}
        </div>
      </DisclosureSection>
    </div>
  );
}
