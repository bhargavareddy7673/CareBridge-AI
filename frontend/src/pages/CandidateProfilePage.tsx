import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileSearch, Save, Trash2 } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, HelpTip, LoadingState, ModalDialog, PageIntro } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { cleanPersonName, HEALTHCARE_GLOSSARY } from '@/lib/carebridgeLabels';

interface ProfileState {
  display_name: string;
  nationality_iso: string;
  current_country_iso: string;
  profession: string;
  years_experience: number;
  specialization: string;
  summary: string;
  budget_usd: number;
  available_weeks: number;
  preferred_countries: string[];
  language_proficiency: Record<string, string | number | null>;
  exam_status: Record<string, boolean>;
  registration_status: Record<string, boolean>;
  skills: string[];
  qualifications: Array<{ degree_title: string; institution: string; country: string; completion_year?: number | null; duration_years: number }>;
  certifications_detail: Array<{ name: string; issuing_body: string; issue_year?: number | null }>;
  experiences: Array<{ job_title: string; facility_name: string; country: string; specialty: string; years_duration: number }>;
  resume_reviewed: boolean;
  is_synthetic: boolean;
}

interface SkillOption {
  id: number;
  name: string;
  category: string;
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

const NURSING_SPECIALTIES = [
  'Critical Care & ICU Nursing',
  'Emergency & Trauma Nursing',
  'Cardiac & Telemetry Nursing',
  'Perioperative Nursing',
  'Pediatric & Neonatal Care',
  'Pediatric & Neonatal Nursing',
  'Geriatric Nursing',
  'Oncology Nursing',
  'General Medical-Surgical Nursing',
  'General Nursing',
];

export function CandidateProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<ProfileState | null>(null);
  const [skillCatalog, setSkillCatalog] = useState<SkillOption[]>([]);

  const [displayName, setDisplayName] = useState('');
  const [profession, setProfession] = useState('Registered Nurse');
  const [specialization, setSpecialization] = useState('Critical Care & ICU Nursing');
  const [yearsExp, setYearsExp] = useState(0);
  const [nationalityIso, setNationalityIso] = useState('IN');
  const [currentCountryIso, setCurrentCountryIso] = useState('IN');
  const [budgetUsd, setBudgetUsd] = useState(2500);
  const [availableWeeks, setAvailableWeeks] = useState(30);
  const [preferredCountries, setPreferredCountries] = useState<string[]>(['UK', 'DE', 'AE']);
  const [summary, setSummary] = useState('');

