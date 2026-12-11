import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  ClipboardCheck,
  Compass,
  FolderCheck,
  Home,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PlusCircle,
  Search,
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
  shortLabel?: string;
  label: string;
  icon: React.ReactNode;
  matchPrefixes?: string[];
}

const CANDIDATE_DESKTOP_NAV: NavItem[] = [
  { to: '/candidate/dashboard', label: 'Home', icon: <Home className="h-4 w-4" aria-hidden="true" /> },
  {
    to: '/candidate/jobs',
    label: 'Find Jobs',
    icon: <Search className="h-4 w-4" aria-hidden="true" />,
    matchPrefixes: ['/candidate/jobs'],
  },
  {
    to: '/candidate/career-plan',
    label: 'Career Plan',
    icon: <Compass className="h-4 w-4" aria-hidden="true" />,
    matchPrefixes: [
      '/candidate/career-plan',
      '/candidate/digital-twin',
      '/candidate/knowledge-graph',
      '/candidate/pathway-optimizer',
      '/candidate/skill-gaps',
    ],
  },
  {
    to: '/candidate/applications',
    label: 'Applications',
    icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
  },
  {
    to: '/candidate/profile',
    label: 'Profile & Resume',
    icon: <User className="h-4 w-4" aria-hidden="true" />,
    matchPrefixes: ['/candidate/profile', '/candidate/resume'],
  },
  {
    to: '/candidate/credentials',
    label: 'My Documents',
    icon: <FolderCheck className="h-4 w-4" aria-hidden="true" />,
  },
  {
    to: '/candidate/assistant',
    label: 'Career Help',
    icon: <MessageSquareText className="h-4 w-4" aria-hidden="true" />,
  },
];

const CANDIDATE_BOTTOM_NAV: NavItem[] = [
  { to: '/candidate/dashboard', label: 'Home', shortLabel: 'Home', icon: <Home className="h-5 w-5" aria-hidden="true" /> },
  {
    to: '/candidate/jobs',
    label: 'Jobs',
    shortLabel: 'Jobs',
    icon: <Search className="h-5 w-5" aria-hidden="true" />,
    matchPrefixes: ['/candidate/jobs'],
  },
  {
    to: '/candidate/career-plan',
    label: 'Career Plan',
    shortLabel: 'Career Plan',
    icon: <Compass className="h-5 w-5" aria-hidden="true" />,
    matchPrefixes: [
      '/candidate/career-plan',
      '/candidate/digital-twin',
      '/candidate/knowledge-graph',
      '/candidate/pathway-optimizer',
      '/candidate/skill-gaps',
    ],
  },
  {
    to: '/candidate/applications',
    label: 'Applications',
    shortLabel: 'Applied',
    icon: <ClipboardCheck className="h-5 w-5" aria-hidden="true" />,
  },
  {
    to: '/candidate/profile',
    label: 'Profile',
    shortLabel: 'Profile',
    icon: <User className="h-5 w-5" aria-hidden="true" />,
    matchPrefixes: ['/candidate/profile', '/candidate/resume', '/candidate/credentials'],
  },
];

