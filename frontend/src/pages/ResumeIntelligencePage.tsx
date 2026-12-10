import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import { Alert, Badge, Button, Card, LoadingState, PageIntro, StepTracker } from '@/components/ui';

interface ExtractedResume {
  filename?: string;
  page_count?: number;
  verification_status: string;
  requires_user_review: boolean;
  disclaimer: string;
  profession: string;
  specialization: string;
  years_experience: number;
  qualifications: Array<{ degree_title: string; duration_years: number }>;
  skills: string[];
  certifications: string[];
  language_proficiency: Record<string, string | number>;
  registrations: string[];
  exams_detected: Record<string, boolean>;
  detected_organizations?: string[];
  raw_text_preview: string;
}

interface SampleResume {
  filename: string;
  label: string;
  download_url: string;
}

export function ResumeIntelligencePage() {
  const [samples, setSamples] = useState<SampleResume[]>([]);
  const [extracted, setExtracted] = useState<ExtractedResume | null>(null);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [yearsExp, setYearsExp] = useState<number>(0);
  const [specialization, setSpecialization] = useState<string>('Critical Care & ICU Nursing');
  const [certifications, setCertifications] = useState<string[]>([]);
  const [workSummaryNote, setWorkSummaryNote] = useState<string>('');
  const [ieltsOverall, setIeltsOverall] = useState('');
  const [ieltsListening, setIeltsListening] = useState('');
  const [ieltsReading, setIeltsReading] = useState('');
  const [ieltsWriting, setIeltsWriting] = useState('');
  const [ieltsSpeaking, setIeltsSpeaking] = useState('');
  const [dragging, setDragging] = useState(false);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const populateLangFields = (lp: Record<string, unknown> | undefined) => {
    if (!lp) return;
    setIeltsOverall(lp.IELTS_overall ? String(lp.IELTS_overall) : '');
    setIeltsListening(lp.IELTS_listening ? String(lp.IELTS_listening) : '');
    setIeltsReading(lp.IELTS_reading ? String(lp.IELTS_reading) : '');
    setIeltsWriting(lp.IELTS_writing ? String(lp.IELTS_writing) : '');
    setIeltsSpeaking(lp.IELTS_speaking ? String(lp.IELTS_speaking) : '');
  };

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<{
        specialization: string;
        years_experience: number;
        skills: string[];
        certifications?: string[];
        language_proficiency?: Record<string, unknown>;
        resume_extracted?: ExtractedResume;
      }>('/profiles/me', { signal: controller.signal }),
      apiRequest<SampleResume[]>('/profiles/sample-resumes', { signal: controller.signal }),
    ])
      .then(([prof, sList]) => {
        setSamples(sList);
        setSelectedSkills(prof.skills || []);
        setYearsExp(prof.years_experience || 0);
        setSpecialization(prof.specialization || 'General Nursing');
        setCertifications(prof.certifications || []);
        populateLangFields(prof.language_proficiency);
        if (prof.resume_extracted && prof.resume_extracted.skills) {
          setExtracted(prof.resume_extracted);
          if (prof.resume_extracted.certifications) {
            setCertifications(prof.resume_extracted.certifications);
          }
          if (prof.resume_extracted.language_proficiency) {
            populateLangFields(prof.resume_extracted.language_proficiency);
          }
          if (prof.resume_extracted.detected_organizations?.length) {
            setWorkSummaryNote(prof.resume_extracted.detected_organizations.join(', '));
          }
        }
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load resume tools right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const processFile = async (file: File) => {
    setError(null);
    setStatusMsg(null);
    setSavedConfirmed(false);
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<ExtractedResume>('/profiles/me/resume/extract', {
        method: 'POST',
        body: form,
      });
      setExtracted(res);
      setSelectedSkills(res.skills);
      setYearsExp(res.years_experience);
      setSpecialization(res.specialization);
      setCertifications(res.certifications || []);
      populateLangFields(res.language_proficiency);
      setWorkSummaryNote((res.detected_organizations || []).join(', '));
      setStatusMsg(
        'Resume scanned. Review and edit any field below — your existing profile stays untouched until you click Confirm and Save Profile.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not read that PDF file. Please ensure it is a text-based PDF under 10 MB.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const mergedLang: Record<string, string | number> = {
        ...(extracted?.language_proficiency || {}),
      };
      if (ieltsOverall) mergedLang.IELTS_overall = Number(ieltsOverall);
      if (ieltsListening) mergedLang.IELTS_listening = Number(ieltsListening);
      if (ieltsReading) mergedLang.IELTS_reading = Number(ieltsReading);
      if (ieltsWriting) mergedLang.IELTS_writing = Number(ieltsWriting);
      if (ieltsSpeaking) mergedLang.IELTS_speaking = Number(ieltsSpeaking);

      await apiRequest('/profiles/me', {
        method: 'PUT',
        body: JSON.stringify({
          specialization,
          years_experience: yearsExp,
          skills: selectedSkills,
          language_proficiency: mergedLang,
          certifications: certifications.map((c) => ({ name: c, issuing_body: '', issue_year: null })),
          mark_resume_reviewed: true,
        }),
      });
      setSavedConfirmed(true);
      setStatusMsg(
        'Your reviewed resume details are now saved to your profile. Self-reported entries remain unverified until reviewed in My Documents.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your reviewed details.');
    } finally {
      setSaving(false);
    }
  };

  const toggleSkill = (sk: string) => {
    setSelectedSkills((prev) => (prev.includes(sk) ? prev.filter((s) => s !== sk) : [...prev, sk]));
  };

  if (loading) return <LoadingState label="Preparing My Resume upload and review workspace..." />;

  const trackerSteps = [
    { key: 'up', label: '1. Upload PDF', state: (extracted ? 'done' : 'current') as 'done' | 'current' },
    { key: 'rev', label: '2. Review & Edit', state: (savedConfirmed ? 'done' : extracted ? 'current' : 'todo') as 'done' | 'current' | 'todo' },
    { key: 'save', label: '3. Profile Saved', state: (savedConfirmed ? 'done' : 'todo') as 'done' | 'todo' },
  ];

  return (
    <div className="space-y-5 cb-fade-in">
      <PageIntro
        title="My Resume"
        description="Upload your PDF resume to extract your qualifications, clinical skills, IELTS bands, and experience automatically."
        nextStep="Drop a PDF resume (or download a sample PDF), review the extracted fields, and click Confirm and Save Profile."
        actions={
          <Link to="/candidate/jobs">
            <Button variant="outline" size="sm">
              Find Matching Jobs <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      <StepTracker steps={trackerSteps} label="Resume upload progress" />

      {error && (
        <Alert tone="danger" title="Could Not Process Resume">
          {error}
        </Alert>
      )}
      {statusMsg && (
        <Alert tone="success" title="Resume Update">
          {statusMsg}
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Step 1: Upload Your PDF Resume</h2>
            <ol className="list-decimal pl-4 text-xs text-slate-600 space-y-1">
              <li>Use a standard text-based <code>.pdf</code> file under 10 MB.</li>
              <li>Review every extracted field on the right before saving — nothing overwrites automatically.</li>
            </ol>
          </div>

          <label
            htmlFor="resume-pdf-upload"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-teal-700 bg-teal-100/60'
                : 'border-teal-600/40 bg-teal-50/40 hover:bg-teal-50'
            }`}
          >
            <Upload className="h-7 w-7 text-teal-700" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#0a1f3d]">
              {uploading ? 'Analyzing your resume...' : 'Drag & drop PDF here, or tap to choose a file'}
            </span>
            <span className="text-xs text-slate-500">
              Processed locally for privacy — your file stays inside CareBridge AI
            </span>
            <input
              id="resume-pdf-upload"
              type="file"
              accept=".pdf,application/pdf"
              disabled={uploading}
              onChange={handleFileInput}
              className="visually-hidden"
            />
          </label>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-teal-900">
                <span>Reading PDF &amp; detecting clinical skills...</span>
              </div>
              <progress className="h-2 w-full overflow-hidden rounded-full accent-teal-700" />
            </div>
          )}

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">Sample Resumes for Testing</h3>
            <p className="text-xs text-slate-600">
              Download a sample PDF below and drop it into the box above to test extraction:
            </p>
            <div className="space-y-2">
              {samples.map((s) => (
                <a
                  key={s.filename}
                  href={s.download_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-[#0a1f3d] hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    {s.label.replace('(Synthetic Demo)', '(Sample PDF)')}
                  </span>
                  <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Step 2: Review &amp; Edit Extracted Details</h2>
            {extracted && (
              <Badge tone={savedConfirmed ? 'emerald' : 'amber'}>
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {savedConfirmed ? 'Saved (Self-Reported)' : 'Pending Confirmation'}
              </Badge>
            )}
          </div>

          {!extracted ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
              Upload a PDF resume on the left to review your extracted qualification summary, clinical skills, IELTS component
              scores, work experience, and certifications before saving.
            </div>
          ) : (
            <form onSubmit={handleConfirmSave} className="space-y-4">
              <Alert tone="warning" title="Protected Profile Safeguard">
                Review these extracted details and make any corrections needed. Your profile is only updated when you click{' '}
                <strong>Confirm and Save Profile</strong>.
              </Alert>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-[#0a1f3d]">Extracted Qualification Summary</p>
                {extracted.qualifications.length > 0 ? (
                  <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                    {extracted.qualifications.map((q) => (
                      <li key={q.degree_title}>
                        {q.degree_title} ({q.duration_years} yrs)
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-600">No nursing degree keywords detected — you can add it in My Profile.</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="review-spec" className="mb-1 block text-xs font-semibold text-slate-700">
                    Primary Clinical Specialisation
                  </label>
                  <input
                    id="review-spec"
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="review-years" className="mb-1 block text-xs font-semibold text-slate-700">
                    Work Experience (Years)
                  </label>
                  <input
                    id="review-years"
                    type="number"
                    step="0.5"
                    min={0}
                    max={50}
                    value={yearsExp}
                    onChange={(e) => setYearsExp(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Editable Extracted IELTS Components */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-xs font-semibold text-[#0a1f3d]">Extracted IELTS Academic Bands (Editable)</p>
                <div className="grid gap-2 grid-cols-2 sm:grid-cols-5">
                  {[
                    { id: 'rev-ov', label: 'Overall', val: ieltsOverall, set: setIeltsOverall },
                    { id: 'rev-l', label: 'Listening', val: ieltsListening, set: setIeltsListening },
                    { id: 'rev-r', label: 'Reading', val: ieltsReading, set: setIeltsReading },
                    { id: 'rev-w', label: 'Writing', val: ieltsWriting, set: setIeltsWriting },
                    { id: 'rev-s', label: 'Speaking', val: ieltsSpeaking, set: setIeltsSpeaking },
                  ].map((f) => (
                    <div key={f.id}>
                      <label htmlFor={f.id} className="mb-0.5 block text-[11px] font-medium text-slate-700">
                        {f.label}
                      </label>
                      <input
                        id={f.id}
                        type="number"
                        step="0.5"
                        min={0}
                        max={9}
                        value={f.val}
                        onChange={(e) => f.set(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {workSummaryNote && (
                <div className="rounded-xl border border-slate-200 p-3 text-xs">
                  <p className="font-semibold text-slate-800">Hospitals / Organizations Mentioned</p>
                  <p className="mt-0.5 text-slate-600">{workSummaryNote}</p>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Extracted Clinical Skills (tap any pill to include or remove)
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...extracted.skills, ...selectedSkills])).map((sk) => {
                    const active = selectedSkills.includes(sk);
                    return (
                      <button
                        key={sk}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSkill(sk)}
                        className={`min-h-9 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'border-teal-700 bg-teal-50 text-teal-900'
                            : 'border-slate-300 bg-white text-slate-500'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {sk}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
                <label htmlFor="review-certs" className="block font-semibold text-slate-800">
                  Certifications (comma-separated)
                </label>
                <input
                  id="review-certs"
                  type="text"
                  value={certifications.join(', ')}
                  onChange={(e) =>
                    setCertifications(
                      e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="e.g. BLS, ACLS"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <Button type="submit" variant="secondary" disabled={saving}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Saving Profile...' : 'Confirm and Save Profile'}
                </Button>
                <Link to="/candidate/jobs">
                  <Button variant="primary">
                    Find Matching Jobs <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
