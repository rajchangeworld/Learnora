import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, useParams } from 'react-router-dom';
import { AdminLayout } from '../components/layout/AdminLayout';
import { PublicLayout } from '../components/layout/PublicLayout';
import { AdaptiveLayout, StudentLayout } from '../components/layout/StudentLayout';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import { GuestOnly, RequireAuth, RequireOnboarded } from '../features/auth/guards';
import HomePage from '../pages/HomePage';
import { RouteError } from './RouteError';

// Route-level code splitting: only the home page ships in the initial bundle.
const BoardsPage = lazy(() => import('../pages/BoardsPage'));
const BoardDetailPage = lazy(() => import('../pages/BoardDetailPage'));
const AboutPage = lazy(() => import('../pages/AboutPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));
const PlannedPage = lazy(() => import('../pages/PlannedPage'));

const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage'));
const GuardianConsentPage = lazy(() => import('../pages/auth/GuardianConsentPage'));

const OnboardingPage = lazy(() => import('../pages/student/OnboardingPage'));
const DashboardPage = lazy(() => import('../pages/student/DashboardPage'));
const ProfilePage = lazy(() => import('../pages/student/ProfilePage'));
const SettingsPage = lazy(() => import('../pages/student/SettingsPage'));
const AnalyticsPage = lazy(() => import('../pages/student/AnalyticsPage'));
const PlannerPage = lazy(() => import('../pages/student/PlannerPage'));
const BookmarksPage = lazy(() => import('../pages/student/BookmarksPage'));
const NotificationsPage = lazy(() => import('../pages/student/NotificationsPage'));
const SearchPage = lazy(() => import('../pages/student/SearchPage'));
const DoubtsPage = lazy(() => import('../pages/student/DoubtsPage').then((m) => ({ default: m.DoubtsPage })));
const DoubtPage = lazy(() => import('../pages/student/DoubtsPage').then((m) => ({ default: m.DoubtPage })));

const LearnPage = lazy(() => import('../pages/learn/LearnPage'));
const SubjectPage = lazy(() => import('../pages/learn/SubjectPage'));
const ChapterPage = lazy(() => import('../pages/learn/ChapterPage'));
const MaterialPage = lazy(() => import('../pages/learn/MaterialPage'));
const VideosPage = lazy(() => import('../pages/learn/VideosPage'));
const VideoPage = lazy(() => import('../pages/learn/VideoPage'));
const PapersPage = lazy(() => import('../pages/learn/PapersPage'));
const PaperPage = lazy(() => import('../pages/learn/PaperPage'));
const NewsListPage = lazy(() => import('../pages/learn/NewsPage').then((m) => ({ default: m.NewsListPage })));
const NewsDetailPage = lazy(() => import('../pages/learn/NewsPage').then((m) => ({ default: m.NewsDetailPage })));

const TestsPage = lazy(() => import('../pages/exams/TestsPage'));
const TestInfoPage = lazy(() => import('../pages/exams/TestInfoPage'));
const ExamPage = lazy(() => import('../pages/exams/ExamPage'));
const ResultPage = lazy(() => import('../pages/exams/ResultPage'));

const admin = () => import('../pages/admin/AdminPages');
const AdminHomePage = lazy(() => admin().then((m) => ({ default: m.AdminHomePage })));
const VerificationQueuePage = lazy(() => admin().then((m) => ({ default: m.VerificationQueuePage })));
const UsersPage = lazy(() => admin().then((m) => ({ default: m.UsersPage })));
const ImportPage = lazy(() => admin().then((m) => ({ default: m.ImportPage })));
const EvaluationsPage = lazy(() => admin().then((m) => ({ default: m.EvaluationsPage })));
const EvaluateAttemptPage = lazy(() => admin().then((m) => ({ default: m.EvaluateAttemptPage })));
const PlatformSettingsPage = lazy(() => admin().then((m) => ({ default: m.PlatformSettingsPage })));
const ActivityPage = lazy(() => admin().then((m) => ({ default: m.ActivityPage })));
const ResourceListPage = lazy(() => import('../pages/admin/ResourceListPage'));
const ResourceEditPage = lazy(() => import('../pages/admin/ResourceEditPage'));

const planned = (title: string, description: string) => <PlannedPage title={title} description={description} />;

function Root() {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="min-h-dvh bg-canvas" aria-busy="true" />}>
        <Outlet />
      </Suspense>
    </AuthProvider>
  );
}

