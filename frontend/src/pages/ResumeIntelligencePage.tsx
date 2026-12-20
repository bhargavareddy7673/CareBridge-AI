import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  FolderGit2,
  GraduationCap,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  DisclosureSection,
  LoadingState,
  PageIntro,
  StepTracker,
} from '@/components/ui';

const PROFESSIONS = [
  'Registered Nurse',
  'Doctor',
  'Pharmacist',
  'Physiotherapist',
  'Laboratory Technician',
  'Other Healthcare Professional',
  'Engineering / Technology',
  'Other Profession',
  'Unknown or Insufficient Information',
] as const;

interface ExtractedQualification {
  degree_title: string;
  institution?: string;
  duration_years: number;
  completion_year?: number | null;
  is_nursing_degree?: boolean;
  verification_status?: string;
}

interface ExtractedResume {
  filename?: string;
  page_count?: number;
  verification_status: string;
  requires_user_review: boolean;
  disclaimer: string;
  user_message?: string;
  candidate_name?: string;
  profession: string;
  profession_confidence?: string;
  profession_evidence?: string[];
  requires_profession_confirmation?: boolean;
  domain_supported_for_licensing?: boolean;
  specialization: string;
  specializations?: string[];
  years_experience: number | null;
  experience_status?: 'not_specified' | 'none_stated' | 'specified';
  qualifications: ExtractedQualification[];
  nursing_qualifications?: ExtractedQualification[];
  institutions?: string[];
  work_experience_entries?: Array<{ summary: string; is_clinical?: boolean }>;
  projects?: string[];
  skills: string[];
  clinical_skills?: string[];
  technical_skills?: string[];
  general_skills?: string[];
  certifications: string[];
  other_certifications?: string[];
  language_proficiency: Record<string, string | number>;
  registrations: string[];
  exams_detected: Record<string, boolean>;
  employers?: string[];
  detected_organizations?: string[];
  raw_text_preview: string;
}

interface SampleResume {
  filename: string;
  label: string;
  download_url: string;
}

