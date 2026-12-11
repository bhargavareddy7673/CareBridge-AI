import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppLayout } from '@/components/Layout';
import { Alert, Button, LoadingState } from '@/components/ui';

// Eager load public/entry views; code-split feature pages for fast mobile load (Modern Web Guidance)
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';

const CandidateDashboardPage = lazy(() =>
  import('@/pages/CandidateDashboardPage').then((m) => ({ default: m.CandidateDashboardPage }))
);
const CandidateProfilePage = lazy(() =>
  import('@/pages/CandidateProfilePage').then((m) => ({ default: m.CandidateProfilePage }))
);
const ResumeIntelligencePage = lazy(() =>
  import('@/pages/ResumeIntelligencePage').then((m) => ({ default: m.ResumeIntelligencePage }))
);
const JobExplorerPage = lazy(() =>
  import('@/pages/JobExplorerPage').then((m) => ({ default: m.JobExplorerPage }))
);
const JobDetailsPage = lazy(() =>
  import('@/pages/JobDetailsPage').then((m) => ({ default: m.JobDetailsPage }))
);
const LiveJobDetailsPage = lazy(() =>
  import('@/pages/LiveJobDetailsPage').then((m) => ({ default: m.LiveJobDetailsPage }))
);
const CareerPlanPage = lazy(() =>
  import('@/pages/CareerPlanPage').then((m) => ({ default: m.CareerPlanPage }))
);
const ApplicationTrackerPage = lazy(() =>
  import('@/pages/ApplicationTrackerPage').then((m) => ({ default: m.ApplicationTrackerPage }))
);
const CredentialVaultPage = lazy(() =>
  import('@/pages/CredentialVaultPage').then((m) => ({ default: m.CredentialVaultPage }))
);
const CareerAssistantPage = lazy(() =>
  import('@/pages/CareerAssistantPage').then((m) => ({ default: m.CareerAssistantPage }))
);
const EmployerDashboardPage = lazy(() =>
  import('@/pages/EmployerDashboardPage').then((m) => ({ default: m.EmployerDashboardPage }))
);
const EmployerJobsPage = lazy(() =>
  import('@/pages/EmployerJobsPage').then((m) => ({ default: m.EmployerJobsPage }))
);
const CandidateSearchPage = lazy(() =>
  import('@/pages/CandidateSearchPage').then((m) => ({ default: m.CandidateSearchPage }))
);
const WorkforceSimulatorPage = lazy(() =>
  import('@/pages/WorkforceSimulatorPage').then((m) => ({ default: m.WorkforceSimulatorPage }))
);
const EthicsDashboardPage = lazy(() =>
  import('@/pages/EthicsDashboardPage').then((m) => ({ default: m.EthicsDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AiEvaluationPage = lazy(() =>
  import('@/pages/AiEvaluationPage').then((m) => ({ default: m.AiEvaluationPage }))
);

class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <Alert tone="danger" title="Something did not load cleanly">
          <p className="mb-3">Please refresh or return to your home workspace.</p>
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            Reload Page
          </Button>
        </Alert>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: Array<'candidate' | 'employer' | 'admin'>;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Checking your session..." />;
  if (!user) return <Navigate to="/auth" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const target =
      user.role === 'employer'
        ? '/employer/dashboard'
        : user.role === 'admin'
        ? '/admin/dashboard'
        : '/candidate/dashboard';
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <AppLayout>
      <RouteErrorBoundary>
        <Suspense fallback={<LoadingState label="Opening page..." />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />

            {/* Candidate Consumer Routes */}
            <Route
              path="/candidate/dashboard"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CandidateDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/profile"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CandidateProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/resume"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <ResumeIntelligencePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/jobs"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <JobExplorerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/jobs/:jobId"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <JobDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/live-jobs/:liveJobId"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <LiveJobDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/career-plan"
              element={
                <ProtectedRoute allowedRoles={['candidate', 'employer', 'admin']}>
                  <CareerPlanPage defaultSection="checklist" />
                </ProtectedRoute>
              }
            />
            {/* Legacy direct deep-links routed cleanly into the Unified Career Plan */}
            <Route
              path="/candidate/digital-twin"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CareerPlanPage defaultSection="simulator" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/knowledge-graph"
              element={
                <ProtectedRoute allowedRoles={['candidate', 'employer', 'admin']}>
                  <CareerPlanPage defaultSection="checklist" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/pathway-optimizer"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CareerPlanPage defaultSection="compare" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/skill-gaps"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CareerPlanPage defaultSection="skills" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/applications"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <ApplicationTrackerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/credentials"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CredentialVaultPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/candidate/assistant"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CareerAssistantPage />
                </ProtectedRoute>
              }
            />

            {/* Employer Routes */}
            <Route
              path="/employer/dashboard"
              element={
                <ProtectedRoute allowedRoles={['employer']}>
                  <EmployerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/post-job"
              element={
                <ProtectedRoute allowedRoles={['employer']}>
                  <EmployerJobsPage mode="post" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/jobs"
              element={
                <ProtectedRoute allowedRoles={['employer']}>
                  <EmployerJobsPage mode="jobs" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/applications"
              element={
                <ProtectedRoute allowedRoles={['employer']}>
                  <EmployerJobsPage mode="applications" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/candidates"
              element={
                <ProtectedRoute allowedRoles={['employer']}>
                  <CandidateSearchPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/workforce-simulator"
              element={
                <ProtectedRoute allowedRoles={['employer']}>
                  <WorkforceSimulatorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/ethics"
              element={
                <ProtectedRoute allowedRoles={['employer', 'admin']}>
                  <EthicsDashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Governance & Technical Evaluation */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/ai-evaluation"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AiEvaluationPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </AppLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
