import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Shield, UserPlus } from 'lucide-react';
import { apiRequest, type DemoAccount, type UserInfo } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Alert, Badge, Button, Card } from '@/components/ui';

function redirectByRole(user: UserInfo): string {
  if (user.role === 'employer') return '/employer/dashboard';
  if (user.role === 'admin') return '/admin/dashboard';
  return '/candidate/dashboard';
}

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'login';
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'candidate' | 'employer'>('candidate');
  const [organizationName, setOrganizationName] = useState('');
  const [countryIso, setCountryIso] = useState('IN');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<DemoAccount[]>('/auth/demo-accounts')
      .then(setDemoAccounts)
      .catch(() => setDemoAccounts([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let loggedUser: UserInfo;
      if (tab === 'login') {
        loggedUser = await login(email, password);
      } else {
        loggedUser = await register({
          email,
          password,
          full_name: fullName,
          role,
          organization_name: role === 'employer' ? organizationName : undefined,
          country_iso: countryIso,
        });
      }
      navigate(redirectByRole(loggedUser));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demo: DemoAccount) => {
    setError(null);
    setSubmitting(true);
    try {
      const loggedUser = await login(demo.email, demo.password);
      navigate(redirectByRole(loggedUser));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cb-fade-in mx-auto max-w-5xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-[#0a1f3d]">
          Sign In or Explore Interactive Demo
        </h1>
        <p className="text-sm text-slate-600">
          Sign in to your CareBridge AI workspace, create an account, or test the platform using sample Healthcare Professional and Employer accounts.
        </p>
      </div>

      {error && (
        <Alert tone="danger" title="Authentication Error">
          {error}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Standard Sign-In / Registration Form */}
        <Card className="lg:col-span-6 space-y-5">
          <div className="flex gap-2 border-b border-slate-200 pb-3" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => { setTab('login'); setError(null); }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === 'login' ? 'bg-[#0a1f3d] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => { setTab('register'); setError(null); }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === 'register' ? 'bg-[#0a1f3d] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'register' && (
              <>
                <div>
                  <label htmlFor="full-name" className="mb-1.5 block text-sm font-medium text-slate-800">
                    Full name
                  </label>
                  <input
                    id="full-name"
                    name="full_name"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Priya Menon"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="role-select" className="mb-1.5 block text-sm font-medium text-slate-800">
                      Account role
                    </label>
                    <select
                      id="role-select"
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'candidate' | 'employer')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                    >
                      <option value="candidate">Healthcare Professional</option>
                      <option value="employer">Employer / Recruiter</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="country-iso" className="mb-1.5 block text-sm font-medium text-slate-800">
                      Current country
                    </label>
                    <select
                      id="country-iso"
                      value={countryIso}
                      onChange={(e) => setCountryIso(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                    >
                      <option value="IN">India (IN)</option>
                      <option value="PH">Philippines (PH)</option>
                      <option value="GH">Ghana (GH — WHO Safeguard)</option>
                      <option value="NG">Nigeria (NG — WHO Safeguard)</option>
                      <option value="UK">United Kingdom (UK)</option>
                      <option value="DE">Germany (DE)</option>
                      <option value="AE">United Arab Emirates (AE)</option>
                    </select>
                  </div>
                </div>

                {role === 'employer' && (
                  <div>
                    <label htmlFor="org-name" className="mb-1.5 block text-sm font-medium text-slate-800">
                      Healthcare organization name
                    </label>
                    <input
                      id="org-name"
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="e.g. Thames Valley Clinical Trust"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-slate-800">
                Email address
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@hospital.org"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="auth-password" className="text-sm font-medium text-slate-800">
                  Password
                </label>
                <button
                  type="button"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPassword ? 'Hide' : 'Show'} password
                </button>
              </div>
              <input
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={tab === 'register' ? 8 : 1}
                autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
              />
            </div>

            <Button type="submit" disabled={submitting} className="w-full" size="lg">
              {submitting ? 'Authenticating...' : tab === 'login' ? 'Sign In' : 'Create CareBridge Account'}
            </Button>
          </form>
        </Card>

        {/* Sample Interactive Demo Accounts (Candidate & Employer Sandboxes Only) */}
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-700" />
              <h2 className="text-lg font-semibold text-[#0a1f3d]">Interactive Demo Sandbox</h2>
            </div>
            <Badge tone="amber">Sample Data</Badge>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            Explore CareBridge AI right away using sample Healthcare Professional and Employer accounts. Sample accounts
            are kept strictly separate from real user profiles and administrator controls.
          </p>

          <div className="space-y-3">
            {demoAccounts.map((demo) => (
              <div
                key={demo.email}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={demo.role === 'admin' ? 'navy' : demo.role === 'employer' ? 'teal' : 'emerald'}>
                      {demo.role === 'candidate' ? 'HEALTHCARE PROFESSIONAL' : demo.role.toUpperCase()}
                    </Badge>
                    <p className="text-sm font-semibold text-slate-900">
                      {demo.label
                        .replace('Healthcare Professional — ', '')
                        .replace('Employer — ', '')
                        .replace('Dubai DHA', 'Dubai, UAE')
                        .replace('WHO Safeguard Context', 'Ethical Mobility Example')}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600">
                    {demo.description
                      .replace('Synthetic RN profile', 'Sample Registered Nurse profile')
                      .replace('Digital Twin simulation', 'Career Simulator')
                      .replace('Synthetic UK NHS employer sandbox', 'Sample UK NHS employer workspace')
                      .replace('Synthetic Dubai DHA employer sandbox', 'Sample Dubai employer workspace')}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">{demo.email}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(demo)}
                  className="shrink-0 border-teal-600 text-teal-800 hover:bg-teal-50"
                >
                  Enter Demo
                </Button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
