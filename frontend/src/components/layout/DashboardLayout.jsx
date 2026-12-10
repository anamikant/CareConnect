import { useState } from 'react';
import { Outlet } from 'react-router';
import { useNotificationStream } from '../../features/notifications/hooks/useNotificationStream.js';
import Navbar from './Navbar.jsx';
import RoleSidebar from './RoleSidebar.jsx';

export default function DashboardLayout() {
  const [open, setOpen] = useState(false);
  useNotificationStream();
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-text">
      <Navbar>
        <button
          type="button"
          className="rounded-lg p-2 text-blue-900 lg:hidden"
          aria-label="Toggle sidebar"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          ▤
        </button>
      </Navbar>
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside
          className={`${open ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-20 w-64 bg-gradient-to-b from-blue-950 to-purple-900 px-3 pt-20 lg:static lg:block lg:min-h-full lg:rounded-br-3xl lg:pt-6`}
        >
          <RoleSidebar onNavigate={() => setOpen(false)} />
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
