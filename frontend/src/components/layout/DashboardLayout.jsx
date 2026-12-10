import { useEffect, useState } from 'react';
import { Outlet } from 'react-router';
import { useNotificationStream } from '../../features/notifications/hooks/useNotificationStream.js';
import Navbar from './Navbar.jsx';
import RoleSidebar from './RoleSidebar.jsx';

export default function DashboardLayout() {
  const [open, setOpen] = useState(false);
  useNotificationStream();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-text">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-blue-900 focus:shadow"
      >
        Skip to content
      </a>
      <Navbar>
        <button
          type="button"
          className="rounded-lg p-2 text-blue-900 lg:hidden"
          aria-label="Toggle sidebar"
          aria-expanded={open}
          aria-controls="dashboard-sidebar"
          onClick={() => setOpen((v) => !v)}
        >
          ▤
        </button>
      </Navbar>
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside
          id="dashboard-sidebar"
          className={`${open ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-20 w-64 bg-gradient-to-b from-blue-950 to-purple-900 px-3 pt-20 lg:static lg:block lg:min-h-full lg:rounded-br-3xl lg:pt-6`}
        >
          <RoleSidebar onNavigate={() => setOpen(false)} />
        </aside>
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-6 focus:outline-none md:px-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
