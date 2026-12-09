import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Cpu,
  Globe2,
  Route as RouteIcon,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

export function LandingPage() {
  const { user } = useAuth();

  const homeRoute =
    user?.role === 'employer'
      ? '/employer/dashboard'
      : user?.role === 'admin'
      ? '/admin/dashboard'
      : '/candidate/dashboard';

  return (
    <div className="space-y-14 pb-10">
      {/* Hero Section — Clean Startup SaaS Split Layout with Product Preview */}
      <section className="cb-fade-in overflow-hidden rounded-2xl border border-[#12315c] bg-[#0a1f3d] px-6 py-10 text-white shadow-sm sm:px-10 sm:py-14">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-300">
              Connecting Talent. Transforming Careers. Strengthening Healthcare.
            </p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
              Build Your Global Healthcare Career.
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              Discover international healthcare opportunities, understand your eligibility, and plan your next career move
              with intelligent, personalised guidance.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              {user ? (
                <Link to={homeRoute}>
                  <Button variant="secondary" size="lg">
                    Open Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/auth?tab=register">
                    <Button variant="secondary" size="lg">
                      Explore Opportunities
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/auth">
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-white/25 bg-white/10 text-white hover:bg-white/20"
                    >
                      Explore Interactive Demo
                    </Button>
                  </Link>
                </>
              )}
            </div>
            <p className="text-xs text-slate-300">
              Dedicated licensing guidance for Registered Nurses across the United Kingdom, Germany, and the United Arab Emirates.
            </p>
          </div>

          {/* Product Preview Illustration (My Career Simulator Preview) */}
          <div className="lg:col-span-5">
            <div
              className="rounded-xl border border-white/15 bg-[#0f294d] p-5 shadow-lg"
              aria-label="CareBridge AI Career Simulator product preview"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <p className="text-xs font-semibold text-teal-300">My Career Simulator</p>
                  <p className="text-sm font-semibold text-white">United Kingdom &amp; Dubai Readiness</p>
                </div>
                <span className="rounded-full border border-teal-400/30 bg-teal-500/20 px-2.5 py-0.5 text-[11px] font-medium text-teal-100">
                  Sample Preview
                </span>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Job Match</span>
                    <span className="font-semibold text-teal-300">Critical Care &amp; ICU</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-4/5 rounded-full bg-teal-400" />
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-white/5 p-3 space-y-2">
                  <p className="font-medium text-slate-200">Licensing Steps</p>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Home Nursing License &amp; Degree
                    </span>
                    <span className="text-emerald-300">Met</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 text-amber-200">
                      <RouteIcon className="h-3.5 w-3.5" /> English Language &amp; Licensing Exam
                    </span>
                    <span className="text-amber-200">Simulated</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div className="rounded-lg border border-teal-400/20 bg-teal-500/10 p-2.5">
                    <span className="block text-slate-300">Lowest Estimated Cost</span>
                    <span className="mt-0.5 block font-semibold text-white">Clear fee breakdown</span>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                    <span className="block text-slate-300">Responsible Hiring</span>
                    <span className="mt-0.5 block font-semibold text-white">WHO 2023 aligned</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Product Workflows */}
      <section aria-labelledby="capabilities-heading" className="space-y-6">
        <div className="max-w-2xl space-y-1.5">
          <h2 id="capabilities-heading" className="text-2xl font-bold text-[#0a1f3d]">
            Clarity Across Borders, Credentials, and Career Decisions
          </h2>
          <p className="text-sm text-slate-600">
            CareBridge AI replaces guesswork with transparent licensing requirements, what-if career planning, and ethical hiring tools.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <Card className="cb-card-interactive space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Cpu className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-[#0a1f3d]">My Career Simulator</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Powered by Career Digital Twin technology: see how passing an English test, completing a licensing exam, or
              adjusting your budget changes your eligibility before committing.
            </p>
          </Card>

          <Card className="cb-card-interactive space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Compass className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-[#0a1f3d]">Clear Country Roadmaps</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Follow step-by-step licensing checklists with official authority links, cost estimates, and timelines for the
              United Kingdom, Germany, and the United Arab Emirates.
            </p>
          </Card>

          <Card className="cb-card-interactive space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-[#0a1f3d]">Responsible Recruitment</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Built-in listing safety checks flag upfront-fee warnings while WHO workforce safeguard prompts support fair,
              non-discriminatory international hiring.
            </p>
          </Card>
        </div>
      </section>

      {/* Role-Specific Value Propositions */}
      <section className="grid gap-6 md:grid-cols-2">
        <Card id="professionals" className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0a1f3d] text-white">
              <Stethoscope className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-semibold text-[#0a1f3d]">For Healthcare Professionals</h2>
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>Upload your PDF resume to extract skills and review every field before saving.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>Compare roles with clear separation between skill fit and mandatory licensing status.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>Store credential documents with tamper-detection records and track applications end to end.</span>
            </li>
          </ul>
          <Link to="/auth?tab=register" className="inline-block pt-1">
            <Button variant="outline" size="sm">
              Create Professional Account <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </Card>

        <Card id="employers" className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Building2 className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-semibold text-[#0a1f3d]">For Employers &amp; Recruiters</h2>
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>Publish vacancies with automated listing safety checks and clear licensing criteria.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>Search candidates with transparent skill &amp; eligibility explanations free from nationality bias.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>Model workforce training uplift and adhere to WHO ethical recruitment guidance.</span>
            </li>
          </ul>
          <Link to="/auth" className="inline-block pt-1">
            <Button variant="outline" size="sm">
              Try Employer Sandbox <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </Card>
      </section>

      {/* Transparent Principles Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 mb-3">
          <Globe2 className="h-5 w-5 text-teal-700" />
          <h2 className="text-base font-semibold text-[#0a1f3d]">Transparency &amp; Responsible Guidance Standards</h2>
        </div>
        <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
          <p>• Official statutory fees are separated from estimated preparation timelines.</p>
          <p>• State-dependent rules without verified fixed fees remain transparently marked unknown.</p>
          <p>• High skill similarity never overrides missing mandatory healthcare licensing.</p>
          <p>• Document uploads track file integrity separately from official authority verification.</p>
          <p>• Career guidance cites official public regulatory portals or abstains when unverified.</p>
          <p>• Sample demo profiles and vacancies are explicitly labeled as synthetic demonstration data.</p>
        </div>
      </section>
    </div>
  );
}