/** Staff without reports permission land on content instead of the overview. */
function AdminIndex() {
  const { user } = useAuth();
  if (user?.permissions.includes('reports:view')) return <AdminHomePage />;
  if (user?.permissions.includes('attempts:evaluate') && !user.permissions.includes('content:create')) return <Navigate to="/admin/evaluations" replace />;
  return <Navigate to="/admin/materials" replace />;
}

function NotesRedirect() {
  const { id } = useParams();
  return <Navigate to={`/materials/${id}`} replace />;
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'boards', element: <BoardsPage /> },
          { path: 'boards/:slug', element: <BoardDetailPage /> },
          { path: 'about', element: <AboutPage /> },
          { path: 'resources', element: <Navigate to="/learn" replace /> },
          { path: 'contact', element: planned('Contact us', 'A contact form is on its way.') },
          { path: 'privacy', element: planned('Privacy policy', 'Our privacy policy is being prepared with legal review before public launch.') },
          { path: 'terms', element: planned('Terms of use', 'Our terms are being prepared with legal review before public launch.') },
        ],
      },

      // Public, SEO-indexable content: app shell when signed in, public shell otherwise.
      {
        element: <AdaptiveLayout />,
        children: [
          { path: 'subjects/:id', element: <SubjectPage /> },
          { path: 'chapters/:id', element: <ChapterPage /> },
          { path: 'materials/:id', element: <MaterialPage /> },
          { path: 'notes/:id', element: <NotesRedirect /> },
          { path: 'videos', element: <VideosPage /> },
          { path: 'videos/:id', element: <VideoPage /> },
          { path: 'papers', element: <PapersPage /> },
          { path: 'papers/:id', element: <PaperPage /> },
          { path: 'news', element: <NewsListPage /> },
          { path: 'news/:id', element: <NewsDetailPage /> },
          { path: 'tests/:id', element: <TestInfoPage /> },
        ],
      },

      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'guardian-consent', element: <GuardianConsentPage /> },

      {
        element: <RequireAuth />,
        children: [
          { path: 'onboarding', element: <OnboardingPage /> },
          {
            element: <RequireOnboarded />,
            children: [
              { path: 'exam/:attemptId', element: <ExamPage /> },
              {
                element: <StudentLayout />,
                children: [
                  { path: 'dashboard', element: <DashboardPage /> },
                  { path: 'learn', element: <LearnPage /> },
                  { path: 'tests', element: <TestsPage /> },
                  { path: 'results/:attemptId', element: <ResultPage /> },
                  { path: 'analytics', element: <AnalyticsPage /> },
                  { path: 'planner', element: <PlannerPage /> },
                  { path: 'bookmarks', element: <BookmarksPage /> },
                  { path: 'doubts', element: <DoubtsPage /> },
                  { path: 'doubts/:id', element: <DoubtPage /> },
                  { path: 'notifications', element: <NotificationsPage /> },
                  { path: 'search', element: <SearchPage /> },
                  { path: 'profile', element: <ProfilePage /> },
                  { path: 'settings', element: <SettingsPage /> },
                ],
              },
            ],
          },
          {
            path: 'admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <AdminIndex /> },
              { path: 'verification', element: <VerificationQueuePage /> },
              { path: 'evaluations', element: <EvaluationsPage /> },
              { path: 'evaluations/:id', element: <EvaluateAttemptPage /> },
              { path: 'users', element: <UsersPage /> },
              { path: 'import', element: <ImportPage /> },
              { path: 'settings', element: <PlatformSettingsPage /> },
              { path: 'activity', element: <ActivityPage /> },
              { path: ':resource', element: <ResourceListPage /> },
              { path: ':resource/:id', element: <ResourceEditPage /> },
            ],
          },
        ],
      },

      {
        element: <PublicLayout />,
        children: [{ path: '*', element: <NotFoundPage /> }],
      },
    ],
  },
]);