export function ResumeIntelligencePage() {
  const { refreshUser } = useAuth();
  const [samples, setSamples] = useState<SampleResume[]>([]);
  const [extracted, setExtracted] = useState<ExtractedResume | null>(null);
  const [candidateName, setCandidateName] = useState<string>('');
  const [profession, setProfession] = useState<string>('');
  const [specialization, setSpecialization] = useState<string>('');
  const [yearsExpInput, setYearsExpInput] = useState<string>('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [certifications, setCertifications] = useState<string[]>([]);
  const [employersList, setEmployersList] = useState<string[]>([]);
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
        display_name?: string;
        profession?: string;
        specialization?: string;
        years_experience?: number | null;
        skills?: string[];
        certifications?: string[];
        language_proficiency?: Record<string, unknown>;
        resume_extracted?: ExtractedResume;
      }>('/profiles/me', { signal: controller.signal }),
      apiRequest<SampleResume[]>('/profiles/sample-resumes', { signal: controller.signal }),
    ])
      .then(([prof, sList]) => {
        setSamples(sList);
        setCandidateName(prof.display_name || '');
        setProfession(prof.profession || '');
        setSelectedSkills(prof.skills || []);
        setYearsExpInput(
          prof.years_experience === null || prof.years_experience === undefined
            ? ''
            : String(prof.years_experience)
        );
        setSpecialization(prof.specialization || '');
        setCertifications(prof.certifications || []);
        populateLangFields(prof.language_proficiency);
        if (prof.resume_extracted && prof.resume_extracted.profession) {
          const rx = prof.resume_extracted;
          setExtracted(rx);
          if (rx.candidate_name && !prof.display_name) setCandidateName(rx.candidate_name);
          if (rx.profession) setProfession(rx.profession);
          setSpecialization(rx.specialization || prof.specialization || '');
          setSelectedSkills(rx.skills || prof.skills || []);
          setYearsExpInput(
            rx.years_experience === null || rx.years_experience === undefined
              ? prof.years_experience === null || prof.years_experience === undefined
                ? ''
                : String(prof.years_experience)
              : String(rx.years_experience)
          );
          if (rx.certifications) {
            setCertifications(rx.certifications);
          }
          if (rx.language_proficiency) {
            populateLangFields(rx.language_proficiency);
          }
          setEmployersList(rx.employers || rx.detected_organizations || []);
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
      let uploadBody: Blob = file;
      if (typeof file.arrayBuffer === 'function') {
        try {
          const buffer = await file.arrayBuffer();
          uploadBody = new Blob([buffer], { type: file.type || 'application/pdf' });
        } catch {
          setStatusMsg(
            'Unable to read the selected PDF from your device. Please save it to local Downloads and try again.',
          );
          setUploading(false);
          return;
        }
      }
      const form = new FormData();
      form.append('file', uploadBody, file.name);
      const res = await apiRequest<ExtractedResume>('/profiles/me/resume/extract', {
        method: 'POST',
        body: form,
      });
      setExtracted(res);
      if (res.candidate_name) setCandidateName(res.candidate_name);
      setProfession(res.profession || 'Unknown or Insufficient Information');
      setSelectedSkills(res.skills || []);
      setYearsExpInput(
        res.years_experience === null || res.years_experience === undefined
          ? ''
          : String(res.years_experience)
      );
      setSpecialization(res.specialization || '');
      setCertifications(res.certifications || []);
      populateLangFields(res.language_proficiency);
      setEmployersList(res.employers || res.detected_organizations || []);
      setStatusMsg(
        res.user_message ||
          'Your resume was successfully analysed. Review every detail below — your profile stays untouched until you click Confirm and Save Profile.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'We could not read that PDF file. Please ensure it is a text-based PDF under 10 MB.'
      );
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

      const parsedYears =
        yearsExpInput.trim() === '' ? null : Math.max(0, Math.min(50, Number(yearsExpInput)));

      const payload: Record<string, unknown> = {
        profession: profession || 'Unknown or Insufficient Information',
        specialization: specialization.trim(),
        years_experience: Number.isNaN(parsedYears as number) ? null : parsedYears,
        skills: selectedSkills,
        language_proficiency: mergedLang,
        certifications: certifications.map((c) => ({ name: c, issuing_body: '', issue_year: null })),
        mark_resume_reviewed: true,
      };
      if (candidateName.trim()) {
        payload.display_name = candidateName.trim();
      }
      if (extracted?.qualifications && extracted.qualifications.length > 0) {
        payload.qualifications = extracted.qualifications.map((q) => ({
          degree_title: q.degree_title,
          institution: q.institution || '',
          country: '',
          completion_year: q.completion_year ?? null,
          duration_years: q.duration_years || 3.0,
        }));
      }

      await apiRequest('/profiles/me', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      await refreshUser();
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

  if (loading) return <LoadingState label="Loading resume tools..." />;

  const activeStep = savedConfirmed ? 3 : extracted ? 2 : 1;
  const activeProfession = profession || extracted?.profession || 'Unknown or Insufficient Information';
  const isRegisteredNurse = activeProfession === 'Registered Nurse';
  const nursingQualCount =
    extracted?.nursing_qualifications?.length ??
    (extracted?.qualifications || []).filter((q) => q.is_nursing_degree).length;
  const technicalSkills = extracted?.technical_skills || [];
  const generalSkills = extracted?.general_skills || [];
  const hasAnyIelts = Boolean(ieltsOverall || ieltsListening || ieltsReading || ieltsWriting || ieltsSpeaking);

  return (
    <div className="space-y-6 cb-fade-in">
      <PageIntro
        title="My Resume"
        description="Upload your PDF resume to extract your qualifications, skills, work experience, and domain information automatically."
        nextStep="Upload your own PDF or test with a sample resume, confirm your profession and extracted details, and click Confirm and Save Profile."
      />

      <StepTracker
        steps={[
          {
            key: 'upload',
            label: 'Upload PDF Resume',
            state: activeStep > 1 ? 'done' : 'current',
          },
          {
            key: 'review',
            label: 'Review Extracted Details',
            state: activeStep > 2 ? 'done' : activeStep === 2 ? 'current' : 'todo',
          },
          {
            key: 'save',
            label: 'Confirm & Save Profile',
            state: savedConfirmed ? 'done' : activeStep === 3 ? 'current' : 'todo',
          },
        ]}
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && (
        <Alert tone="success" title={extracted ? 'Your resume was successfully analysed.' : undefined}>
          {statusMsg}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Upload + Samples Column */}
        <Card className="lg:col-span-5 space-y-5 h-fit">
          <div>
            <h2 className="text-lg font-semibold text-[#0a1f3d]">1. Upload Resume PDF</h2>
            <p className="mt-1 text-xs text-slate-600">
              Drag and drop a text-based PDF resume (maximum 10 MB), or select a file from your device. Your existing profile is not overwritten until you confirm.
            </p>
          </div>

          <label
            htmlFor="resume-file-input"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
              dragging
                ? 'border-teal-600 bg-teal-50'
                : 'border-teal-600/40 bg-teal-50/40 hover:bg-teal-50/80'
            }`}
          >
            <Upload className="mb-2 h-8 w-8 text-teal-700" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#0a1f3d]">
              {dragging ? 'Drop PDF here' : 'Drag & drop PDF resume here'}
            </span>
            <span className="mt-1 text-xs text-slate-600">or click to browse from your computer</span>
            <input
              id="resume-file-input"
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileInput}
              disabled={uploading}
              className="visually-hidden"
            />
          </label>

          {uploading && (
            <div className="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
              <div>
                <p className="font-medium">Analysing your resume...</p>
                <p className="text-xs text-teal-800">Identifying profession, education, skills, and work history.</p>
              </div>
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sample Nursing Resumes for Testing
            </p>
            <p className="text-xs text-slate-600">
              Download any sample PDF below and upload it above to test nursing qualification extraction:
            </p>
            <div className="space-y-2">
              {samples.map((s) => (
                <a
                  key={s.filename}
                  href={s.download_url}
                  download={s.filename}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-teal-50 hover:border-teal-300"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    {s.label}
                  </span>
                  <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </Card>

        {/* Review & Confirm Column */}
        <Card className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#0a1f3d]">2. Review Extracted Information</h2>
              <p className="text-xs text-slate-600">
                Verify your detected profession, qualifications, skills, and experience before saving.
              </p>
            </div>
            {extracted && (
              <Badge tone="amber">
                <ShieldAlert className="mr-1 h-3 w-3" aria-hidden="true" />
                Draft Pending Your Confirmation
              </Badge>
            )}
          </div>

          {!extracted ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
              Upload a PDF resume on the left to review your detected profession, education, skills, projects, and work experience before saving.
            </div>
          ) : (
            <form onSubmit={handleConfirmSave} className="space-y-4">
              {/* Detected Profession & Licensing Scope Notice */}
              <div
                className={`rounded-xl border p-4 text-xs space-y-2 ${
                  isRegisteredNurse
                    ? 'border-teal-200 bg-teal-50/70 text-teal-950'
                    : 'border-amber-200 bg-amber-50/80 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0a1f3d]">
                    Detected profession: {activeProfession}
                  </p>
                  <Badge tone={isRegisteredNurse ? 'teal' : 'slate'}>
                    {isRegisteredNurse ? 'Licensing Checks Supported' : 'General Discovery Only'}
                  </Badge>
                </div>

                {!isRegisteredNurse && (
                  <div className="space-y-1 text-slate-700">
                    {nursingQualCount === 0 && (
                      <p className="font-medium text-slate-900">No nursing qualifications were found in your resume.</p>
                    )}
                    <p>
                      Our personalised healthcare career planning currently supports Registered Nurses. You can still
                      explore available job opportunities.
                    </p>
                  </div>
                )}

                {extracted.profession_evidence && extracted.profession_evidence.length > 0 && (
                  <p className="text-[11px] text-slate-600">
                    Evidence from resume: {extracted.profession_evidence.join(' • ')}
                  </p>
                )}

                {extracted.requires_profession_confirmation && (
                  <p className="font-medium text-amber-900">
                    Please confirm or adjust your profession below before saving.
                  </p>
                )}
              </div>

              <Alert tone="warning" title="Protected Profile Safeguard">
                Review these extracted details and make any corrections needed. Your profile is only updated when you click{' '}
                <strong>Confirm and Save Profile</strong>.
              </Alert>

              {/* Editable Candidate Name & Profession */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="review-name" className="mb-1 block text-xs font-semibold text-slate-700">
                    Candidate Name
                  </label>
                  <input
                    id="review-name"
                    type="text"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="review-prof" className="mb-1 block text-xs font-semibold text-slate-700">
                    Profession / Field (Confirm or Change)
                  </label>
                  <select
                    id="review-prof"
                    value={profession || 'Unknown or Insufficient Information'}
                    onChange={(e) => setProfession(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {PROFESSIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Qualification Summary & Institutions */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2">
                <p className="font-semibold text-[#0a1f3d] flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  Education &amp; Qualifications
                </p>
                {extracted.qualifications.length > 0 ? (
                  <ul className="space-y-1.5 text-slate-700">
                    {extracted.qualifications.map((q, idx) => (
                      <li key={`${q.degree_title}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 border border-slate-200">
                        <div>
                          <span className="font-semibold text-slate-900">{q.degree_title}</span>
                          {q.institution && <span className="text-slate-600"> — {q.institution}</span>}
                          {q.completion_year && <span className="text-slate-500"> ({q.completion_year})</span>}
                        </div>
                        <Badge tone={q.is_nursing_degree ? 'teal' : 'slate'}>
                          {q.is_nursing_degree ? 'Nursing qualification' : 'Academic qualification'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-600">
                    {isRegisteredNurse
                      ? 'No nursing degree keywords detected — you can add your qualification in My Profile.'
                      : 'No formal degree titles matched automatically.'}
                  </p>
                )}

                {extracted.institutions && extracted.institutions.length > 0 && (
                  <p className="text-slate-600 pt-1">
                    <strong>Institutions detected:</strong> {extracted.institutions.join(', ')}
                  </p>
                )}
              </div>

              {/* Specialization & Experience */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="review-spec" className="mb-1 block text-xs font-semibold text-slate-700">
                    {isRegisteredNurse ? 'Primary Clinical Specialisation' : 'Primary Focus / Field'}
                  </label>
                  <input
                    id="review-spec"
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder={
                      isRegisteredNurse
                        ? 'e.g. Critical Care & ICU Nursing'
                        : 'e.g. AI & Data Science, General Practice, Not specified'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="review-years" className="block text-xs font-semibold text-slate-700">
                      Work Experience (Years)
                    </label>
                    {yearsExpInput !== '' && (
                      <button
                        type="button"
                        onClick={() => setYearsExpInput('')}
                        className="text-[11px] font-medium text-teal-800 hover:underline cursor-pointer"
                      >
                        Mark as not specified
                      </button>
                    )}
                  </div>
                  <input
                    id="review-years"
                    type="number"
                    step="0.5"
                    min={0}
                    max={50}
                    value={yearsExpInput}
                    placeholder={
                      extracted.experience_status === 'not_specified'
                        ? 'Not specified in resume'
                        : '0 for fresher / no experience'
                    }
                    onChange={(e) => setYearsExpInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {yearsExpInput.trim() === ''
                      ? 'Currently blank (experience not specified).'
                      : Number(yearsExpInput) === 0
                      ? 'Set to 0 years (no prior employment).'
                      : `${yearsExpInput} year(s) recorded.`}
                  </p>
                </div>
              </div>

              {/* Technical / General Skills vs Clinical Skills */}
              {technicalSkills.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs">
                  <p className="font-semibold text-[#0a1f3d]">Extracted Technical &amp; Engineering Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {technicalSkills.map((sk) => (
                      <Badge key={sk} tone="navy">
                        {sk}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {generalSkills.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs">
                  <p className="font-semibold text-[#0a1f3d]">Extracted Professional Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {generalSkills.map((sk) => (
                      <Badge key={sk} tone="slate">
                        {sk}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {(isRegisteredNurse || extracted.skills.length > 0 || selectedSkills.length > 0) && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-700">
                    Extracted Clinical Skills (tap any pill to include or remove)
                  </p>
                  {extracted.skills.length === 0 && selectedSkills.length === 0 ? (
                    <p className="text-xs text-slate-600">No clinical nursing skills were detected.</p>
                  ) : (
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
                  )}
                </div>
              )}

              {/* Employers & Hospitals vs Academic Projects */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                  <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    Employers / Organizations
                  </p>
                  {employersList.length > 0 ? (
                    <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                      {employersList.map((org) => (
                        <li key={org}>{org}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500">No employers or hospitals detected in resume.</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                  <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    Work Experience Entries
                  </p>
                  {extracted.work_experience_entries && extracted.work_experience_entries.length > 0 ? (
                    <ul className="list-disc pl-4 text-slate-700 space-y-1">
                      {extracted.work_experience_entries.slice(0, 5).map((entry, idx) => (
                        <li key={idx}>{entry.summary}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500">No employment history entries detected.</p>
                  )}
                </div>
              </div>

              {extracted.projects && extracted.projects.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
                  <p className="font-semibold text-[#0a1f3d] flex items-center gap-1.5">
                    <FolderGit2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Academic &amp; Personal Projects (Not Counted as Clinical Work Experience)
                  </p>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    {extracted.projects.map((proj, idx) => (
                      <li key={idx}>{proj}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Certifications */}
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
                  placeholder={isRegisteredNurse ? 'e.g. BLS, ACLS' : 'e.g. AWS Certified, Coursera ML'}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {/* IELTS Fields — immediately shown for Registered Nurses or if detected, collapsible otherwise */}
              {(isRegisteredNurse || hasAnyIelts) ? (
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
              ) : (
                <DisclosureSection summary="Optional: Add English Language Test Scores (IELTS)">
                  <div className="grid gap-2 grid-cols-2 sm:grid-cols-5 pt-2">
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
                </DisclosureSection>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Button type="submit" variant="secondary" disabled={saving}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Saving Profile...' : 'Confirm and Save Profile'}
                </Button>
                <Link to="/candidate/jobs">
                  <Button variant="primary">
                    {isRegisteredNurse ? 'Find Matching Jobs' : 'Explore Available Jobs'}{' '}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
