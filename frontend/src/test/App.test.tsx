import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';
import { AuthProvider } from '@/context/AuthContext';
import { formatCurrency, formatPct } from '@/lib/utils';

describe('CareBridge AI Frontend Core', () => {
  it('formats unknown currency values transparently without fabricating zeros', () => {
    expect(formatCurrency(null)).toBe('Unknown / varies by state');
    expect(formatCurrency(undefined)).toBe('Unknown / varies by state');
    expect(formatCurrency(1226)).toBe('$1,226');
    expect(formatPct(0.843)).toBe('84%');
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
});
