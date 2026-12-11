import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  FolderCheck,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  DisclosureSection,
  HelpTip,
  HorizontalPillBar,
  LoadingState,
  ModalDialog,
  PageIntro,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { cleanPersonName, formatIeltsSummary, HEALTHCARE_GLOSSARY } from '@/lib/carebridgeLabels';

type ProfileGroup =
  | 'personal'
  | 'education'
  | 'skills'
  | 'resume'
  | 'language'
  | 'documents'
  | 'preferences';

interface ProfileState {
  display_name: string;
  nationality_iso: string;
  current_country_iso: string;
  profession: string;
  years_experience: number | null;
  specialization: string;
  summary: string;
  budget_usd: number;
  available_weeks: number;
  preferred_countries: string[];
  language_proficiency: Record<string, string | number | null>;
  exam_status: Record<string, boolean>;
  registration_status: Record<string, boolean>;
  skills: string[];
  technical_skills?: string[];
  general_skills?: string[];
  qualifications: Array<{
    degree_title: string;
    institution: string;
    country: string;
    completion_year?: number | null;
    duration_years: number;
  }>;
  resume_reviewed: boolean;
  domain_supported_for_licensing?: boolean;
  is_synthetic: boolean;
}

interface SkillOption {
  id: number;
  name: string;
  category: string;
}

interface CredentialSummary {
  id: number;
  title: string;
  credential_type: string;
  status: string;
}

const COUNTRY_OPTIONS = [
  { code: 'IN', label: 'India' },
  { code: 'PH', label: 'Philippines' },
  { code: 'GH', label: 'Ghana' },
  { code: 'NG', label: 'Nigeria' },
  { code: 'ZW', label: 'Zimbabwe' },
  { code: 'NP', label: 'Nepal' },
  { code: 'PK', label: 'Pakistan' },
  { code: 'EG', label: 'Egypt' },
  { code: 'JO', label: 'Jordan' },
  { code: 'UK', label: 'United Kingdom' },
  { code: 'DE', label: 'Germany' },
  { code: 'AE', label: 'United Arab Emirates' },
];

const PROFILE_ROLES = [
  { value: 'Registered Nurse', label: 'Registered Nurse (Validated UK / DE / AE Licensing Coverage)' },
  { value: 'Doctor', label: 'Doctor — General Job Discovery Only' },
  { value: 'Pharmacist', label: 'Pharmacist — General Job Discovery Only' },
  { value: 'Physiotherapist', label: 'Physiotherapist — General Job Discovery Only' },
  { value: 'Laboratory Technician', label: 'Laboratory Technician — General Job Discovery Only' },
  { value: 'Other Healthcare Professional', label: 'Other Healthcare Professional — General Discovery' },
  { value: 'Engineering / Technology', label: 'Engineering / Technology — General Discovery Only' },
  { value: 'Other Profession', label: 'Other Profession — General Discovery Only' },
  { value: 'Unknown or Insufficient Information', label: 'Unknown or Insufficient Information' },
  { value: 'Unknown / Pending Confirmation', label: 'Pending Confirmation' },
];

const NURSING_SPECIALTIES = [
  'Critical Care & ICU Nursing',
  'Emergency & Trauma Nursing',
  'Cardiac & Telemetry Nursing',
  'Perioperative Nursing',
  'Pediatric & Neonatal Nursing',
  'Geriatric Nursing',
  'Oncology Nursing',
  'General Medical-Surgical Nursing',
  'General Nursing',
];

const PROFILE_GROUPS: Array<{ id: ProfileGroup; label: string }> = [
  { id: 'personal', label: 'Personal Info' },
  { id: 'language', label: 'Languages & Exams' },
  { id: 'education', label: 'Education & Work' },
  { id: 'skills', label: 'Clinical Skills' },
  { id: 'resume', label: 'Resume Upload' },
  { id: 'documents', label: 'Documents' },
  { id: 'preferences', label: 'Preferences & Privacy' },
];

