import { createBrowserRouter } from 'react-router';
import DashboardLayout from '../components/layout/DashboardLayout.jsx';
import PublicLayout from '../components/layout/PublicLayout.jsx';
import AdminBookingsPage from '../features/admin/pages/AdminBookingsPage.jsx';
import AdminHomePage from '../features/admin/pages/AdminHomePage.jsx';
import AdminsPage from '../features/admin/pages/AdminsPage.jsx';
import AuditLogPage from '../features/admin/pages/AuditLogPage.jsx';
import ReportsPage from '../features/admin/pages/ReportsPage.jsx';
import ReviewsModerationPage from '../features/admin/pages/ReviewsModerationPage.jsx';
import UsersPage from '../features/admin/pages/UsersPage.jsx';
import AcceptInvitePage from '../features/auth/pages/AcceptInvitePage.jsx';
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage.jsx';
import LoginPage from '../features/auth/pages/LoginPage.jsx';
import RegisterPage from '../features/auth/pages/RegisterPage.jsx';
import BookingDetailPage from '../features/bookings/pages/BookingDetailPage.jsx';
import BookingsPage from '../features/bookings/pages/BookingsPage.jsx';
import DashboardHome from '../features/dashboard/pages/DashboardHome.jsx';
import ProviderPublicPage from '../features/discovery/pages/ProviderPublicPage.jsx';
import SearchPage from '../features/discovery/pages/SearchPage.jsx';
import NotificationsPage from '../features/notifications/pages/NotificationsPage.jsx';
import OnboardingPage from '../features/profile/pages/OnboardingPage.jsx';
import ProfilePage from '../features/profile/pages/ProfilePage.jsx';
import RequestsPage from '../features/requests/pages/RequestsPage.jsx';
import MyReviewsPage from '../features/reviews/pages/MyReviewsPage.jsx';
import VerificationPage from '../features/verification/pages/VerificationPage.jsx';
import VerificationQueuePage from '../features/verification/pages/VerificationQueuePage.jsx';
import VerificationReviewPage from '../features/verification/pages/VerificationReviewPage.jsx';
import HomePage from '../pages/HomePage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import { GuestOnly, RequireAuth, RequirePermission, RequireRole } from '../routes/guards.jsx';
import { PERMISSIONS } from '@careconnect/shared';
import RequireOnboarded from '../routes/RequireOnboarded.jsx';

/** Pages only one member role has, behind onboarding. */
const ROLE_PAGES = {
  seeker: [
    { path: 'search', element: <SearchPage /> },
    { path: 'providers/:profileId', element: <ProviderPublicPage /> },
    { path: 'reviews', element: <MyReviewsPage /> },
  ],
  provider: [],
};

/** Admin sections, each behind its permission (plan T5.3). */
const ADMIN_PAGES = [
  ['users', PERMISSIONS.USERS_READ, <UsersPage key="users" />],
  ['bookings', PERMISSIONS.BOOKINGS_READ, <AdminBookingsPage key="bookings" />],
  ['reports', PERMISSIONS.REPORTS_MANAGE, <ReportsPage key="reports" />],
  ['reviews', PERMISSIONS.REVIEWS_MODERATE, <ReviewsModerationPage key="reviews" />],
  ['audit-log', PERMISSIONS.AUDIT_READ, <AuditLogPage key="audit" />],
  ['admins', PERMISSIONS.ADMINS_MANAGE, <AdminsPage key="admins" />],
];

/** Seeker and provider areas: onboarding must be finished first (plan T2.2). */
const memberArea = (role) => ({
  path: role,
  element: <RequireRole roles={[role]} />,
  children: [
    { path: 'profile', element: <ProfilePage /> },
    {
      element: <RequireOnboarded />,
      children: [
        { index: true, element: <DashboardHome /> },
        { path: 'verification', element: <VerificationPage /> },
        { path: 'requests', element: <RequestsPage /> },
        { path: 'bookings', element: <BookingsPage /> },
        { path: 'bookings/:id', element: <BookingDetailPage /> },
        ...ROLE_PAGES[role],
      ],
    },
  ],
});

/** Route table. Exported separately so tests can build a memory router from it. */
export const routes = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
          { path: 'admin/accept-invite', element: <AcceptInvitePage /> },
        ],
      },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <DashboardLayout />,
        children: [
          {
            path: 'onboarding',
            element: <RequireRole roles={['seeker', 'provider']} />,
            children: [{ index: true, element: <OnboardingPage /> }],
          },
          { path: 'notifications', element: <NotificationsPage /> },
          memberArea('seeker'),
          memberArea('provider'),
          {
            path: 'admin',
            element: <RequireRole roles={['admin']} />,
            children: [
              { index: true, element: <AdminHomePage /> },
              {
                element: <RequirePermission permission={PERMISSIONS.VERIFICATION_REVIEW} />,
                children: [
                  { path: 'verifications', element: <VerificationQueuePage /> },
                  { path: 'verifications/:id', element: <VerificationReviewPage /> },
                ],
              },
              ...ADMIN_PAGES.map(([path, permission, element]) => ({
                element: <RequirePermission permission={permission} />,
                children: [{ path, element }],
              })),
            ],
          },
        ],
      },
    ],
  },
  { element: <PublicLayout />, children: [{ path: '*', element: <NotFoundPage /> }] },
];

export const createAppRouter = () => createBrowserRouter(routes);
