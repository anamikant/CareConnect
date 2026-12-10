import { createBrowserRouter } from 'react-router';
import DashboardLayout from '../components/layout/DashboardLayout.jsx';
import PublicLayout from '../components/layout/PublicLayout.jsx';
import AcceptInvitePage from '../features/auth/pages/AcceptInvitePage.jsx';
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage.jsx';
import LoginPage from '../features/auth/pages/LoginPage.jsx';
import RegisterPage from '../features/auth/pages/RegisterPage.jsx';
import DashboardHome from '../features/dashboard/pages/DashboardHome.jsx';
import HomePage from '../pages/HomePage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import { GuestOnly, RequireAuth, RequireRole } from '../routes/guards.jsx';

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
            path: 'seeker',
            element: <RequireRole roles={['seeker']} />,
            children: [{ index: true, element: <DashboardHome /> }],
          },
          {
            path: 'provider',
            element: <RequireRole roles={['provider']} />,
            children: [{ index: true, element: <DashboardHome /> }],
          },
          {
            path: 'admin',
            element: <RequireRole roles={['admin']} />,
            children: [{ index: true, element: <DashboardHome /> }],
          },
        ],
      },
    ],
  },
  { element: <PublicLayout />, children: [{ path: '*', element: <NotFoundPage /> }] },
];

export const createAppRouter = () => createBrowserRouter(routes);