const EMPLOYER_NAV: NavItem[] = [
  { to: '/employer/dashboard', label: 'Overview', shortLabel: 'Home', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/post-job', label: 'Post a Job', shortLabel: 'Post', icon: <PlusCircle className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/jobs', label: 'Manage Jobs', shortLabel: 'Jobs', icon: <Briefcase className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/candidates', label: 'Find Candidates', shortLabel: 'Candidates', icon: <Users className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/applications', label: 'Applications', shortLabel: 'Inbox', icon: <Inbox className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/workforce-simulator', label: 'Workforce Planner', icon: <Activity className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/ethics', label: 'Responsible Hiring', icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" /> },
];

const EMPLOYER_BOTTOM_NAV = EMPLOYER_NAV.slice(0, 5);

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Governance Console', shortLabel: 'Console', icon: <UserCheck className="h-4 w-4" aria-hidden="true" /> },
  { to: '/admin/ai-evaluation', label: 'Technical Evaluation', shortLabel: 'Evaluation', icon: <BarChart3 className="h-4 w-4" aria-hidden="true" /> },
  { to: '/employer/ethics', label: 'Responsible Hiring', shortLabel: 'Ethics', icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" /> },
  { to: '/candidate/career-plan', label: 'Licensing Reference', shortLabel: 'Rules', icon: <Compass className="h-4 w-4" aria-hidden="true" /> },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'CareBridge AI — Build Your Global Healthcare Career',
  '/auth': 'Sign In or Demo | CareBridge AI',
  '/candidate/dashboard': 'Home | CareBridge AI',
  '/candidate/jobs': 'Find Jobs | CareBridge AI',
  '/candidate/career-plan': 'Career Plan | CareBridge AI',
  '/candidate/digital-twin': 'Explore Your Future Career | CareBridge AI',
  '/candidate/knowledge-graph': 'Country Requirements | CareBridge AI',
  '/candidate/pathway-optimizer': 'Career Roadmap | CareBridge AI',
  '/candidate/skill-gaps': 'Skills & Licensing | CareBridge AI',
  '/candidate/applications': 'Applications | CareBridge AI',
  '/candidate/profile': 'Profile & Resume | CareBridge AI',
  '/candidate/resume': 'Upload Resume | CareBridge AI',
  '/candidate/credentials': 'My Documents | CareBridge AI',
  '/candidate/assistant': 'Career Help | CareBridge AI',
  '/employer/dashboard': 'Employer Overview | CareBridge AI',
  '/employer/post-job': 'Post a Job | CareBridge AI',
  '/employer/jobs': 'Manage Jobs | CareBridge AI',
  '/employer/candidates': 'Find Candidates | CareBridge AI',
  '/employer/applications': 'Applications | CareBridge AI',
  '/employer/workforce-simulator': 'Workforce Planner | CareBridge AI',
  '/employer/ethics': 'Responsible Hiring | CareBridge AI',
  '/admin/dashboard': 'Governance Console | CareBridge AI',
  '/admin/ai-evaluation': 'Technical Evaluation | CareBridge AI',
};

function isItemActive(pathname: string, item: NavItem): boolean {
  if (pathname === item.to) return true;
  return Boolean(item.matchPrefixes?.some((prefix) => pathname.startsWith(prefix)));
}

function formatAccountSubtitle(user: { role: string; profession?: string | null }): string {
  if (user.role === 'candidate') {
    const prof = (user.profession || '').trim();
    if (prof && !prof.startsWith('Unknown')) {
      return prof;
    }
    return 'Candidate';
  }
  if (user.role === 'employer') return 'Employer';
  if (user.role === 'admin') return 'Administrator';
  return user.role;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const exactTitle = ROUTE_TITLES[location.pathname];
    if (exactTitle) {
      document.title = exactTitle;
    } else if (location.pathname.startsWith('/candidate/jobs/')) {
      document.title = 'Job Details | CareBridge AI';
    }
  }, [location.pathname]);

  const desktopNav =
    user?.role === 'employer'
      ? EMPLOYER_NAV
      : user?.role === 'admin'
      ? ADMIN_NAV
      : CANDIDATE_DESKTOP_NAV;

  const bottomNav =
    user?.role === 'employer'
      ? EMPLOYER_BOTTOM_NAV
      : user?.role === 'admin'
      ? ADMIN_NAV
      : CANDIDATE_BOTTOM_NAV;

  const handleLogout = () => {
    setMobileOpen(false);
    logout();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {user && (
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer shrink-0"
              >
                {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            )}
            <Link to={user ? (user.role === 'employer' ? '/employer/dashboard' : user.role === 'admin' ? '/admin/dashboard' : '/candidate/dashboard') : '/'} className="no-underline shrink-0">
              <BrandLogo variant="dark" showSubtitle />
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <>
                <div className="hidden sm:flex items-center gap-2.5 text-right">
                  <div>
                    <p className="text-sm font-semibold text-[#0a1f3d] leading-tight">
                      {cleanPersonName(user.full_name)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatAccountSubtitle(user)}
                    </p>
                  </div>
                  {user.is_demo && <Badge tone="amber">Sample</Badge>}
                </div>
                {user.is_demo && (
                  <Badge tone="amber" className="sm:hidden">
                    Sample
                  </Badge>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Sign out"
                  onClick={handleLogout}
                  className="text-slate-700"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            ) : (
              <nav aria-label="Primary" className="flex items-center gap-1.5 sm:gap-4">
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
        <div className="border-b border-amber-200 bg-amber-50/90 px-3 py-1.5 text-center text-[11px] sm:text-xs font-medium text-amber-950">
          Interactive Sample Mode — Profiles, jobs, and candidate pools shown here use fictional sample data for exploration.
        </div>
      )}

      <div
        className={cn(
          'mx-auto flex w-full max-w-7xl flex-1 gap-6 px-3 py-4 sm:px-6 sm:py-6',
          user && 'cb-main-safe-bottom'
        )}
      >
        {user && (
          <>
            <aside className="hidden lg:block w-60 shrink-0">
              <nav
                aria-label="Workspace"
                className="sticky top-20 space-y-1 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
              >
                <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {user.role === 'candidate' ? 'My Workspace' : `${user.role} Workspace`}
                </p>
                {desktopNav.map((item) => {
                  const active = isItemActive(location.pathname, item);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        active
                          ? 'bg-[#0a1f3d] text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-[#0a1f3d]'
                      )}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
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
                  aria-label="Mobile menu"
                  className="relative z-50 flex h-full w-72 max-w-[85vw] flex-col gap-1 bg-white p-4 shadow-xl overflow-y-auto"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
                    <BrandLogo variant="dark" />
                    <button
                      type="button"
                      onClick={() => setMobileOpen(false)}
                      aria-label="Close navigation menu"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mb-2 rounded-xl bg-slate-50 px-3 py-2.5">
                    <p className="text-sm font-semibold text-[#0a1f3d]">{cleanPersonName(user.full_name)}</p>
                    <p className="text-xs text-slate-500">
                      {formatAccountSubtitle(user)}
                    </p>
                  </div>
                  {desktopNav.map((item) => {
                    const active = isItemActive(location.pathname, item);
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium min-h-11',
                          active ? 'bg-[#0a1f3d] text-white' : 'text-slate-700 hover:bg-slate-100'
                        )}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                  <div className="mt-auto border-t border-slate-200 pt-3">
                    <Button variant="outline" onClick={handleLogout} className="w-full justify-start">
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Sign out
                    </Button>
                  </div>
                </nav>
              </div>
            )}
          </>
        )}

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Consumer Bottom Navigation */}
      {user && (
        <nav
          aria-label="Mobile navigation"
          className="cb-bottom-nav fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden shadow-[0_-4px_20px_rgba(10,31,61,0.06)]"
        >
          <ul className="mx-auto grid max-w-lg grid-cols-5 gap-1">
            {bottomNav.map((item) => {
              const active = isItemActive(location.pathname, item);
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium min-h-12 transition-colors',
                      active
                        ? 'text-teal-800 bg-teal-50/90 font-semibold'
                        : 'text-slate-600 hover:text-[#0a1f3d]'
                    )}
                  >
                    <span className={cn(active ? 'text-teal-700' : 'text-slate-500')}>{item.icon}</span>
                    <span className="truncate max-w-full leading-tight">{item.shortLabel || item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <footer className={cn('border-t border-slate-200 bg-white py-5 text-xs text-slate-600', user && 'hidden lg:block')}>
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6">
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
