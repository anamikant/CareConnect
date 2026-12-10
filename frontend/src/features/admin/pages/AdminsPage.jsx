import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Alert, Badge, Button, Card, Input, Modal, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import { useAdminsQuery, useInviteAdminMutation, useSetAdminPermissionsMutation } from '../api.js';
import PermissionPicker from '../components/PermissionPicker.jsx';
import { PERMISSION_LABELS } from '../permissionLabels.js';

function InviteForm() {
  const [invite, { isLoading, error, isSuccess, reset }] = useInviteAdminMutation();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [permissions, setPermissions] = useState([]);
  const [problem, setProblem] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (!permissions.length) {
      setProblem('Give the new admin at least one permission');
      return;
    }
    setProblem(null);
    try {
      await invite({ email: email.trim(), name: name.trim(), permissions }).unwrap();
      setEmail('');
      setName('');
      setPermissions([]);
    } catch {
      // Shown below.
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Invite an admin">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
        <Input
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            reset();
          }}
        />
      </div>
      <PermissionPicker
        legend="Permissions"
        value={permissions}
        onChange={setPermissions}
        error={problem}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {isSuccess && <Alert tone="success">Invitation sent. It contains a one-time code.</Alert>}
      <div>
        <Button type="submit" loading={isLoading}>
          Send invitation
        </Button>
      </div>
    </form>
  );
}

function EditPermissions({ admin, onClose }) {
  const [permissions, setPermissions] = useState(admin.permissions);
  const [save, { isLoading, error }] = useSetAdminPermissionsMutation();
  return (
    <Modal open title={`Permissions: ${admin.name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await save({ id: admin.id, permissions }).unwrap();
            onClose();
          } catch {
            // Shown below.
          }
        }}
      >
        <PermissionPicker legend="Permissions" value={permissions} onChange={setPermissions} />
        <p className="text-xs text-slate-500">Changes apply when their session next refreshes.</p>
        {error && <Alert tone="error">{errorMessage(error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Admins (`admins.manage`): invite new admins and change permissions (least privilege). */
export default function AdminsPage() {
  const me = useSelector(selectUser);
  const { data, isLoading, error } = useAdminsQuery();
  const [editing, setEditing] = useState(null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Admins</h1>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Card title="Team">
        {isLoading ? (
          <Spinner className="text-blue-900" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data?.map((admin) => (
              <li key={admin.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    {admin.name}{' '}
                    {admin.id === me.id && <span className="text-slate-500">(you)</span>}
                  </p>
                  <p className="text-slate-500">{admin.email}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {admin.permissions.map((p) => PERMISSION_LABELS[p] ?? p).join(' · ') ||
                      'No permissions'}
                  </p>
                  <p className="text-xs text-slate-400">Added {formatDate(admin.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {admin.pending && <Badge tone="info">Invited</Badge>}
                  <Button size="sm" variant="ghost" onClick={() => setEditing(admin)}>
                    Edit permissions
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Invite an admin">
        <InviteForm />
      </Card>
      {editing && <EditPermissions admin={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
