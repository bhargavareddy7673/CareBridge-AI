import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle2, FileWarning, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, LoadingState, ModalDialog, PageIntro } from '@/components/ui';

interface AdminOverview {
  users_total: number;
  profiles_total: number;
  profiles_synthetic: number;
  organizations_total: number;
  organizations_pending: number;
  jobs_total: number;
  jobs_flagged: number;
  applications_total: number;
  credentials_pending: number;
  regulatory_nodes_total: number;
  audit_logs_total: number;
}

interface AdminOrg {
  id: number;
  name: string;
  country_iso: string;
  org_type: string;
  contact_email: string;
  verification_status: string;
  is_synthetic: boolean;
}

interface AdminCred {
  id: number;
  candidate_name: string;
  title: string;
  credential_type: string;
  sha256_hash: string;
  status: string;
  uploaded_at: string;
}

interface FlaggedJob {
  id: number;
  title: string;
  organization_name: string;
  status: string;
  fraud_risk_score: number;
  fraud_risk_level: string;
  fraud_flags: Array<{ title: string; explanation?: string; detail?: string }>;
}

interface AuditEntry {
  id: number;
  action: string;
  resource_type: string;
  resource_id: string;
  created_at: string;
}

interface AdminLiveSourcesPayload {
  sync_interval_hours: number;
  live_sync_enabled: boolean;
  vacancy_counts: { active: number; expired: number; withdrawn: number };
  providers: Array<{
    provider_key: string;
    display_name: string;
    country_coverage: string;
    is_configured: boolean;
    is_enabled: boolean;
    last_attempt_at: string | null;
    last_success_at: string | null;
    last_status: string;
    last_error: string;
    active_count: number;
    daily_requests_used: number;
    daily_quota_limit: number | null;
    attribution_text: string;
    attribution_url: string;
  }>;
  credential_setup_guide: Array<{
    provider: string;
    env_vars: string[];
    cost: string;
  }>;
}

