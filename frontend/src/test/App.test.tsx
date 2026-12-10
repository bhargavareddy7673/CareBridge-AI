import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { JobSearchCombobox } from '@/components/JobSearchCombobox';
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';
import { AuthProvider } from '@/context/AuthContext';
import { formatIeltsSummary, formatPathwayTag } from '@/lib/carebridgeLabels';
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
});
