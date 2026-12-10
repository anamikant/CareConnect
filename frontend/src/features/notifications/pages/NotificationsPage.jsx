import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Alert, Button, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDateTime } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import {
  linkForNotification,
  useMarkAllReadMutation,
  useMarkReadMutation,
  useNotificationsQuery,
} from '../api.js';

/** All notifications, newest first. */
export default function NotificationsPage() {
  const user = useSelector(selectUser);
  const [cursors, setCursors] = useState([undefined]);
  const { data, isLoading, error } = useNotificationsQuery({ cursor: cursors.at(-1), limit: 20 });
  const [markRead] = useMarkReadMutation();
  const [markAllRead, { isLoading: marking }] = useMarkAllReadMutation();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-blue-950">Notifications</h1>
        <Button variant="secondary" size="sm" loading={marking} onClick={() => markAllRead()}>
          Mark all read
        </Button>
      </header>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {isLoading ? (
        <Spinner className="m-auto text-blue-900" />
      ) : !data?.items.length ? (
        <EmptyState title="No notifications yet">
          Updates about your requests and bookings appear here.
        </EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {data.items.map((item) => {
              const to = linkForNotification(item, user.role);
              return (
                <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p
                      className={`text-sm ${item.readAt ? 'text-slate-700' : 'font-semibold text-slate-900'}`}
                    >
                      {item.title}
                    </p>
                    <p className="text-sm text-slate-600">{item.body}</p>
                    <p className="text-xs text-slate-400">{formatDateTime(item.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {to && (
                      <Link
                        to={to}
                        className="text-sm font-semibold text-blue-900 underline"
                        onClick={() => !item.readAt && markRead(item.id)}
                      >
                        Open
                      </Link>
                    )}
                    {!item.readAt && (
                      <button
                        type="button"
                        className="text-sm text-slate-500 underline"
                        onClick={() => markRead(item.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              disabled={cursors.length === 1}
              onClick={() => setCursors((c) => c.slice(0, -1))}
            >
              Newer
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!data.nextCursor}
              onClick={() => setCursors((c) => [...c, data.nextCursor])}
            >
              Older
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