export function AdminDashboardPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [creds, setCreds] = useState<AdminCred[]>([]);
  const [flagged, setFlagged] = useState<FlaggedJob[]>([]);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [liveSources, setLiveSources] = useState<AdminLiveSourcesPayload | null>(null);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [activeTab, setActiveTab] = useState<'orgs' | 'creds' | 'fraud' | 'audit' | 'live'>('creds');

  const [reviewCred, setReviewCred] = useState<AdminCred | null>(null);
  const [reviewStatus, setReviewStatus] = useState('Reviewed');
  const [reviewComment, setReviewComment] = useState('');
  const [extRef, setExtRef] = useState('');

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      apiRequest<AdminOverview>('/admin/overview'),
      apiRequest<AdminOrg[]>('/admin/organizations'),
      apiRequest<AdminCred[]>('/admin/credentials'),
      apiRequest<FlaggedJob[]>('/admin/flagged-jobs'),
      apiRequest<AuditEntry[]>('/admin/audit-logs?limit=25'),
      apiRequest<AdminLiveSourcesPayload>('/admin/live-sources'),
    ])
      .then(([ov, o, c, f, l, ls]) => {
        setOverview(ov);
        setOrgs(o);
        setCreds(c);
        setFlagged(f);
        setLogs(l);
        setLiveSources(ls);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load admin console.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleVerifyOrg = async (orgId: number, status: 'verified' | 'rejected') => {
    await apiRequest(`/admin/organizations/${orgId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({
        verification_status: status,
        verification_notes: `Admin review set status to ${status}.`,
      }),
    });
    setStatusMsg(`Organization #${orgId} marked ${status}.`);
    loadAll();
  };

  const handleResolveJob = async (jobId: number, status: 'open' | 'closed') => {
    await apiRequest(`/jobs/${jobId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setStatusMsg(`Flagged listing #${jobId} updated to ${status}.`);
    loadAll();
  };

  const handleSubmitCredReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewCred) return;
    setError(null);
    try {
      await apiRequest(`/admin/credentials/${reviewCred.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          new_status: reviewStatus,
          comment: reviewComment,
          external_reference: extRef,
        }),
      });
      setReviewCred(null);
      setReviewComment('');
      setExtRef('');
      setStatusMsg('Credential review recorded in audit log.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit credential review.');
    }
  };

  const handleRefreshLiveSources = async (providerKey?: string) => {
    setRefreshingLive(true);
    setError(null);
    try {
      await apiRequest('/admin/live-sources/refresh', {
        method: 'POST',
        body: JSON.stringify({
          force: true,
          provider_key: providerKey || null,
          include_workforce_stats: true,
        }),
      });
      setStatusMsg('Live data synchronization completed.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh live sources.');
    } finally {
      setRefreshingLive(false);
    }
  };

  if (loading || !overview) return <LoadingState label="Loading CareBridge AI Administration Console..." />;

  return (
    <div className="space-y-6">
      <PageIntro
        title="Administrator Governance Console"
        description="Review submitted candidate documents, moderate flagged job listings, verify employer organizations, and inspect security audit events."
        nextStep="Choose a queue tab below to review items, or open the Technical Evaluation Dashboard for AI benchmark metrics."
        actions={
          <Link to="/admin/ai-evaluation">
            <Button variant="secondary">
              <BarChart3 className="h-4 w-4" />
              Technical Evaluation Dashboard
            </Button>
          </Link>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Profiles (Synthetic)</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d]">
            {overview.profiles_total} <span className="text-xs font-normal text-slate-500">({overview.profiles_synthetic} synthetic)</span>
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Orgs Pending Review</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{overview.organizations_pending}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Flagged Job Listings</p>
          <p className="mt-1 text-2xl font-bold text-rose-700">{overview.jobs_flagged}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Audit Events Logged</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d]">{overview.audit_logs_total}</p>
        </Card>
      </div>

      {/* Queue Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist" aria-label="Admin queues">
        {[
          { id: 'creds', label: `Credential Review (${creds.length})` },
          { id: 'fraud', label: `Flagged Listings (${flagged.length})` },
          { id: 'orgs', label: `Organizations (${orgs.length})` },
          { id: 'live', label: `Live Sources (${liveSources?.vacancy_counts.active ?? 0})` },
          { id: 'audit', label: `Audit Logs (${logs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
              activeTab === t.id ? 'bg-[#0a1f3d] text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'creds' && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Candidate Credential Verification Queue</h2>
          {creds.length === 0 ? (
            <p className="text-sm text-slate-600">No credentials uploaded yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {creds.map((c) => (
                <div key={c.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{c.title} — {c.candidate_name}</p>
                    <p className="font-mono text-[11px] text-slate-500">SHA-256: {c.sha256_hash}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={c.status === 'Externally verified' ? 'emerald' : 'amber'}>{c.status}</Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setReviewCred(c);
                        setReviewStatus('Reviewed');
                      }}
                    >
                      Review Credential
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'fraud' && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Flagged Recruitment Listings (Risk Screening Queue)</h2>
          <div className="divide-y divide-slate-200">
            {flagged.slice(0, 20).map((f) => (
              <div key={f.id} className="py-3 space-y-2">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{f.title}</p>
                    <p className="text-xs text-slate-600">{f.organization_name} • Score: {f.fraud_risk_score}</p>
                  </div>
                  <div className="flex gap-2">
                    <Badge tone="rose">
                      <FileWarning className="h-3 w-3" /> {f.status} ({f.fraud_risk_level})
                    </Badge>
                    <Button variant="outline" size="sm" onClick={() => handleResolveJob(f.id, 'closed')}>
                      Close Listing
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleResolveJob(f.id, 'open')}>
                      Clear &amp; Reopen
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-rose-900">
                  Signals: {f.fraud_flags.map((fl) => fl.title).join(' | ')}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {activeTab === 'orgs' && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Organization Verification Registry</h2>
          <div className="divide-y divide-slate-200">
            {orgs.map((o) => (
              <div key={o.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                <div>
                  <p className="font-semibold text-slate-900">{o.name}</p>
                  <p className="text-xs text-slate-600">
                    {o.org_type} • {o.country_iso} • {o.contact_email}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={o.verification_status === 'verified' ? 'emerald' : 'amber'}>
                    {o.verification_status}
                  </Badge>
                  <Button variant="outline" size="sm" onClick={() => handleVerifyOrg(o.id, 'verified')}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleVerifyOrg(o.id, 'rejected')}>
                    <ShieldAlert className="h-3.5 w-3.5" /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {activeTab === 'live' && liveSources && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#0a1f3d]">Live Vacancy &amp; Workforce Data Providers</h2>
              <p className="text-xs text-slate-600">
                Active cached jobs: <strong>{liveSources.vacancy_counts.active}</strong> • Expired:{' '}
                {liveSources.vacancy_counts.expired} • Withdrawn: {liveSources.vacancy_counts.withdrawn} • Interval: every{' '}
                {liveSources.sync_interval_hours}h
              </p>
            </div>
            <Button variant="secondary" size="sm" disabled={refreshingLive} onClick={() => handleRefreshLiveSources()}>
              <RefreshCw className={`h-4 w-4 ${refreshingLive ? 'animate-spin' : ''}`} aria-hidden="true" />
              {refreshingLive ? 'Syncing...' : 'Refresh Enabled Sources'}
            </Button>
          </div>

          <div className="divide-y divide-slate-200">
            {liveSources.providers.map((p) => (
              <div key={p.provider_key} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900">
                    {p.display_name} <span className="text-xs font-normal text-slate-500">({p.country_coverage})</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Active rows: {p.active_count} • Last success:{' '}
                    {p.last_success_at ? new Date(p.last_success_at).toLocaleString() : 'Not synced yet'}
                    {p.daily_quota_limit ? ` • Quota today: ${p.daily_requests_used}/${p.daily_quota_limit}` : ''}
                  </p>
                  {p.last_error && <p className="text-xs text-rose-700">{p.last_error}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      p.last_status === 'ok' || p.last_status === 'ready'
                        ? 'emerald'
                        : p.last_status === 'not_configured'
                        ? 'slate'
                        : 'amber'
                    }
                  >
                    {p.last_status}
                  </Badge>
                  {p.is_configured && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={refreshingLive}
                      onClick={() => handleRefreshLiveSources(p.provider_key)}
                    >
                      Sync
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
            <p className="font-semibold text-[#0a1f3d]">Environment Setup Reference (Zero Secrets Stored in Code)</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {liveSources.credential_setup_guide.map((g) => (
                <div key={g.provider} className="rounded-lg border border-slate-200 bg-white p-2.5">
                  <p className="font-semibold text-slate-800">{g.provider}</p>
                  <p className="font-mono text-[11px] text-teal-800">{g.env_vars.join(', ')}</p>
                  <p className="text-slate-600 mt-0.5">{g.cost}</p>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {activeTab === 'audit' && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Recent Security &amp; Governance Audit Logs</h2>
          <div className="overflow-x-auto">
            <table className="responsive-table w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500">
                <tr>
                  <th scope="col" className="py-2 pr-3">Action</th>
                  <th scope="col" className="py-2 pr-3">Resource</th>
                  <th scope="col" className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td data-label="Action" className="py-2 pr-3 font-mono font-semibold text-[#0a1f3d]">{l.action}</td>
                    <td data-label="Resource" className="py-2 pr-3">{l.resource_type} #{l.resource_id}</td>
                    <td data-label="Timestamp" className="py-2 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ModalDialog open={Boolean(reviewCred)} onClose={() => setReviewCred(null)} title={`Audit Credential: ${reviewCred?.title || ''}`}>
        <form onSubmit={handleSubmitCredReview} className="space-y-3">
          <div>
            <label htmlFor="cred-rev-status" className="mb-1 block text-xs font-semibold text-slate-700">New Verification Status</label>
            <select
              id="cred-rev-status"
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="Pending review">Pending review</option>
              <option value="Additional evidence requested">Additional evidence requested</option>
              <option value="Reviewed">Reviewed (Internal File Check Only)</option>
              <option value="Externally verified">Externally verified (Requires Authority Reference)</option>
              <option value="Rejected">Rejected with reason</option>
            </select>
          </div>
          {reviewStatus === 'Externally verified' && (
            <div>
              <label htmlFor="cred-ext-ref" className="mb-1 block text-xs font-semibold text-slate-700">
                External Verification Reference (DataFlow / NMC / Authority ID)
              </label>
              <input
                id="cred-ext-ref"
                required
                value={extRef}
                onChange={(e) => setExtRef(e.target.value)}
                placeholder="e.g. DATAFLOW-PSV-2026-9941"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          <div>
            <label htmlFor="cred-rev-comment" className="mb-1 block text-xs font-semibold text-slate-700">Reviewer Audit Note</label>
            <textarea
              id="cred-rev-comment"
              required
              minLength={3}
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setReviewCred(null)}>Cancel</Button>
            <Button type="submit" variant="secondary">Record Auditable Review</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
