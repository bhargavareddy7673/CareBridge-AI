import React, { useEffect, useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, EmptyState, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import {
  cleanJobTitle,
  cleanPersonName,
  formatEligibilityStatus,
  formatHumanMatchReason,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface RankedCandidate {
  profile_id: number;
  display_name: string;
  profession: string;
  specialization: string;
  years_experience: number;
  skills: string[];
  qualifications: string[];
  semantic_score: number;
  eligibility_status: string;
  reasons: string[];
  is_synthetic: boolean;
  ethical_note: string | null;
}

export function CandidateSearchPage() {
  const [candidates, setCandidates] = useState<RankedCandidate[]>([]);
  const [targetTitle, setTargetTitle] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState('');
  const [minExp, setMinExp] = useState('');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCandidates = () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (specialty) params.set('specialty', specialty);
    if (eligibilityFilter) params.set('eligibility_status', eligibilityFilter);
    if (minExp) params.set('min_experience', minExp);
    if (searchText.trim()) params.set('search', searchText.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';

    apiRequest<{
      target_job_title: string;
      target_job_display_title?: string;
      candidates: RankedCandidate[];
    }>(`/jobs/employer/candidates${qs}`)
      .then((res) => {
        setTargetTitle(cleanJobTitle(res.target_job_display_title || res.target_job_title));
        setCandidates(res.candidates);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to search candidates right now.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCandidates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialty, eligibilityFilter, minExp]);

  return (
    <div className="space-y-6">
      <PageIntro
        title="Find Candidates"
        description={`Browse nurses matched against ${targetTitle ? `"${targetTitle}"` : 'your open healthcare roles'}. Candidates are never ranked down by nationality.`}
        nextStep="Filter by clinical speciality, licensing readiness, or minimum experience to shortlist qualified candidates."
      />

      <Card>
        <search className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="cand-search" className="mb-1 block text-xs font-semibold text-slate-700">
              Search Name, Skill, or Qualification
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                id="cand-search"
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadCandidates()}
                placeholder="e.g. Ventilator, ACLS, BSc Nursing..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cand-spec" className="mb-1 block text-xs font-semibold text-slate-700">Specialisation</label>
            <select
              id="cand-spec"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">All Specialisations</option>
              <option value="Critical Care">Critical Care &amp; ICU</option>
              <option value="Emergency">Emergency &amp; Trauma</option>
              <option value="Cardiac">Cardiac &amp; Telemetry</option>
              <option value="Perioperative">Perioperative</option>
              <option value="Pediatric">Pediatric &amp; Neonatal</option>
              <option value="Oncology">Oncology</option>
              <option value="Geriatric">Geriatric</option>
            </select>
          </div>

          <div>
            <label htmlFor="cand-elig" className="mb-1 block text-xs font-semibold text-slate-700">Licensing Status</label>
            <select
              id="cand-elig"
              value={eligibilityFilter}
              onChange={(e) => setEligibilityFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="ELIGIBLE">Eligible to Practice</option>
              <option value="PARTIALLY_ELIGIBLE_PENDING">Additional Requirements Needed</option>
              <option value="INELIGIBLE">Missing Core Requirements</option>
            </select>
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label htmlFor="cand-exp" className="mb-1 block text-xs font-semibold text-slate-700">Experience</label>
              <select
                id="cand-exp"
                value={minExp}
                onChange={(e) => setMinExp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Any Exp.</option>
                <option value="2">2+ yrs</option>
                <option value="5">5+ yrs</option>
              </select>
            </div>
            <Button variant="primary" size="sm" onClick={loadCandidates}>
              Search
            </Button>
          </div>
        </search>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}
      {loading ? (
        <LoadingState label="Finding healthcare professionals..." />
      ) : candidates.length === 0 ? (
        <EmptyState
          title="No candidates match these filters"
          description="Try selecting a broader specialisation or clearing your search keywords."
        />
      ) : (
        <div className="space-y-4">
          {candidates.map((c) => {
            const eligInfo = formatEligibilityStatus(c.eligibility_status);
            return (
              <Card key={c.profile_id} className="space-y-3">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[#0a1f3d]">{cleanPersonName(c.display_name)}</h2>
                      {c.is_synthetic && <Badge tone="slate">Sample Profile</Badge>}
                    </div>
                    <p className="text-xs text-slate-600">
                      {c.profession} • {c.specialization} • {c.years_experience} yrs • {c.qualifications.join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-900">
                      {formatPct(c.semantic_score)} Job Match
                      <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
                    </span>
                    <Badge tone={eligInfo.tone}>{eligInfo.label}</Badge>
                    <Badge tone="slate">Credentials: Authority Check Required</Badge>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {c.skills.slice(0, 6).map((s) => (
                    <Badge key={s} tone="slate">{s}</Badge>
                  ))}
                </div>

                <ul className="list-disc pl-5 text-xs text-slate-600 space-y-0.5">
                  {c.reasons
                    .filter((r) => !r.startsWith('Mandatory eligibility gate'))
                    .map((r, i) => (
                      <li key={i}>{formatHumanMatchReason(r)}</li>
                    ))}
                </ul>

                {c.ethical_note && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>{c.ethical_note}</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