  const [ieltsOverall, setIeltsOverall] = useState('');
  const [ieltsWriting, setIeltsWriting] = useState('');
  const [oetGrade, setOetGrade] = useState('');
  const [germanCefr, setGermanCefr] = useState('None');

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
  const [degreeTitle, setDegreeTitle] = useState('BSc Nursing (4-Year)');
  const [degreeInstitution, setDegreeInstitution] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<ProfileState>('/profiles/me'),
      apiRequest<SkillOption[]>('/reference/skills'),
    ])
      .then(([p, skills]) => {
        setProfile(p);
        setSkillCatalog(skills);
        setDisplayName(cleanPersonName(p.display_name));
        setProfession(p.profession || 'Registered Nurse');
        setSpecialization(p.specialization || 'General Nursing');
        setYearsExp(p.years_experience || 0);
        setNationalityIso(p.nationality_iso || 'IN');
        setCurrentCountryIso(p.current_country_iso || 'IN');
        setBudgetUsd(p.budget_usd || 2500);
        setAvailableWeeks(p.available_weeks || 30);
        setPreferredCountries(p.preferred_countries?.length ? p.preferred_countries : ['UK']);
        setSummary(p.summary || '');

        const lp = p.language_proficiency || {};
        setIeltsOverall(lp.IELTS_overall ? String(lp.IELTS_overall) : '');
        setIeltsWriting(lp.IELTS_writing ? String(lp.IELTS_writing) : '');
        setOetGrade(lp.OET_grade ? String(lp.OET_grade) : '');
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
          setDegreeTitle(p.qualifications[0].degree_title);
          setDegreeInstitution(p.qualifications[0].institution || '');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your profile.'))
      .finally(() => setLoading(false));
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const langPayload: Record<string, string | number | null> = {
        German_CEFR: germanCefr,
      };
      if (ieltsOverall) langPayload.IELTS_overall = Number(ieltsOverall);
      if (ieltsWriting) langPayload.IELTS_writing = Number(ieltsWriting);
      if (oetGrade.trim()) {
        langPayload.OET_grade = oetGrade.trim().toUpperCase();
        langPayload.OET_writing = oetGrade.trim().toUpperCase();
      }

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
          specialization,
          years_experience: yearsExp,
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
        }),
      });
      setProfile(updated);
      setStatusMsg('Your profile has been saved. Job matches and country eligibility checks now reflect these details.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your profile.');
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

  if (loading) return <LoadingState label="Loading your healthcare profile..." />;

  return (
    <div className="space-y-6">
      <PageIntro
        title="My Healthcare Profile"
        description="Keep your clinical role, nursing qualifications, language scores, and licensing status up to date."
        nextStep="Update any details below, save your profile, or upload supporting documents in My Documents."
        badge={profile?.is_synthetic ? <Badge tone="amber">Sample Profile</Badge> : undefined}
        actions={
          <Link to="/candidate/resume">
            <Button variant="outline">
              <FileSearch className="h-4 w-4" />
              Import From My Resume
            </Button>
          </Link>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {statusMsg && <Alert tone="success">{statusMsg}</Alert>}

      <Alert tone="info" title="Self-Reported Details vs. Official Verification">
        Details you enter here power your personalized Job Match and eligibility preview, but remain self-reported until
        reviewed in <Link to="/candidate/credentials" className="font-semibold underline">My Documents</Link>.
      </Alert>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Core Details */}
          <Card className="lg:col-span-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#0a1f3d]">Role &amp; Clinical Background</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  id="prof-name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-role" className="mb-1 block text-xs font-semibold text-slate-700">
                  Healthcare Role
                </label>
                <select
                  id="prof-role"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Registered Nurse">Registered Nurse (Supported)</option>
                  <option value="Doctor" disabled>Doctor (Planned Expansion)</option>
                  <option value="Pharmacist" disabled>Pharmacist (Planned Expansion)</option>
                  <option value="Physiotherapist" disabled>Physiotherapist (Planned Expansion)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-spec" className="mb-1 block text-xs font-semibold text-slate-700">Clinical Specialisation</label>
                <select
                  id="prof-spec"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {NURSING_SPECIALTIES.map((sp) => (
                    <option key={sp} value={sp}>{sp}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prof-exp" className="mb-1 block text-xs font-semibold text-slate-700">Years of Experience</label>
                <input
                  id="prof-exp"
                  type="number"
                  step="0.5"
                  min={0}
                  max={60}
                  value={yearsExp}
                  onChange={(e) => setYearsExp(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-deg" className="mb-1 block text-xs font-semibold text-slate-700">Primary Qualification</label>
                <input
                  id="prof-deg"
                  value={degreeTitle}
                  onChange={(e) => setDegreeTitle(e.target.value)}
                  placeholder="e.g. BSc Nursing (4-Year)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-inst" className="mb-1 block text-xs font-semibold text-slate-700">University / Nursing School</label>
                <input
                  id="prof-inst"
                  value={degreeInstitution}
                  onChange={(e) => setDegreeInstitution(e.target.value)}
                  placeholder="e.g. College of Nursing"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-nat" className="mb-1 block text-xs font-semibold text-slate-700">Country of Origin / Nationality</label>
                <select
                  id="prof-nat"
                  value={nationalityIso}
                  onChange={(e) => setNationalityIso(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prof-curr" className="mb-1 block text-xs font-semibold text-slate-700">Current Country</label>
                <select
                  id="prof-curr"
                  value={currentCountryIso}
                  onChange={(e) => setCurrentCountryIso(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prof-summary" className="mb-1 block text-xs font-semibold text-slate-700">Professional Summary</label>
              <textarea
                id="prof-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Summarize your ward experience, core clinical procedures, and career goals..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </Card>

          {/* Languages, Budget, Licensing */}
          <Card className="lg:col-span-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#0a1f3d]">Languages, Exams &amp; Planning Goals</h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-ielts" className="mb-1 block text-xs font-semibold text-slate-700">IELTS Overall Score</label>
                <input
                  id="prof-ielts"
                  type="number"
                  step="0.5"
                  min={0}
                  max={9}
                  value={ieltsOverall}
                  onChange={(e) => setIeltsOverall(e.target.value)}
                  placeholder="e.g. 6.5 or 7.0"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-ielts-w" className="mb-1 block text-xs font-semibold text-slate-700">IELTS Writing Score</label>
                <input
                  id="prof-ielts-w"
                  type="number"
                  step="0.5"
                  min={0}
                  max={9}
                  value={ieltsWriting}
                  onChange={(e) => setIeltsWriting(e.target.value)}
                  placeholder="e.g. 6.0 or 6.5"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-oet" className="mb-1 block text-xs font-semibold text-slate-700">OET Nursing Grade</label>
                <select
                  id="prof-oet"
                  value={oetGrade}
                  onChange={(e) => setOetGrade(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Not taken</option>
                  <option value="A">Grade A</option>
                  <option value="B">Grade B</option>
                  <option value="C+">Grade C+</option>
                  <option value="C">Grade C</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-de" className="mb-1 block text-xs font-semibold text-slate-700">German Proficiency</label>
                <select
                  id="prof-de"
                  value={germanCefr}
                  onChange={(e) => setGermanCefr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="None">None</option>
                  <option value="A1">A1 Beginner</option>
                  <option value="A2">A2 Elementary</option>
                  <option value="B1">B1 Intermediate</option>
                  <option value="B2">B2 Upper Intermediate</option>
                  <option value="C1">C1 Advanced</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-budget" className="mb-1 block text-xs font-semibold text-slate-700">Available Licensing Budget (USD)</label>
                <input
                  id="prof-budget"
                  type="number"
                  min={0}
                  step={100}
                  value={budgetUsd}
                  onChange={(e) => setBudgetUsd(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-weeks" className="mb-1 block text-xs font-semibold text-slate-700">Preparation Time Horizon (Weeks)</label>
                <input
                  id="prof-weeks"
                  type="number"
                  min={1}
                  max={260}
                  value={availableWeeks}
                  onChange={(e) => setAvailableWeeks(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">Preferred Target Countries</p>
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
                      onClick={() => togglePreferredCountry(c.code)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                        active ? 'border-teal-700 bg-teal-50 text-teal-900' : 'border-slate-300 text-slate-600'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-slate-700">Current Licensing &amp; Exam Milestones</p>
                <HelpTip label={HEALTHCARE_GLOSSARY.cbtOsce.term} text={HEALTHCARE_GLOSSARY.cbtOsce.explanation} />
              </div>
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {[
                  { checked: homeLicense, set: setHomeLicense, label: 'Active Home Nursing License' },
                  { checked: goodStanding, set: setGoodStanding, label: 'Certificate of Good Standing' },
                  { checked: ukCbt, set: setUkCbt, label: 'Passed UK CBT Exam' },
                  { checked: ukOsce, set: setUkOsce, label: 'Passed UK OSCE Practical' },
                  { checked: nmcPin, set: setNmcPin, label: 'Active UK NMC PIN' },
                  { checked: dataflowPsv, set: setDataflowPsv, label: 'UAE DataFlow Verification Completed' },
                  { checked: uaePrometric, set: setUaePrometric, label: 'Passed UAE Licensing Exam' },
                  { checked: dhaLic, set: setDhaLic, label: 'Dubai DHA Eligibility / License' },
                  { checked: deAnnerkennung, set: setDeAnerkennung, label: 'Full German Nursing Recognition' },
                ].map((item) => (
                  <label key={item.label} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="accent-teal-700"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* Clinical Skills */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#0a1f3d]">Clinical Skills ({selectedSkills.length} selected)</h2>
              <p className="text-xs text-slate-600">Select all clinical skills you practice regularly to improve your job matches.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {skillCatalog.map((sk) => {
              const active = selectedSkills.includes(sk.name);
              return (
                <button
                  key={sk.id}
                  type="button"
                  onClick={() => toggleSkill(sk.name)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    active ? 'border-teal-700 bg-teal-50 text-teal-950' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {sk.name}
                </button>
              );
            })}
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="secondary" size="lg" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving Profile...' : 'Save Profile Changes'}
            </Button>
            <Link to="/candidate/jobs">
              <Button variant="outline" size="lg">
                Find Matching Jobs <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          {!user?.is_demo && (
            <Button variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" />
              Delete My Account
            </Button>
          )}
        </div>
      </form>

      <ModalDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Your CareBridge Account">
        <div className="space-y-4 text-sm text-slate-700">
          <p>
            This will permanently remove your account, profile details, and uploaded documents. This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleDeleteAccount}>
              <CheckCircle2 className="h-4 w-4" />
              Confirm Permanent Deletion
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
