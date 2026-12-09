import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppLayout } from '@/components/Layout';
import { LoadingState } from '@/components/ui';
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';
import { CandidateDashboardPage } from '@/pages/CandidateDashboardPage';
import { CandidateProfilePage } from '@/pages/CandidateProfilePage';
import { ResumeIntelligencePage } from '@/pages/ResumeIntelligencePage';
import { JobExplorerPage } from '@/pages/JobExplorerPage';
import { JobDetailsPage } from '@/pages/JobDetailsPage';
import { DigitalTwinStudioPage } from '@/pages/DigitalTwinStudioPage';
import { KnowledgeGraphPage } from '@/pages/KnowledgeGraphPage';
import { PathwayOptimizerPage } from '@/pages/PathwayOptimizerPage';
import { SkillGapAnalysisPage } from '@/pages/SkillGapAnalysisPage';
import { ApplicationTrackerPage } from '@/pages/ApplicationTrackerPage';
import { CredentialVaultPage } from '@/pages/CredentialVaultPage';
import { CareerAssistantPage } from '@/pages/CareerAssistantPage';
import { EmployerDashboardPage } from '@/pages/EmployerDashboardPage';
import { EmployerJobsPage } from '@/pages/EmployerJobsPage';
import { CandidateSearchPage } from '@/pages/CandidateSearchPage';
import { WorkforceSimulatorPage } from '@/pages/WorkforceSimulatorPage';
import { EthicsDashboardPage } from '@/pages/EthicsDashboardPage';
import { AdminDashboardPage } from '@/pages/AdminDashboardPage';
import { AiEvaluationPage } from '@/pages/AiEvaluationPage';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: Array<'candidate' | 'employer' | 'admin'>;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Verifying session..." />;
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
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth" element={<AuthPage />} />

        {/* Candidate Routes */}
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
          path="/candidate/digital-twin"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <DigitalTwinStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/knowledge-graph"
          element={
            <ProtectedRoute allowedRoles={['candidate', 'employer', 'admin']}>
              <KnowledgeGraphPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/pathway-optimizer"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <PathwayOptimizerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/skill-gaps"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <SkillGapAnalysisPage />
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

        {/* Admin Routes */}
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
