import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Route as RouteIcon,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  HelpTip,
  LoadingState,
  ModalDialog,
} from '@/components/ui';
import {
  formatCountryName,
  formatEligibilityStatus,
  formatHumanMatchReason,
  formatJurisdictionLabel,
  formatRecommendationTier,
  formatRequirementLabel,
  HEALTHCARE_GLOSSARY,
  RequirementItemLike,
} from '@/lib/carebridgeLabels';
import { formatPct } from '@/lib/utils';

interface LiveJobDetail {
  live_job_id: number;
  title: string;
  organization_name: string;
  country_iso: string;
  country_name: string;
  jurisdiction_code: string;
  city_region: string;
  healthcare_role: string;
  specialty: string;
  description: string;
  declared_min_experience_years: number | null;
  salary_display: string;
  salary_is_provider_estimated: boolean;
  salary_label_note: string;
  employment_type: string;
  visa_sponsorship_status: string;
  visa_sponsorship_label: string;
  posted_at: string | null;
  closing_at: string | null;
  source_url: string;
  apply_url: string;
  attribution_text: string;
  attribution_url: string;
  last_checked_at: string | null;
  vacancy_status: string;
  semantic_score: number;
  eligibility_status: string;
  recommendation_tier?: string;
  reasons?: string[];
  matched_skills?: string[];
  employer_requirements?: string[];
  statutory_requirements?: RequirementItemLike[];
  met_requirements?: RequirementItemLike[];
  missing_requirements?: RequirementItemLike[];
  unknown_requirements?: RequirementItemLike[];
  is_saved: boolean;
  has_applied_externally: boolean;
  assessment_supported: boolean;
}

