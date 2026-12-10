import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router';
import { formatDateTime } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import {
  linkForNotification,
  useMarkAllReadMutation,
  useMarkReadMutation,
  useNotificationsQuery,
  useUnreadCountQuery,
} from '../api.js';

/** Bell with the unread count and a dropdown of the latest notifications. */
export default function NotificationBell() {
  const user = useSelector(selectUser);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const panel = useRef(null);
  const { data: count = 0 } = useUnreadCountQuery();
  const { data } = useNotificationsQuery({ limit: 6 }, { skip: !open });
  const [markRead] = useMarkReadMutation();
  const [markAllRead] = useMarkAllReadMutation();

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!panel.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function openItem(item) {
    if (!item.readAt) markRead(item.id);
    setOpen(false);
    const to = linkForNotification(item, user.role);
    if (to) navigate(to);
  }

  return (
    <div className="relative" ref={panel}>
      <button
        type="button"
        className="relative rounded-full p-2 text-blue-900 hover:bg-blue-50"
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">🔔</span>
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold text-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="flex items-center justify-between px-2 py-1">
            <p className="text-sm font-semibold text-slate-800">Notifications</p>
            {count > 0 && (
              <button
                type="button"
                className="text-xs font-semibold text-blue-900 underline"
                onClick={() => markAllRead()}
              >
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {!data?.items.length && (
              <li className="px-2 py-4 text-sm text-slate-500">You are all caught up.</li>
            )}
            {data?.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className={`w-full rounded-xl px-2 py-2 text-left hover:bg-slate-50 ${item.readAt ? '' : 'bg-blue-50/60'}`}
                >
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-600">{item.body}</p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(item.createdAt)}</p>
                </button>
              </li>
            ))}
          </ul>
          <Link
            to="/notifications"
            className="block px-2 py-2 text-center text-sm font-semibold text-blue-900 underline"
            onClick={() => setOpen(false)}
          >
            See all
          </Link>
        </div>
      )}
    </div>
  );
}
