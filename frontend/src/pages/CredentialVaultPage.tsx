import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, ShieldAlert, Upload } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, DisclosureSection, EmptyState, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import { HEALTHCARE_GLOSSARY } from '@/lib/carebridgeLabels';

interface CredentialItem {
  id: number;
  title: string;
  credential_type: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  sha256_hash: string;
  status: string;
  uploaded_at: string;
  reviews: Array<{
    id: number;
    previous_status: string;
    new_status: string;
    comment: string;
    external_reference: string;
    reviewed_at: string;
  }>;
}

export function CredentialVaultPage() {
  const [items, setItems] = useState<CredentialItem[]>([]);
  const [title, setTitle] = useState('');
  const [credType, setCredType] = useState('Nursing Degree');
  const [file, setFile] = useState<File | null>(null);
  const [integrityResults, setIntegrityResults] = useState<Record<number, { integrity_intact: boolean; notice: string }>>({});
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadCredentials = () => {
    setLoading(true);
    apiRequest<CredentialItem[]>('/trust/credentials/me')
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your documents right now.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCredentials();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append('title', title);
      form.append('credential_type', credType);
      form.append('file', file);
      await apiRequest('/trust/credentials/upload', { method: 'POST', body: form });
      setTitle('');
      setFile(null);
      setStatusMsg('Document uploaded securely and queued for reviewer verification.');
      loadCredentials();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload this document. Use PDF, PNG, or JPEG under 10 MB.');
    } finally {
      setUploading(false);
    }
  };

  const checkIntegrity = async (id: number) => {
    try {
      const res = await apiRequest<{ integrity_intact: boolean; notice: string }>(`/trust/credentials/${id}/integrity`);
      setIntegrityResults((prev) => ({ ...prev, [id]: res }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify document integrity right now.');
    }
  };

  if (loading) return <LoadingState label="Loading My Documents..." />;

  return (
    <div className="space-y-6">
      <PageIntro
        title="My Documents"
        description="Safely store copies of your nursing degree, active license, Good Standing certificate, and exam results."
        nextStep="Upload supporting documents on the left to queue them for review and track their verification status."
      />

      <Alert tone="warning" title="Document Upload vs. Official Authority Verification">
        <span className="inline-flex flex-wrap items-center gap-1">
          <span>
            Uploading a document protects it against tampering, but does not automatically verify it with a nursing council.
            Official verification requires human review and issuing-authority confirmation (such as DataFlow or NMC).
          </span>
          <HelpTip label={HEALTHCARE_GLOSSARY.docIntegrity.term} text={HEALTHCARE_GLOSSARY.docIntegrity.explanation} />
        </span>
      </Alert>

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-semibold text-[#0a1f3d]">Upload a Document</h2>
          <form onSubmit={handleUpload} className="space-y-3">
            <div>
              <label htmlFor="cred-title" className="mb-1 block text-xs font-semibold text-slate-700">
                Document Name
              </label>
              <input
                id="cred-title"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. BSc Nursing Degree Certificate"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cred-type" className="mb-1 block text-xs font-semibold text-slate-700">
                Document Category
              </label>
              <select
                id="cred-type"
                value={credType}
                onChange={(e) => setCredType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Nursing Degree">Nursing Degree / Diploma</option>
                <option value="License">Active Nursing Council License</option>
                <option value="Good Standing">Certificate of Good Standing (CGS)</option>
                <option value="Language Certificate">Language Test Score (IELTS / OET / German)</option>
                <option value="Exam Result">Exam Result (CBT / OSCE / Prometric)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cred-file" className="mb-1 block text-xs font-semibold text-slate-700">
                Select File (PDF, PNG, or JPEG — Max 10 MB)
              </label>
              <input
                id="cred-file"
                type="file"
                required
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <Button type="submit" variant="secondary" disabled={uploading || !file} className="w-full">
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading Document...' : 'Upload Document'}
            </Button>
          </form>
        </Card>

        <div className="lg:col-span-7 space-y-4">
          {items.length === 0 ? (
            <EmptyState
              title="No documents uploaded yet"
              description="Upload a degree, nursing license, or language certificate on the left to keep your records organized and ready for review."
            />
          ) : (
            items.map((cred) => {
              const integ = integrityResults[cred.id];
              const tone =
                cred.status === 'Externally verified'
                  ? 'emerald'
                  : cred.status === 'Reviewed'
                  ? 'teal'
                  : cred.status === 'Rejected'
                  ? 'rose'
                  : 'amber';
              return (
                <Card key={cred.id} className="space-y-3">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div>
                      <h3 className="text-base font-semibold text-[#0a1f3d]">{cred.title}</h3>
                      <p className="text-xs text-slate-600">
                        {cred.credential_type} • {cred.original_filename} ({Math.max(1, Math.round(cred.file_size_bytes / 1024))} KB)
                      </p>
                    </div>
                    <Badge tone={tone}>{cred.status}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Uploaded on {new Date(cred.uploaded_at).toLocaleDateString()}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => checkIntegrity(cred.id)}>
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Check File Has Not Changed
                    </Button>
                  </div>

                  {integ && (
                    <Alert tone={integ.integrity_intact ? 'success' : 'danger'}>
                      {integ.integrity_intact
                        ? 'File check passed: this file has not been altered since upload. (Official licensing verification still requires reviewer approval.)'
                        : 'Warning: this file does not match its original upload record.'}
                    </Alert>
                  )}

                  <DisclosureSection summary="View tamper-protection record (SHA-256)">
                    <p className="font-mono text-[11px] break-all text-slate-700">{cred.sha256_hash}</p>
                  </DisclosureSection>

                  {cred.reviews.length > 0 && (
                    <div className="border-t border-slate-200 pt-2.5 text-xs space-y-1">
                      <p className="font-semibold text-slate-700">Reviewer Updates</p>
                      {cred.reviews.map((r) => (
                        <div key={r.id} className="flex items-start gap-2 text-slate-600">
                          {r.new_status === 'Rejected' ? (
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
                          ) : (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                          )}
                          <span>
                            <strong>{r.previous_status} → {r.new_status}:</strong> {r.comment}
                            {r.external_reference ? ` (Authority Ref: ${r.external_reference})` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
