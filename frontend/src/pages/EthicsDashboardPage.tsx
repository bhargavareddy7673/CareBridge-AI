import React, { useEffect, useState } from 'react';
import { BarChart3, ExternalLink } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, DisclosureSection, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import { HEALTHCARE_GLOSSARY } from '@/lib/carebridgeLabels';

interface EthicsOverview {
  list_version_viewed?: string;
  safeguard_list_count: number;
  safeguard_list_2026_count?: number;
  safeguard_list_2023_count?: number;
  removed_in_2026?: Array<{ iso_code: string; name: string; who_region: string }>;
  exited_2026_notice?: string | null;
  region_breakdown: Record<string, number>;
  active_recruitment_warning: boolean;
  warnings: Array<{
    severity: string;
    code?: string;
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
    who_safeguard_2023?: boolean;
    who_safeguard_2026?: boolean;
    who_region: string;
    workforce_density_per_10k: number | null;
    physicians_per_10k?: number | null;
    uhc_index: number | null;
    workforce_stats_year?: number | null;
    workforce_source_label?: string | null;
    source_url: string;
    review_date: string;
  }>;
}

interface WorkforceStatsPayload {
  source_name: string;
  source_url: string;
  last_synced_at: string | null;
  sync_status: string;
  disclaimer: string;
  countries: Array<{
    iso_code: string;
    name: string;
    who_region: string;
    nursing_midwifery_per_10k: number | null;
    physicians_per_10k: number | null;
    uhc_index: number | null;
    latest_reporting_year: number | null;
    source_label: string;
    source_url: string;
    who_safeguard_2023: boolean;
    who_safeguard_2026: boolean;
    is_priority_country: boolean;
  }>;
}

export function EthicsDashboardPage() {
  const [sourceCountry, setSourceCountry] = useState('GH');
  const [listVersion, setListVersion] = useState<'2026' | '2023'>('2026');
  const [data, setData] = useState<EthicsOverview | null>(null);
  const [workforce, setWorkforce] = useState<WorkforceStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<EthicsOverview>(
        `/trust/ethics/overview?source_country_iso=${sourceCountry}&list_version=${listVersion}`
      ),
      apiRequest<WorkforceStatsPayload>('/reference/workforce-stats'),
    ])
      .then(([eth, wf]) => {
        setData(eth);
        setWorkforce(wf);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load responsible hiring guidelines.'))
      .finally(() => setLoading(false));
  }, [sourceCountry, listVersion]);

  if (loading || !data) return <LoadingState label="Loading WHO Responsible Hiring guidance..." />;
  if (error) return <Alert tone="danger">{error}</Alert>;

  const safeguardCountries = data.country_indicators.filter((c) => c.who_safeguard_listed);
  const count2026 = data.safeguard_list_2026_count ?? 36;
  const count2023 = data.safeguard_list_2023_count ?? 55;

  return (
    <div className="space-y-6 cb-fade-in">
      <PageIntro
        title="Responsible Hiring & WHO Safeguards"
        description={`Viewing the WHO ${listVersion} Safeguards List (${data.safeguard_list_count} countries) alongside historical 2023 comparisons and official national workforce density indicators.`}
        nextStep="Select a candidate’s country of origin or switch between the 2026 Active List and 2023 Baseline."
        badge={
          <HelpTip label={HEALTHCARE_GLOSSARY.whoSafeguards.term} text={HEALTHCARE_GLOSSARY.whoSafeguards.explanation} />
        }
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1" role="group" aria-label="WHO Safeguards List version">
              <Button
                variant={listVersion === '2026' ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setListVersion('2026')}
              >
                2026 Active ({count2026})
              </Button>
              <Button
                variant={listVersion === '2023' ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setListVersion('2023')}
              >
                2023 Baseline ({count2023})
              </Button>
            </div>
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
                <option value="NG">Nigeria (Active WHO 2026 Safeguards)</option>
                <option value="PK">Pakistan (Exited in WHO 2026; 2023 Listed)</option>
                <option value="GH">Ghana (Exited in WHO 2026; 2023 Listed)</option>
                <option value="ZW">Zimbabwe (Exited in WHO 2026; 2023 Listed)</option>
                <option value="NP">Nepal (Exited in WHO 2026; 2023 Listed)</option>
                <option value="AF">Afghanistan (Active WHO 2026 Safeguards)</option>
                <option value="IN">India (Not Safeguard-Listed)</option>
                <option value="PH">Philippines (Not Safeguard-Listed)</option>
              </select>
            </div>
          </div>
        }
      />

      {data.warnings.map((w, idx) => (
        <Alert
          key={idx}
          tone={w.severity === 'info' ? 'info' : 'warning'}
          title={w.title}
        >
          <p>{w.explanation}</p>
          <p className="mt-2 font-semibold text-slate-900">{w.individual_rights_note}</p>
        </Alert>
      ))}

      {!data.active_recruitment_warning && !data.exited_2026_notice && (
        <Alert tone="success" title={`Not on the Active WHO ${listVersion} Safeguards List`}>
          No active-recruitment safeguard restriction applies under the WHO {listVersion} list. Zero-fee ethical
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
          <h2 className="text-lg font-semibold text-[#0a1f3d]">
            WHO {listVersion} Safeguards Breakdown by Region ({data.safeguard_list_count} Countries)
          </h2>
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

      {/* Real Official Healthcare Workforce Indicators */}
      {workforce && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-teal-700" aria-hidden="true" />
                National Healthcare Workforce Statistics (WHO NHWA / World Bank)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{workforce.disclaimer}</p>
            </div>
            <a
              href={workforce.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
            >
              Open World Bank Indicator <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {workforce.countries.slice(0, 8).map((c) => (
              <div key={c.iso_code} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-[#0a1f3d]">{c.name}</span>
                  <Badge tone={c.who_safeguard_2026 ? 'amber' : 'emerald'}>
                    {c.who_safeguard_2026 ? '2026 Safeguards' : 'Open'}
                  </Badge>
                </div>
                <p className="text-slate-700">
                  Nurses &amp; midwives:{' '}
                  <strong>
                    {c.nursing_midwifery_per_10k !== null ? `${c.nursing_midwifery_per_10k} per 10,000` : 'Not reported'}
                  </strong>
                </p>
                <p className="text-slate-700">
                  Physicians:{' '}
                  <strong>
                    {c.physicians_per_10k !== null ? `${c.physicians_per_10k} per 10,000` : 'Not reported'}
                  </strong>
                </p>
                <p className="text-[11px] text-slate-500">
                  {c.latest_reporting_year ? `Reported year: ${c.latest_reporting_year}` : c.source_label}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {data.removed_in_2026 && data.removed_in_2026.length > 0 && (
        <DisclosureSection summary={`WHO 2026 Comparison: ${data.removed_in_2026.length} Countries Exited Since 2023`}>
          <p className="text-xs text-slate-600 mb-2">
            These countries appeared on the 2023 Safeguards List (55 countries) and graduated in the updated 2026 Safeguards List (36 countries):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {data.removed_in_2026.map((c) => (
              <Badge key={c.iso_code} tone="teal">
                {c.name} ({c.iso_code})
              </Badge>
            ))}
          </div>
        </DisclosureSection>
      )}

      <DisclosureSection summary={`View all ${safeguardCountries.length} countries on the WHO ${listVersion} Safeguards List`}>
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