export function CandidateProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [activeGroup, setActiveGroup] = useState<ProfileGroup>('personal');
  const [profile, setProfile] = useState<ProfileState | null>(null);
  const [skillCatalog, setSkillCatalog] = useState<SkillOption[]>([]);
  const [credentials, setCredentials] = useState<CredentialSummary[]>([]);

  // Form states grouped clearly (never invent clinical defaults)
  const [displayName, setDisplayName] = useState('');
  const [profession, setProfession] = useState('Unknown or Insufficient Information');
  const [specialization, setSpecialization] = useState('');
  const [yearsExpInput, setYearsExpInput] = useState('');
  const [nationalityIso, setNationalityIso] = useState('IN');
  const [currentCountryIso, setCurrentCountryIso] = useState('IN');
  const [budgetUsd, setBudgetUsd] = useState(2500);
  const [availableWeeks, setAvailableWeeks] = useState(30);
  const [preferredCountries, setPreferredCountries] = useState<string[]>([]);
  const [summary, setSummary] = useState('');

  // Complete IELTS 4-component + OET + German states
  const [ieltsOverall, setIeltsOverall] = useState('');
  const [ieltsListening, setIeltsListening] = useState('');
  const [ieltsReading, setIeltsReading] = useState('');
  const [ieltsWriting, setIeltsWriting] = useState('');
  const [ieltsSpeaking, setIeltsSpeaking] = useState('');
  const [oetGrade, setOetGrade] = useState('');
  const [oetListening, setOetListening] = useState('');
  const [oetReading, setOetReading] = useState('');
  const [oetWriting, setOetWriting] = useState('');
  const [oetSpeaking, setOetSpeaking] = useState('');
  const [germanCefr, setGermanCefr] = useState('None');

  // Self-reported declarations
  const [homeLicense, setHomeLicense] = useState(false);
  const [goodStanding, setGoodStanding] = useState(false);
  const [ukCbt, setUkCbt] = useState(false);
  const [ukOsce, setUkOsce] = useState(false);
  const [nmcPin, setNmcPin] = useState(false);
  const [dataflowPsv, setDataflowPsv] = useState(false);
  const [uaePrometric, setUaePrometric] = useState(false);
  const [dhaLic, setDhaLic] = useState(false);
  const [deAnnerkennung, setDeAnerkennung] = useState(false);

  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [degreeTitle, setDegreeTitle] = useState('');
  const [degreeInstitution, setDegreeInstitution] = useState('');

  // Inline staged resume upload inside Profile
  const [uploadingResume, setUploadingResume] = useState(false);
  const [stagedResume, setStagedResume] = useState<{
    profession?: string;
    specialization: string;
    years_experience: number | null;
    skills: string[];
    technical_skills?: string[];
    language_proficiency: Record<string, string | number>;
    qualifications: Array<{ degree_title: string; institution?: string; duration_years: number }>;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<ProfileState>('/profiles/me', { signal: controller.signal }),
      apiRequest<SkillOption[]>('/reference/skills', { signal: controller.signal }),
      apiRequest<CredentialSummary[]>('/trust/credentials/me', { signal: controller.signal }).catch(() => []),
    ])
      .then(([p, skills, creds]) => {
        setProfile(p);
        setSkillCatalog(skills);
        setCredentials(creds);
        setDisplayName(cleanPersonName(p.display_name));
        setProfession(p.profession || 'Unknown or Insufficient Information');
        setSpecialization(p.specialization || '');
        setYearsExpInput(
          p.years_experience === null || p.years_experience === undefined ? '' : String(p.years_experience)
        );
        setNationalityIso(p.nationality_iso || 'IN');
        setCurrentCountryIso(p.current_country_iso || 'IN');
        setBudgetUsd(p.budget_usd || 2500);
        setAvailableWeeks(p.available_weeks || 30);
        setPreferredCountries(p.preferred_countries?.length ? p.preferred_countries : []);
        setSummary(p.summary || '');

        const lp = p.language_proficiency || {};
        setIeltsOverall(lp.IELTS_overall ? String(lp.IELTS_overall) : '');
        setIeltsListening(lp.IELTS_listening ? String(lp.IELTS_listening) : '');
        setIeltsReading(lp.IELTS_reading ? String(lp.IELTS_reading) : '');
        setIeltsWriting(lp.IELTS_writing ? String(lp.IELTS_writing) : '');
        setIeltsSpeaking(lp.IELTS_speaking ? String(lp.IELTS_speaking) : '');
        setOetGrade(lp.OET_grade ? String(lp.OET_grade) : '');
        setOetListening(lp.OET_listening ? String(lp.OET_listening) : '');
        setOetReading(lp.OET_reading ? String(lp.OET_reading) : '');
        setOetWriting(lp.OET_writing ? String(lp.OET_writing) : '');
        setOetSpeaking(lp.OET_speaking ? String(lp.OET_speaking) : '');
        setGermanCefr(String(lp.German_CEFR || 'None'));

        const regs = p.registration_status || {};
        const ex = p.exam_status || {};
        setHomeLicense(Boolean(regs.home_active_license));
        setGoodStanding(Boolean(regs.good_standing));
        setUkCbt(Boolean(ex.UK_CBT));
        setUkOsce(Boolean(ex.UK_OSCE));
        setNmcPin(Boolean(regs.NMC));
        setDataflowPsv(Boolean(regs.DATAFLOW_PSV));
        setUaePrometric(Boolean(ex.UAE_PROMETRIC));
        setDhaLic(Boolean(regs.DHA));
        setDeAnerkennung(Boolean(regs.DE_ANERKENNUNG));

        setSelectedSkills(p.skills || []);
        if (p.qualifications?.[0]) {
          setDegreeTitle(p.qualifications[0].degree_title || '');
          setDegreeInstitution(p.qualifications[0].institution || '');
        } else {
          setDegreeTitle('');
          setDegreeInstitution('');
        }
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Unable to load your profile right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const togglePreferredCountry = (code: string) => {
    setPreferredCountries((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toggleSkill = (name: string) => {
    setSelectedSkills((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  };

  const handleResumeUploadInProfile = async (file: File) => {
    setUploadingResume(true);
    setError(null);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<typeof stagedResume>('/profiles/me/resume/extract', {
        method: 'POST',
        body: form,
      });
      setStagedResume(res);
      setStatusMsg('Resume scanned. Review the extracted summary below and click Apply to Profile Draft if accurate.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that PDF file. Use a text-based PDF under 10 MB.');
    } finally {
      setUploadingResume(false);
    }
  };

  const applyStagedResumeToForm = () => {
    if (!stagedResume) return;
    if (stagedResume.profession) setProfession(stagedResume.profession);
    setSpecialization(stagedResume.specialization || '');
    setYearsExpInput(
      stagedResume.years_experience === null || stagedResume.years_experience === undefined
        ? ''
        : String(stagedResume.years_experience)
    );
    setSelectedSkills(stagedResume.skills || []);
    const lp = stagedResume.language_proficiency || {};
    if (lp.IELTS_overall) setIeltsOverall(String(lp.IELTS_overall));
    if (lp.IELTS_listening) setIeltsListening(String(lp.IELTS_listening));
    if (lp.IELTS_reading) setIeltsReading(String(lp.IELTS_reading));
    if (lp.IELTS_writing) setIeltsWriting(String(lp.IELTS_writing));
    if (lp.IELTS_speaking) setIeltsSpeaking(String(lp.IELTS_speaking));
    if (lp.OET_grade) setOetGrade(String(lp.OET_grade));
    if (lp.German_CEFR) setGermanCefr(String(lp.German_CEFR));
    if (stagedResume.qualifications?.[0]?.degree_title) {
      setDegreeTitle(stagedResume.qualifications[0].degree_title);
      setDegreeInstitution(stagedResume.qualifications[0].institution || '');
    }
    setStagedResume(null);
    setStatusMsg('Extracted details loaded into your profile draft. Click Save Profile Changes below to confirm.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    // Collect complete IELTS components if Overall or any subscore is being recorded for ≥7.0 accuracy
    const anyIelts = Boolean(ieltsOverall || ieltsListening || ieltsReading || ieltsWriting || ieltsSpeaking);
    if (anyIelts && !(ieltsListening && ieltsReading && ieltsWriting && ieltsSpeaking)) {
      setActiveGroup('language');
      setError('Please enter all four IELTS component scores (Listening, Reading, Writing, Speaking) for accurate licensing checks.');
      return;
    }

    setSaving(true);
    try {
      const langPayload: Record<string, string | number | null> = {
        German_CEFR: germanCefr,
      };
      if (ieltsOverall) langPayload.IELTS_overall = Number(ieltsOverall);
      if (ieltsListening) langPayload.IELTS_listening = Number(ieltsListening);
      if (ieltsReading) langPayload.IELTS_reading = Number(ieltsReading);
      if (ieltsWriting) langPayload.IELTS_writing = Number(ieltsWriting);
      if (ieltsSpeaking) langPayload.IELTS_speaking = Number(ieltsSpeaking);
      if (oetGrade.trim()) langPayload.OET_grade = oetGrade.trim().toUpperCase();
      if (oetListening.trim()) langPayload.OET_listening = oetListening.trim().toUpperCase();
      if (oetReading.trim()) langPayload.OET_reading = oetReading.trim().toUpperCase();
      if (oetWriting.trim()) langPayload.OET_writing = oetWriting.trim().toUpperCase();
      if (oetSpeaking.trim()) langPayload.OET_speaking = oetSpeaking.trim().toUpperCase();

      const parsedYears =
        yearsExpInput.trim() === '' ? null : Math.max(0, Math.min(50, Number(yearsExpInput)));

      const existingQuals = profile?.qualifications || [];
      const updatedQuals =
        degreeTitle.trim()
          ? [
              {
                degree_title: degreeTitle.trim(),
                institution: degreeInstitution.trim(),
                country: currentCountryIso,
                duration_years: degreeTitle.toLowerCase().includes('gnm') ? 3.0 : 4.0,
              },
              ...existingQuals.slice(1),
            ]
          : existingQuals;

      const updated = await apiRequest<ProfileState>('/profiles/me', {
        method: 'PUT',
        body: JSON.stringify({
          display_name: displayName,
          profession,
          specialization: specialization.trim(),
          years_experience: Number.isNaN(parsedYears as number) ? null : parsedYears,
          nationality_iso: nationalityIso,
          current_country_iso: currentCountryIso,
          budget_usd: budgetUsd,
          available_weeks: availableWeeks,
          preferred_countries: preferredCountries,
          summary,
          language_proficiency: langPayload,
          exam_status: {
            ...(profile?.exam_status || {}),
            UK_CBT: ukCbt,
            UK_OSCE: ukOsce,
            UAE_PROMETRIC: uaePrometric,
          },
          registration_status: {
            ...(profile?.registration_status || {}),
            home_active_license: homeLicense,
            good_standing: goodStanding,
            NMC: nmcPin,
            NMC_eval: ukCbt || nmcPin,
            DATAFLOW_PSV: dataflowPsv,
            DHA: dhaLic,
            DE_ANERKENNUNG: deAnnerkennung,
          },
          skills: selectedSkills,
          qualifications: updatedQuals,
          mark_resume_reviewed: true,
        }),
      });
      setProfile(updated);
      await refreshUser();
      setStatusMsg('Your profile has been saved. Job Match and Country Readiness now use these updated details.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your profile right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await apiRequest('/auth/me', { method: 'DELETE' });
      logout();
      navigate('/auth');
    } catch (err) {
      setDeleteOpen(false);
      setError(err instanceof Error ? err.message : 'Unable to delete this account.');
    }
  };

  if (loading) return <LoadingState label="Loading My Healthcare Profile..." />;

  return (
    <div className="space-y-5 cb-fade-in">
      <PageIntro
        title="My Healthcare Profile"
        description="Manage your nursing background, 4-component language scores, skills, documents, and career goals one simple section at a time."
        nextStep="Switch between sections below, then click Save Profile Changes whenever you finish."
        badge={profile?.is_synthetic ? <Badge tone="amber">Sample Profile</Badge> : undefined}
        actions={
          <Link to="/candidate/resume">
            <Button variant="outline" size="sm">
              <FileSearch className="h-4 w-4" aria-hidden="true" />
              Guided Resume Upload
            </Button>
          </Link>
        }
      />

      {/* Profile Overview Summary Strip */}
      <Card className="bg-slate-50/70 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="space-y-0.5 text-xs">
          <p className="text-sm font-semibold text-[#0a1f3d]">
            {displayName || 'Your Profile'}
            {specialization ? ` — ${specialization}` : ''}
          </p>
          <p className="text-slate-600">
            {profession} •{' '}
            {yearsExpInput.trim() === ''
              ? 'Experience not specified'
              : Number(yearsExpInput) === 0
              ? '0 yrs experience'
              : `${yearsExpInput} yrs exp`}{' '}
            •{' '}
            {profession === 'Registered Nurse'
              ? `${selectedSkills.length} clinical skills • `
              : (profile?.technical_skills?.length || 0) > 0
              ? `${profile?.technical_skills?.length} technical skills • `
              : ''}
            {formatIeltsSummary({
              IELTS_overall: ieltsOverall,
              IELTS_listening: ieltsListening,
              IELTS_reading: ieltsReading,
              IELTS_writing: ieltsWriting,
              IELTS_speaking: ieltsSpeaking,
              OET_grade: oetGrade,
              German_CEFR: germanCefr,
            })}
          </p>
        </div>
        <Badge tone="slate">Self-Reported Until Authority Verified</Badge>
      </Card>

      {profession !== 'Registered Nurse' && (
        <Alert tone="info" title={`Detected / Selected Profession: ${profession}`}>
          Our personalised healthcare licensing checks, nursing skill recommendations, and country roadmaps currently
          support <strong>Registered Nurses</strong>. You can keep your general profile details here and still explore
          available jobs.
        </Alert>
      )}

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      {/* Progressive Disclosure Category Switcher */}
      <HorizontalPillBar label="Profile sections">
        {PROFILE_GROUPS.map((grp) => (
          <button
            key={grp.id}
            type="button"
            aria-pressed={activeGroup === grp.id}
            onClick={() => setActiveGroup(grp.id)}
            className={`inline-flex min-h-10 items-center rounded-full border px-4 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              activeGroup === grp.id
                ? 'border-[#0a1f3d] bg-[#0a1f3d] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50'
            }`}
          >
            {grp.label}
          </button>
        ))}
      </HorizontalPillBar>

      <form onSubmit={handleSave} className="space-y-5">
        {/* 1. Personal Information */}
        {activeGroup === 'personal' && (
          <Card className="space-y-4">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Personal Information</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  id="prof-name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prof-role" className="mb-1 block text-xs font-semibold text-slate-700">
                  Profession / Role
                </label>
                <select
                  id="prof-role"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {PROFILE_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prof-nat" className="mb-1 block text-xs font-semibold text-slate-700">
                  Home Country / Citizenship
                </label>
                <select
                  id="prof-nat"
                  value={nationalityIso}
                  onChange={(e) => setNationalityIso(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prof-cur" className="mb-1 block text-xs font-semibold text-slate-700">
                  Current Country of Practice
                </label>
                <select
                  id="prof-cur"
                  value={currentCountryIso}
                  onChange={(e) => setCurrentCountryIso(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </Card>
        )}

        {/* 2. Language Qualifications & Self-Reported Exams */}
        {activeGroup === 'language' && (
          <Card className="space-y-5">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Language Qualifications</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                For UK NMC validation, all four Academic IELTS bands must be recorded (Listening, Reading, Speaking ≥ 7.0 and Writing ≥ 6.5) or OET B L/R/S with C+ Writing.
              </p>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold text-[#0a1f3d]">Academic IELTS (All 4 Components + Overall)</p>
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
                {[
                  { id: 'prof-ielts-ov', label: 'Overall', val: ieltsOverall, set: setIeltsOverall, placeholder: '7.0' },
                  { id: 'prof-ielts-l', label: 'Listening (≥7.0)', val: ieltsListening, set: setIeltsListening, placeholder: '7.0' },
                  { id: 'prof-ielts-r', label: 'Reading (≥7.0)', val: ieltsReading, set: setIeltsReading, placeholder: '7.0' },
                  { id: 'prof-ielts-w', label: 'Writing (≥6.5)', val: ieltsWriting, set: setIeltsWriting, placeholder: '6.5' },
                  { id: 'prof-ielts-s', label: 'Speaking (≥7.0)', val: ieltsSpeaking, set: setIeltsSpeaking, placeholder: '7.0' },
                ].map((f) => (
                  <div key={f.id}>
                    <label htmlFor={f.id} className="mb-1 block text-[11px] font-semibold text-slate-700">
                      {f.label}
                    </label>
                    <input
                      id={f.id}
                      type="number"
                      step="0.5"
                      min={0}
                      max={9}
                      placeholder={f.placeholder}
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            <DisclosureSection summary="Alternative English (OET Nursing) & German Language (CEFR)">
              <div className="grid gap-3 sm:grid-cols-3 pt-1">
                <div>
                  <label htmlFor="prof-oet" className="mb-1 block text-xs font-semibold text-slate-700">OET Overall Grade</label>
                  <select
                    id="prof-oet"
                    value={oetGrade}
                    onChange={(e) => setOetGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">None</option>
                    <option value="A">Grade A</option>
                    <option value="B">Grade B</option>
                    <option value="C+">Grade C+</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-oet-w" className="mb-1 block text-xs font-semibold text-slate-700">OET Writing</label>
                  <select
                    id="prof-oet-w"
                    value={oetWriting}
                    onChange={(e) => setOetWriting(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Same / Not recorded</option>
                    <option value="A">Grade A</option>
                    <option value="B">Grade B</option>
                    <option value="C+">Grade C+</option>
                    <option value="C">Grade C</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-de" className="mb-1 block text-xs font-semibold text-slate-700">German Level (CEFR)</label>
                  <select
                    id="prof-de"
                    value={germanCefr}
                    onChange={(e) => setGermanCefr(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="None">None</option>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2 (Required for Germany)</option>
                    <option value="C1">C1</option>
                  </select>
                </div>
              </div>
            </DisclosureSection>
          </Card>
        )}

        {/* 3. Education & Work Experience */}
        {activeGroup === 'education' && (
          <Card className="space-y-4">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
              {profession === 'Registered Nurse' ? 'Education & Clinical Experience' : 'Education & Experience'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-spec" className="mb-1 block text-xs font-semibold text-slate-700">
                  {profession === 'Registered Nurse' ? 'Clinical Specialisation' : 'Primary Field / Specialisation'}
                </label>
                {profession === 'Registered Nurse' ? (
                  <select
                    id="prof-spec"
                    value={NURSING_SPECIALTIES.includes(specialization) ? specialization : ''}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Not specified</option>
                    {NURSING_SPECIALTIES.map((sp) => (
                      <option key={sp} value={sp}>{sp}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="prof-spec"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder="e.g. AI & Data Science, Cardiology, Not specified"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="prof-yrs" className="block text-xs font-semibold text-slate-700">
                    {profession === 'Registered Nurse' ? 'Total Years of Clinical Experience' : 'Years of Work Experience'}
                  </label>
                  {yearsExpInput !== '' && (
                    <button
                      type="button"
                      onClick={() => setYearsExpInput('')}
                      className="text-[11px] font-medium text-teal-800 hover:underline cursor-pointer"
                    >
                      Clear to not specified
                    </button>
                  )}
                </div>
                <input
                  id="prof-yrs"
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={yearsExpInput}
                  placeholder="Not specified (leave blank) or 0 for fresher"
                  onChange={(e) => setYearsExpInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prof-deg" className="mb-1 block text-xs font-semibold text-slate-700">
                  {profession === 'Registered Nurse' ? 'Nursing Qualification / Degree' : 'Highest Qualification / Degree'}
                </label>
                <input
                  id="prof-deg"
                  value={degreeTitle}
                  onChange={(e) => setDegreeTitle(e.target.value)}
                  placeholder={
                    profession === 'Registered Nurse'
                      ? 'e.g. BSc Nursing (4-Year) or GNM Diploma'
                      : 'e.g. B.Tech in Artificial Intelligence & Data Science'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-inst" className="mb-1 block text-xs font-semibold text-slate-700">University / College</label>
                <input
                  id="prof-inst"
                  value={degreeInstitution}
                  onChange={(e) => setDegreeInstitution(e.target.value)}
                  placeholder="e.g. University or College of Nursing"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="prof-sum" className="mb-1 block text-xs font-semibold text-slate-700">Professional Summary</label>
              <textarea
                id="prof-sum"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Briefly summarize your background and career goals..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </Card>
        )}

        {/* 4. Skills */}
        {activeGroup === 'skills' && (
          <Card className="space-y-4">
            {(profile?.technical_skills?.length || 0) > 0 && (
              <div className="space-y-2 border-b border-slate-200 pb-3">
                <h2 className="text-base font-semibold text-[#0a1f3d]">
                  Extracted Technical &amp; Engineering Skills
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {profile?.technical_skills?.map((s) => (
                    <Badge key={s} tone="navy">{s}</Badge>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-2">
              <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Clinical Skills ({selectedSkills.length} selected)</h2>
              <p className="text-xs text-slate-600">
                {profession === 'Registered Nurse'
                  ? 'Tap any clinical skill below to add or remove it from your matching profile.'
                  : 'Clinical nursing skill tags apply to Registered Nurse matching. Leave empty if your background is non-nursing.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {skillCatalog.map((sk) => {
                  const active = selectedSkills.includes(sk.name);
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleSkill(sk.name)}
                      className={`min-h-10 rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        active ? 'border-teal-700 bg-teal-50 text-teal-950' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {sk.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        )}

        {/* 5. Inline Resume Auto-Fill with Explicit Confirmation */}
        {activeGroup === 'resume' && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Upload PDF Resume to Pre-Fill Profile</h2>
                <p className="text-xs text-slate-600">
                  Nothing overwrites your saved profile until you review the extracted summary and save.
                </p>
              </div>
              <Link to="/candidate/resume" className="text-xs font-semibold text-teal-800 hover:underline">
                Open Full Resume Wizard →
              </Link>
            </div>

            <label
              htmlFor="prof-resume-file"
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-teal-600/40 bg-teal-50/40 p-6 text-center hover:bg-teal-50"
            >
              <Upload className="h-6 w-6 text-teal-700" aria-hidden="true" />
              <span className="text-sm font-semibold text-[#0a1f3d]">
                {uploadingResume ? 'Reading resume PDF...' : 'Choose a PDF resume (text-based PDF under 10 MB)'}
              </span>
              <input
                id="prof-resume-file"
                type="file"
                accept=".pdf,application/pdf"
                disabled={uploadingResume}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleResumeUploadInProfile(f);
                }}
                className="visually-hidden"
              />
            </label>

            {stagedResume && (
              <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-xs">
                <p className="font-semibold text-amber-950">Review Extracted Details Before Applying</p>
                <p className="text-slate-700">
                  Profession: <strong>{stagedResume.profession || 'Pending Confirmation'}</strong> • Specialisation:{' '}
                  <strong>{stagedResume.specialization || 'Not specified'}</strong> • Experience:{' '}
                  <strong>
                    {stagedResume.years_experience === null || stagedResume.years_experience === undefined
                      ? 'Not specified'
                      : `${stagedResume.years_experience} yrs`}
                  </strong>{' '}
                  • Skills:{' '}
                  <strong>
                    {stagedResume.skills.length > 0
                      ? stagedResume.skills.slice(0, 6).join(', ')
                      : stagedResume.technical_skills?.slice(0, 6).join(', ') || 'None detected'}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={applyStagedResumeToForm}>
                    Apply Reviewed Details to Draft
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setStagedResume(null)}>
                    Dismiss
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* 6. Documents & Self-Reported Licensing Declarations */}
        {activeGroup === 'documents' && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
                  Professional Documents &amp; Declarations
                </h2>
                <p className="text-xs text-slate-600">
                  Self-reported registrations below help calculate readiness but are not officially verified until confirmed by an authority.
                </p>
              </div>
              <Link to="/candidate/credentials">
                <Button variant="outline" size="sm">
                  <FolderCheck className="h-4 w-4" aria-hidden="true" />
                  Manage Documents ({credentials.length})
                </Button>
              </Link>
            </div>

            {credentials.length > 0 && (
              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                <p className="font-semibold text-[#0a1f3d]">Uploaded Files</p>
                {credentials.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-1">
                    <span>{c.title} ({c.credential_type})</span>
                    <Badge tone={c.status === 'verified' ? 'emerald' : 'amber'}>{c.status}</Badge>
                  </div>
                ))}
              </div>
            )}

            {profession === 'Registered Nurse' ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {[
                  { label: 'Active Home Nursing License', checked: homeLicense, set: setHomeLicense },
                  { label: 'Certificate of Good Standing (CGS)', checked: goodStanding, set: setGoodStanding },
                  { label: 'UK CBT Exam Passed', checked: ukCbt, set: setUkCbt },
                  { label: 'UK Practical OSCE Passed', checked: ukOsce, set: setUkOsce },
                  { label: 'Full UK NMC PIN Held', checked: nmcPin, set: setNmcPin, tip: HEALTHCARE_GLOSSARY.nmcPin },
                  { label: 'UAE DataFlow PSV Cleared', checked: dataflowPsv, set: setDataflowPsv, tip: HEALTHCARE_GLOSSARY.dataflow },
                  { label: 'UAE Prometric CBT Passed', checked: uaePrometric, set: setUaePrometric },
                  { label: 'Dubai DHA Eligibility Held', checked: dhaLic, set: setDhaLic },
                  { label: 'Full German Recognition Held', checked: deAnnerkennung, set: setDeAnerkennung, tip: HEALTHCARE_GLOSSARY.anerkennung },
                ].map((item) => (
                  <label
                    key={item.label}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 cursor-pointer ${
                      item.checked ? 'border-teal-300 bg-teal-50/70 font-medium text-teal-950' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="accent-teal-700"
                    />
                    <span className="flex-1">{item.label}</span>
                    {item.tip && <HelpTip label={item.tip.term} text={item.tip.explanation} />}
                  </label>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                Nursing licensing declarations (UK NMC, Dubai DHA, German Recognition) appear only when your confirmed role is Registered Nurse.
              </p>
            )}
          </Card>
        )}

        {/* 7. Career Preferences & Account Privacy */}
        {activeGroup === 'preferences' && (
          <Card className="space-y-4">
            <h2 className="text-base sm:text-lg font-semibold text-[#0a1f3d]">Career Preferences &amp; Privacy</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-budget" className="mb-1 block text-xs font-semibold text-slate-700">
                  Planning Budget (USD)
                </label>
                <input
                  id="prof-budget"
                  type="number"
                  min={0}
                  step={100}
                  value={budgetUsd}
                  onChange={(e) => setBudgetUsd(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prof-weeks" className="mb-1 block text-xs font-semibold text-slate-700">
                  Target Preparation Time (Weeks)
                </label>
                <input
                  id="prof-weeks"
                  type="number"
                  min={1}
                  max={200}
                  value={availableWeeks}
                  onChange={(e) => setAvailableWeeks(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Preferred Destination Countries</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { code: 'UK', label: 'United Kingdom' },
                  { code: 'DE', label: 'Germany' },
                  { code: 'AE', label: 'United Arab Emirates' },
                ].map((c) => {
                  const active = preferredCountries.includes(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => togglePreferredCountry(c.code)}
                      className={`min-h-10 rounded-full border px-4 py-1.5 text-xs font-medium cursor-pointer ${
                        active ? 'border-[#0a1f3d] bg-[#0a1f3d] text-white' : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {!user?.is_demo && (
              <div className="border-t border-slate-200 pt-4">
                <Button variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete My Account
                </Button>
              </div>
            )}
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="secondary" size="lg" disabled={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving Profile...' : 'Save Profile Changes'}
          </Button>
          <Link to="/candidate/career-plan">
            <Button variant="outline" size="lg">
              View My Career Plan <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </form>

      <ModalDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Your CareBridge Account">
        <div className="space-y-4 text-sm text-slate-700">
          <p>
            This will permanently delete your account, saved jobs, applications, and uploaded documents. This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleDeleteAccount}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirm Permanent Deletion
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
