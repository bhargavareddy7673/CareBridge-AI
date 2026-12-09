import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  ClipboardCheck,
  Cpu,
  FileSearch,
  FolderCheck,
  GitBranch,
  Globe2,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PlusCircle,
  Route as RouteIcon,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BrandLogo } from '@/components/BrandLogo';
import { Badge, Button } from '@/components/ui';
import { cleanPersonName } from '@/lib/carebridgeLabels';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const CANDIDATE_NAV: NavItem[] = [
  { to: '/candidate/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { to: '/candidate/profile', label: 'My Profile', icon: <User className="h-4 w-4" /> },
  { to: '/candidate/resume', label: 'My Resume', icon: <FileSearch className="h-4 w-4" /> },
  { to: '/candidate/jobs', label: 'Find Jobs', icon: <Globe2 className="h-4 w-4" /> },
  { to: '/candidate/digital-twin', label: 'My Career Simulator', icon: <Cpu className="h-4 w-4" /> },
  { to: '/candidate/knowledge-graph', label: 'Country Requirements', icon: <GitBranch className="h-4 w-4" /> },
  { to: '/candidate/pathway-optimizer', label: 'My Career Roadmap', icon: <RouteIcon className="h-4 w-4" /> },
  { to: '/candidate/applications', label: 'My Applications', icon: <ClipboardCheck className="h-4 w-4" /> },
  { to: '/candidate/credentials', label: 'My Documents', icon: <FolderCheck className="h-4 w-4" /> },
  { to: '/candidate/assistant', label: 'Career Assistant', icon: <MessageSquareText className="h-4 w-4" /> },
];

const EMPLOYER_NAV: NavItem[] = [
  { to: '/employer/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { to: '/employer/post-job', label: 'Post a Job', icon: <PlusCircle className="h-4 w-4" /> },
  { to: '/employer/jobs', label: 'Manage Jobs', icon: <Briefcase className="h-4 w-4" /> },
  { to: '/employer/candidates', label: 'Find Candidates', icon: <Users className="h-4 w-4" /> },
  { to: '/employer/applications', label: 'Applications', icon: <Inbox className="h-4 w-4" /> },
  { to: '/employer/workforce-simulator', label: 'Workforce Planner', icon: <Activity className="h-4 w-4" /> },
  { to: '/employer/ethics', label: 'Responsible Hiring', icon: <ShieldCheck className="h-4 w-4" /> },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Governance Console', icon: <UserCheck className="h-4 w-4" /> },
  { to: '/admin/ai-evaluation', label: 'Technical Evaluation', icon: <BarChart3 className="h-4 w-4" /> },
  { to: '/employer/ethics', label: 'Responsible Hiring', icon: <ShieldCheck className="h-4 w-4" /> },
  { to: '/candidate/knowledge-graph', label: 'Country Requirements', icon: <GitBranch className="h-4 w-4" /> },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems =
    user?.role === 'employer'
      ? EMPLOYER_NAV
      : user?.role === 'admin'
      ? ADMIN_NAV
      : CANDIDATE_NAV;

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            )}
            <Link to="/" className="no-underline">
              <BrandLogo variant="dark" showSubtitle />
            </Link>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <div className="hidden sm:flex items-center gap-2.5 text-right">
                  <div>
                    <p className="text-sm font-semibold text-[#0a1f3d] leading-tight">
                      {cleanPersonName(user.full_name)}
                    </p>
                    <p className="text-xs text-slate-500 capitalize">
                      {user.role === 'candidate' ? 'Healthcare Professional' : user.role}
                    </p>
                  </div>
                  {user.is_demo && <Badge tone="amber">Sample Account</Badge>}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Sign out"
                  onClick={handleLogout}
                  className="text-slate-700"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            ) : (
              <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-4">
                <a
                  href="/#professionals"
                  className="hidden md:inline text-sm font-medium text-slate-600 hover:text-[#0a1f3d]"
                >
                  For Professionals
                </a>
                <a
                  href="/#employers"
                  className="hidden md:inline text-sm font-medium text-slate-600 hover:text-[#0a1f3d]"
                >
                  For Employers
                </a>
                <Link to="/auth">
                  <Button variant="ghost" size="sm" className="whitespace-nowrap text-slate-700">
                    Sign In
                  </Button>
                </Link>
                <Link to="/auth?tab=register">
                  <Button variant="secondary" size="sm" className="whitespace-nowrap text-xs sm:text-sm">
                    Get Started
                  </Button>
                </Link>
              </nav>
            )}
          </div>
        </div>
      </header>

      {user?.is_demo && (
        <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-1.5 text-center text-xs font-medium text-amber-950">
          Interactive Sample Mode — Profiles, jobs, and candidate pools shown here use fictional sample data for exploration.
        </div>
      )}

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        {user && (
          <>
            <aside className="hidden lg:block w-64 shrink-0">
              <nav
                aria-label="Workspace navigation"
                className="sticky top-20 space-y-1 rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
              >
                <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {user.role === 'candidate' ? 'Career Workspace' : `${user.role} Workspace`}
                </p>
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-[#0a1f3d] text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-[#0a1f3d]'
                      )
                    }
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </nav>
            </aside>

            {mobileOpen && (
              <div className="fixed inset-0 z-40 lg:hidden">
                <div
                  className="fixed inset-0 bg-slate-950/50"
                  onClick={() => setMobileOpen(false)}
                  aria-hidden="true"
                />
                <nav
                  aria-label="Mobile navigation"
                  className="relative z-50 flex h-full w-72 flex-col gap-1 bg-white p-4 shadow-xl overflow-y-auto"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
                    <BrandLogo variant="dark" />
                    <button
                      type="button"
                      onClick={() => setMobileOpen(false)}
                      aria-label="Close navigation menu"
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  {navItems.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-medium',
                          isActive ? 'bg-[#0a1f3d] text-white' : 'text-slate-700 hover:bg-slate-100'
                        )
                      }
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </NavLink>
                  ))}
                </nav>
              </div>
            )}
          </>
        )}

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {children}
        </main>
      </div>

      <footer className="border-t border-slate-200 bg-white py-6 text-xs text-slate-600">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo variant="dark" />
            <span className="text-slate-400">|</span>
            <span>Connecting Talent. Transforming Careers. Strengthening Healthcare.</span>
          </div>
          <p className="text-slate-500">
            Currently supporting Registered Nurses targeting the United Kingdom, Germany, and the United Arab Emirates.
          </p>
        </div>
      </footer>
    </div>
  );
}
