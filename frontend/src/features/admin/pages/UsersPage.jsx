import { labelFor, PERMISSIONS, ROLES, USER_STATUSES } from '@careconnect/shared';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Spinner,
} from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import { useAdminUserActionMutation, useAdminUsersQuery } from '../api.js';
import Pager from '../components/Pager.jsx';
import ReasonDialog from '../components/ReasonDialog.jsx';
import StatusTabs from '../components/StatusTabs.jsx';
import { usePager } from '../components/usePager.js';

const STATUS_TONE = { active: 'success', suspended: 'warning', deleted: 'neutral' };
const ACTIONS = {
  suspend: {
    title: 'Suspend account',
    confirm: 'Suspend',
    description: 'They are signed out everywhere at once and cannot sign in until reactivated.',
  },
  reactivate: {
    title: 'Reactivate account',
    confirm: 'Reactivate',
    description: 'They can sign in again.',
    tone: 'primary',
  },
  delete: {
    title: 'Delete account',
    confirm: 'Delete',
    description:
      'Their name, contact details and profile data are erased. Bookings and reviews stay for the other party. This cannot be undone.',
  },
};

/** Users: list with filters (`users.read`); suspend, reactivate, delete (`users.manage`). */
export default function UsersPage() {
  const me = useSelector(selectUser);
  const canManage = me.permissions?.includes(PERMISSIONS.USERS_MANAGE);
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [emailFilter, setEmailFilter] = useState('');
  const pager = usePager();
  const { data, isFetching, error } = useAdminUsersQuery({
    status,
    role,
    email: emailFilter,
    cursor: pager.cursor,
  });
  const [runAction] = useAdminUserActionMutation();
  const [pending, setPending] = useState(null);

  const filter = (setter) => (value) => {
    setter(value);
    pager.reset();
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Users</h1>
      <StatusTabs values={USER_STATUSES} value={status} onChange={filter(setStatus)} />
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          filter(setEmailFilter)(email.trim().length >= 2 ? email.trim() : '');
        }}
      >
        <Select
          label="Role"
          placeholder="All roles"
          value={role}
          onChange={(event) => filter(setRole)(event.target.value)}
          options={ROLES.map((value) => ({ value, label: labelFor(value) }))}
        />
        <Input
          label="Email starts with"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Card>
        {isFetching && !data ? (
          <Spinner className="text-blue-900" />
        ) : !data?.items.length ? (
          <EmptyState title="No users">Nobody matches these filters.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => (
                  <tr key={user.id} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{user.name}</td>
                    <td className="break-all">{user.email}</td>
                    <td>{labelFor(user.role)}</td>
                    <td>
                      <Badge tone={STATUS_TONE[user.status]}>{labelFor(user.status)}</Badge>
                    </td>
                    <td>{formatDate(user.createdAt)}</td>
                    {canManage && (
                      <td className="flex justify-end gap-1 py-2">
                        {user.role !== 'admin' && user.status === 'active' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPending({ user, action: 'suspend' })}
                          >
                            Suspend
                          </Button>
                        )}
                        {user.role !== 'admin' && user.status === 'suspended' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPending({ user, action: 'reactivate' })}
                          >
                            Reactivate
                          </Button>
                        )}
                        {user.role !== 'admin' && user.status !== 'deleted' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPending({ user, action: 'delete' })}
                          >
                            Delete
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pager={pager} nextCursor={data?.nextCursor} />
      </Card>
      {pending && (
        <ReasonDialog
          open
          title={`${ACTIONS[pending.action].title}: ${pending.user.name}`}
          description={ACTIONS[pending.action].description}
          confirmLabel={ACTIONS[pending.action].confirm}
          tone={ACTIONS[pending.action].tone}
          onConfirm={(reason) =>
            runAction({ id: pending.user.id, action: pending.action, reason }).unwrap()
          }
          onClose={() => setPending(null)}
        />
      )}
    </div>
  );
}
