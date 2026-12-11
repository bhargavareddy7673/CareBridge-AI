import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { JobSearchCombobox } from '@/components/JobSearchCombobox';
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';
import { ResumeIntelligencePage } from '@/pages/ResumeIntelligencePage';
import { AuthProvider } from '@/context/AuthContext';
import {
  formatEligibilityStatus,
  formatIeltsSummary,
  formatPathwayTag,
  HEALTHCARE_GLOSSARY,
} from '@/lib/carebridgeLabels';
import { formatCurrency, formatPct } from '@/lib/utils';

describe('CareBridge AI Frontend Core', () => {
  it('formats unknown currency values, pathway tags, and IELTS component summaries clearly', () => {
    expect(formatCurrency(null)).toBe('Unknown / varies by state');
    expect(formatCurrency(undefined)).toBe('Unknown / varies by state');
    expect(formatCurrency(1226)).toBe('$1,226');
    expect(formatPct(0.843)).toBe('84%');
    expect(formatPathwayTag('Lowest Estimated Cost (Dijkstra)')).toBe('Save Money');
    expect(formatPathwayTag('Shortest Preparation Time (Dijkstra)')).toBe('Save Time');
    expect(formatPathwayTag('Balanced Pareto Recommendation')).toBe('Balanced Plan');
    expect(formatEligibilityStatus('ASSESSMENT_UNAVAILABLE').label).toBe('Job Discovery Only');
    expect(HEALTHCARE_GLOSSARY.whoSafeguards.explanation).toContain('36 countries in the 2026 update');
    expect(
      formatIeltsSummary({
        IELTS_overall: 7.0,
        IELTS_listening: 7.5,
        IELTS_reading: 7.0,
        IELTS_writing: 6.5,
        IELTS_speaking: 7.0,
      })
    ).toContain('R 7');
  });

  it('renders LandingPage with startup headline, tagline, CTAs, and product pillars', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Build Your Global Healthcare Career\./i);
    expect(screen.getByText(/Connecting Talent\. Transforming Careers\. Strengthening Healthcare\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Explore Opportunities/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Explore Interactive Demo/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /My Career Simulator/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Clear Country Roadmaps/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Responsible Recruitment/i })).toBeInTheDocument();
  });

  it('renders AuthPage without exposing public administrator credentials', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [],
      })
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByRole('tab', { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Register/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show password/i })).toBeInTheDocument();
    expect(screen.queryByText(/admin@carebridge\.ai/i)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('displays grouped DB suggestions on focus and supports keyboard selection in JobSearchCombobox', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          query: '',
          unsupported_role_detected: null,
          corrected_terms: {},
          supported_roles: [{ value: 'Registered Nurse', label: 'Registered Nurse', open_count: 189 }],
          groups: {
            job_titles: [{ value: 'Registered Nurse — Critical Care & ICU', specialty: 'Critical Care & ICU Nursing', count: 24 }],
            specialties: [{ value: 'Critical Care & ICU Nursing', label: 'ICU & Critical Care', count: 24 }],
            facilities: [{ value: 'Royal Nightingale NHS Foundation Trust', facility_type: 'Public NHS Hospital Trust', country_name: 'United Kingdom', count: 1 }],
            locations: [{ label: 'Germany', country_iso: 'DE', city_region: '', count: 29 }],
            skills: [{ value: 'Basic Life Support (BLS)', count: 120 }],
          },
        }),
      })
    );

    const onCommitSearch = vi.fn();
    render(
      <JobSearchCombobox
        value=""
        onChange={vi.fn()}
        onCommitSearch={onCommitSearch}
        onSelectSpecialty={vi.fn()}
        onSelectFacility={vi.fn()}
        onSelectLocation={vi.fn()}
        onSelectSkill={vi.fn()}
        onSelectRole={vi.fn()}
        onClear={vi.fn()}
      />
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);

    expect(await screen.findByText('Job titles')).toBeInTheDocument();
    expect(screen.getByText('Specialisations')).toBeInTheDocument();
    expect(screen.getByText('Hospitals and facilities')).toBeInTheDocument();
    expect(screen.getByText('Countries and locations')).toBeInTheDocument();
    expect(screen.getByText('Clinical skills')).toBeInTheDocument();

    // Keyboard navigate past Registered Nurse (index 0) to first job title (index 1) and Enter
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommitSearch).toHaveBeenCalledWith('Registered Nurse — Critical Care & ICU');

    vi.unstubAllGlobals();
  });

  it('displays engineering profession and zero false nursing skills for AI/DS resumes on ResumeIntelligencePage', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/profiles/me/resume/extract') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            filename: 'ai_student.pdf',
            page_count: 1,
            verification_status: 'unverified_extracted',
            requires_user_review: true,
            disclaimer: 'Review before saving.',
            user_message: 'Your resume was successfully analysed.',
            candidate_name: 'Arjun Varma',
            profession: 'Engineering / Technology',
            profession_confidence: 'high',
            profession_evidence: ['B.Tech Artificial Intelligence', 'Python, PyTorch, U-Net'],
            requires_profession_confirmation: false,
            domain_supported_for_licensing: false,
            specialization: 'AI & Data Science',
            years_experience: null,
            experience_status: 'not_specified',
            qualifications: [
              {
                degree_title: 'B.Tech in Artificial Intelligence and Data Science',
                institution: 'Horizon Institute of Technology',
                duration_years: 4.0,
                completion_year: 2026,
                is_nursing_degree: false,
              },
            ],
            nursing_qualifications: [],
            institutions: ['Horizon Institute of Technology'],
            work_experience_entries: [],
            projects: ['Brain Tumor Segmentation using U-Net and Sentence Transformers'],
            skills: [],
            clinical_skills: [],
            technical_skills: ['Python', 'PyTorch', 'U-Net', 'Sentence Transformers'],
            general_skills: [],
            certifications: [],
            language_proficiency: {},
            registrations: [],
            exams_detected: {},
            employers: [],
            detected_organizations: [],
            raw_text_preview: 'B.Tech Artificial Intelligence and Data Science',
          }),
        });
      }
      if (url.includes('/profiles/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            display_name: 'Arjun Varma',
            profession: 'Unknown / Pending Confirmation',
            specialization: '',
            years_experience: null,
            skills: [],
            certifications: [],
            language_proficiency: {},
          }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <ResumeIntelligencePage />
        </AuthProvider>
      </MemoryRouter>
    );

    const uploadInput = (await screen.findByLabelText(/Drag & drop PDF resume here/i)) as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4\nAI resume'], 'ai_student.pdf', { type: 'application/pdf' });
    fireEvent.change(uploadInput, { target: { files: [pdfFile] } });

    expect(await screen.findByText(/Detected profession: Engineering \/ Technology/i)).toBeInTheDocument();
    expect(screen.getByText(/No nursing qualifications were found in your resume\./i)).toBeInTheDocument();
    expect(screen.getByText(/Brain Tumor Segmentation using U-Net/i)).toBeInTheDocument();
    expect(screen.queryByText(/Critical Care & ICU Monitoring/i)).not.toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
