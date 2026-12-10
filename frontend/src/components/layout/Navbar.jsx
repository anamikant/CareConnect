import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, NavLink } from 'react-router';
import { selectAuth } from '../../features/auth/authSlice.js';
import { useSignOut } from '../../features/auth/hooks/useSignOut.js';
import NotificationBell from '../../features/notifications/components/NotificationBell.jsx';
import { homePathFor } from '../../lib/roles.js';
import { Button, Logo } from '../ui/index.js';

const linkClass = ({ isActive }) =>
  `rounded-full px-3 py-2 text-sm font-medium ${isActive ? 'text-blue-900' : 'text-slate-600 hover:text-blue-900'}`;

export default function Navbar({ children }) {
  const { status, user } = useSelector(selectAuth);
  const { signOut, isLoading } = useSignOut();
  const [open, setOpen] = useState(false);
  const signedIn = status === 'authenticated';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <nav
        className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3"
        aria-label="Main"
      >
        <div className="flex items-center gap-3">
          {children}
          <Logo />
        </div>
        <button
          type="button"
          className="rounded-lg p-2 md:hidden"
          aria-expanded={open}
          aria-label="Toggle menu"
          onClick={() => setOpen((v) => !v)}
        >
          ☰
        </button>
        <div
          className={`${open ? 'flex' : 'hidden'} absolute left-0 right-0 top-full flex-col gap-2 border-b border-slate-200 bg-white p-4 md:static md:flex md:flex-row md:items-center md:border-0 md:p-0`}
        >
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          {signedIn ? (
            <>
              <NavLink to={homePathFor(user)} className={linkClass}>
                Dashboard
              </NavLink>
              <NotificationBell />
              <span className="hidden text-sm text-slate-500 md:inline">
                Hi, {user.name.split(' ')[0]}
              </span>
              <Button variant="secondary" size="sm" loading={isLoading} onClick={signOut}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-full px-4 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-50"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="rounded-full bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950"
              >
                Create account
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
