import { useMemo } from 'react';
import { Provider, useSelector } from 'react-redux';
import { RouterProvider } from 'react-router';
import { useMeQuery } from '../features/auth/api.js';
import { selectAuthStatus } from '../features/auth/authSlice.js';
import SplashScreen from '../pages/SplashScreen.jsx';
import { createAppRouter } from './router.jsx';
import { makeStore } from './store.js';

/** Loads the session from `GET /auth/me` once, showing a splash screen until it answers. */
function SessionGate({ children }) {
  const status = useSelector(selectAuthStatus);
  useMeQuery(undefined, { skip: status !== 'unknown' });
  if (status === 'unknown') return <SplashScreen />;
  return children;
}

export default function AppProviders({ store: providedStore }) {
  const store = useMemo(() => providedStore ?? makeStore(), [providedStore]);
  const router = useMemo(() => createAppRouter(), []);
  return (
    <Provider store={store}>
      <SessionGate>
        <RouterProvider router={router} />
      </SessionGate>
    </Provider>
  );
}