export function LiveJobDetailsPage() {
  const { liveJobId } = useParams();
  const navigate = useNavigate();

  const [job, setJob] = useState<LiveJobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingBookmark, setSavingBookmark] = useState(false);

  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackStatus, setTrackStatus] = useState('Applied externally');
  const [trackNotes, setTrackNotes] = useState('');
  const [trackSaving, setTrackSaving] = useState(false);
  const [trackFeedback, setTrackFeedback] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiRequest<LiveJobDetail>(`/live-jobs/${liveJobId}`, { signal: controller.signal })
      .then(setJob)
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load live vacancy details.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [liveJobId]);

  const toggleSave = async () => {
    if (!job) return;
    setSavingBookmark(true);
    try {
      if (job.is_saved) {
        await apiRequest(`/live-jobs/${job.live_job_id}/save`, { method: 'DELETE' });
        setJob({ ...job, is_saved: false });
      } else {
        await apiRequest(`/live-jobs/${job.live_job_id}/save`, { method: 'POST' });
        setJob({ ...job, is_saved: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save live job.');
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleRecordExternalApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job) return;
    setTrackSaving(true);
    setError(null);
    try {
      await apiRequest('/applications/external', {
        method: 'POST',
        body: JSON.stringify({
          live_vacancy_id: job.live_job_id,
          external_title: job.title,
          employer_name: job.organization_name,
          country_iso: job.country_iso,
          jurisdiction_code: job.jurisdiction_code,
          external_url: job.apply_url,
          source_provider: job.attribution_text || 'External Portal',
          status: trackStatus,
          notes: trackNotes,
        }),
      });
      setJob({ ...job, has_applied_externally: true });
      setTrackModalOpen(false);
      setTrackFeedback('Added to My Applications under your self-reported external application log.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save external application log.');
    } finally {
      setTrackSaving(false);
    }
  };

  if (loading) return <LoadingState label="Checking live job details and licensing requirements..." />;
  if (!job) {
    return (
      <div className="space-y-4">
        <Alert tone="danger">{error || 'This live vacancy could not be loaded.'}</Alert>
        <Button variant="outline" onClick={() => navigate('/candidate/jobs')}>
          Back to Find Jobs
        </Button>
      </div>
    );
  }

  const elig = formatEligibilityStatus(job.eligibility_status);

  return (
    <div className="space-y-5 cb-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/candidate/jobs"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0a1f3d]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Find Jobs
        </Link>

        <Button
          variant="outline"
          size="sm"
          disabled={savingBookmark}
          onClick={toggleSave}
          aria-pressed={job.is_saved}
        >
          {job.is_saved ? (
            <>
              <BookmarkCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
              Saved
            </>
          ) : (
            <>
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              Save Job
            </>
          )}
        </Button>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {trackFeedback && (
        <Alert tone="success" title="External application recorded">
          <span>{trackFeedback} </span>
          <Link to="/candidate/applications" className="font-semibold underline">
            Open My Applications
          </Link>
        </Alert>
      )}

      {/* Header Card */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="teal">Live Job</Badge>
          <Badge tone={elig.tone}>{elig.label}</Badge>
          {job.assessment_supported && job.eligibility_status !== 'ASSESSMENT_UNAVAILABLE' && (
            <Badge tone="navy">{formatPct(job.semantic_score)} Job Match</Badge>
          )}
          {job.has_applied_externally && <Badge tone="slate">Self-Logged External App</Badge>}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-semibold text-[#0a1f3d]">{job.title}</h1>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {job.organization_name}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {job.city_region || formatCountryName(job.country_iso)} •{' '}
              {formatJurisdictionLabel(job.jurisdiction_code, job.country_name)}
            </span>
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
          <div>
            <p className="font-medium text-slate-500">Advertised Pay</p>
            <p className="mt-0.5 font-semibold text-[#0a1f3d]">{job.salary_display}</p>
            <p className="text-[11px] text-slate-500">{job.salary_label_note}</p>
          </div>
          <div>
            <p className="font-medium text-slate-500">Experience</p>
            <p className="mt-0.5 font-semibold text-[#0a1f3d]">
              {job.declared_min_experience_years !== null
                ? `${job.declared_min_experience_years}+ year(s)`
                : 'Not specified by employer'}
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-500">Employment & Role</p>
            <p className="mt-0.5 font-semibold text-[#0a1f3d]">
              {job.healthcare_role} • {job.employment_type}
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-500">Visa Policy</p>
            <p className="mt-0.5 font-semibold text-[#0a1f3d]">{job.visa_sponsorship_label}</p>
          </div>
        </div>

        {/* Attribution & Freshness */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            <strong>{job.attribution_text || 'Official External Feed'}</strong>
            {job.last_checked_at && (
              <span> • Recently Updated ({new Date(job.last_checked_at).toLocaleString()})</span>
            )}
          </span>
          {job.closing_at && (
            <span className="inline-flex items-center gap-1 font-medium text-amber-800">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Closes: {job.closing_at.slice(0, 10)}
            </span>
          )}
        </div>

        <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">{job.description}</p>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          <a
            href={job.apply_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0a1f3d] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#13325f]"
          >
            Apply on Original Website
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>

          <Link
            to={`/candidate/career-plan?country=${job.country_iso}&specialty=${encodeURIComponent(job.specialty)}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-800"
          >
            <RouteIcon className="h-4 w-4" aria-hidden="true" />
            View My Career Plan
          </Link>

          <Button
            variant="outline"
            onClick={() => setTrackModalOpen(true)}
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            {job.has_applied_externally ? 'Update External Log' : 'Record External Application'}
          </Button>
        </div>

        <p className="text-xs text-slate-500">
          CareBridge AI redirects you to the official employer portal to apply. We never submit your personal resume or
          documents automatically to third-party sites.
        </p>
      </Card>

      {/* Two Clear Sections: Fit vs Statutory Licensing */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              {job.assessment_supported && job.eligibility_status !== 'ASSESSMENT_UNAVAILABLE'
                ? 'Why This Job Suits You'
                : 'Vacancy & Employer Requirements'}
            </h2>
            <HelpTip label={HEALTHCARE_GLOSSARY.jobMatch.term} text={HEALTHCARE_GLOSSARY.jobMatch.explanation} />
          </div>
          {job.assessment_supported && job.eligibility_status !== 'ASSESSMENT_UNAVAILABLE' && (
            <>
              <p className="text-xs font-medium text-teal-800">
                {formatRecommendationTier(job.recommendation_tier || '')} • {formatPct(job.semantic_score)} Job Match
              </p>
              <p className="text-xs text-slate-500">
                This score reflects how closely your skills and background match the written vacancy — it is not a hiring
                guarantee or confirmation of legal licensing.
              </p>
            </>
          )}

          <div className="space-y-2">
            {(job.reasons || []).map((r, i) => (
              <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                {formatHumanMatchReason(r)}
              </div>
            ))}
          </div>

          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-semibold text-slate-700">Employer-Stated Vacancy Details</p>
            <ul className="space-y-1 text-xs text-slate-600">
              {(job.employer_requirements || []).map((req, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              Professional Licensing & What You Still Need
            </h2>
            <Badge tone={elig.tone}>{elig.label}</Badge>
          </div>
          <p className="text-xs text-slate-600">{elig.summary}</p>

          {!job.assessment_supported || job.eligibility_status === 'ASSESSMENT_UNAVAILABLE' ? (
            <Alert tone="warning" title="Licensing Check Unavailable for This Role or Profile">
              Our personalised healthcare licensing checks currently support <strong>Registered Nurses</strong>. Please verify
              registration directly with the destination healthcare authority for <strong>{job.healthcare_role}</strong>.
            </Alert>
          ) : (
            <>
              {(job.missing_requirements || []).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-amber-800">
                    What You Still Need ({(job.missing_requirements || []).length})
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {(job.missing_requirements || []).map((item, idx) => (
                      <li key={idx} className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
                        {formatRequirementLabel(item)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(job.met_requirements || []).length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-semibold text-emerald-800">
                    Requirements Already Met ({(job.met_requirements || []).length})
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {(job.met_requirements || []).map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{formatRequirementLabel(item)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(job.unknown_requirements || []).length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-xs font-semibold text-slate-600">Needs Verification</p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {(job.unknown_requirements || []).map((u, idx) => (
                      <li key={idx}>• {formatRequirementLabel(u)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Record External Application Modal */}
      <ModalDialog
        open={trackModalOpen}
        onClose={() => setTrackModalOpen(false)}
        title="Record External Application"
      >
        <form onSubmit={handleRecordExternalApp} className="space-y-3">
          <Alert tone="info" title="Personal tracking only">
            Status updates you log here are self-reported by you and are separate from direct CareBridge partner updates.
          </Alert>
          <div>
            <label htmlFor="ext-app-status" className="mb-1 block text-xs font-semibold text-slate-700">
              Current Stage
            </label>
            <select
              id="ext-app-status"
              value={trackStatus}
              onChange={(e) => setTrackStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="Applied externally">Applied externally</option>
              <option value="Following up">Following up</option>
              <option value="Interview invited">Interview invited</option>
              <option value="Offer received">Offer received</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Not selected">Not selected</option>
            </select>
          </div>
          <div>
            <label htmlFor="ext-app-notes" className="mb-1 block text-xs font-semibold text-slate-700">
              Notes (optional)
            </label>
            <textarea
              id="ext-app-notes"
              rows={3}
              value={trackNotes}
              onChange={(e) => setTrackNotes(e.target.value)}
              placeholder="e.g. Submitted application via NHS Trac portal; waiting for shortlisting email."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTrackModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" disabled={trackSaving}>
              {trackSaving ? 'Saving...' : 'Save to My Applications'}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
