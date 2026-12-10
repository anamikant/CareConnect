import { useState } from 'react';
import { Alert, Button, Card, EmptyState, Input, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDateTime } from '../../../lib/format.js';
import { useAuditLogsQuery } from '../api.js';
import Pager from '../components/Pager.jsx';
import { usePager } from '../components/usePager.js';

const EMPTY = { action: '', targetType: '', targetId: '', actorId: '' };

/** Audit log viewer (`audit.read`): newest first, filtered by action, target or actor. */
export default function AuditLogPage() {
  const [draft, setDraft] = useState(EMPTY);
  const [filters, setFilters] = useState(EMPTY);
  const pager = usePager();
  const { data, isFetching, error } = useAuditLogsQuery({ ...filters, cursor: pager.cursor });
  const field = (name) => ({
    value: draft[name],
    onChange: (event) => setDraft((d) => ({ ...d, [name]: event.target.value })),
  });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Audit log</h1>
      <form
        className="grid gap-3 sm:grid-cols-5 sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])));
          pager.reset();
        }}
      >
        <Input label="Action" placeholder="user.suspended" {...field('action')} />
        <Input label="Target type" placeholder="user" {...field('targetType')} />
        <Input label="Target id" inputMode="numeric" {...field('targetId')} />
        <Input label="Actor id" inputMode="numeric" {...field('actorId')} />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Card>
        {isFetching && !data ? (
          <Spinner className="text-blue-900" />
        ) : !data?.items.length ? (
          <EmptyState title="No entries">Nothing matches these filters.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">When</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100 align-top">
                    <td className="whitespace-nowrap py-2">{formatDateTime(entry.createdAt)}</td>
                    <td className="font-mono text-xs">{entry.action}</td>
                    <td>{entry.actorId ? `#${entry.actorId} (${entry.actorRole})` : 'System'}</td>
                    <td>{entry.targetType ? `${entry.targetType} #${entry.targetId}` : '—'}</td>
                    <td className="max-w-xs break-words font-mono text-xs text-slate-600">
                      {entry.meta ? JSON.stringify(entry.meta) : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pager={pager} nextCursor={data?.nextCursor} />
      </Card>
    </div>
  );
}
