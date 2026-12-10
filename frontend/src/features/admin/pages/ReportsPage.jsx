import { labelFor, REPORT_STATUSES } from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDateTime } from '../../../lib/format.js';
import { useAdminReportsQuery, useHandleReportMutation } from '../api.js';
import Pager from '../components/Pager.jsx';
import ReasonDialog from '../components/ReasonDialog.jsx';
import StatusTabs from '../components/StatusTabs.jsx';
import { usePager } from '../components/usePager.js';

const TONE = { open: 'danger', reviewing: 'warning', resolved: 'success', dismissed: 'neutral' };
const NEXT = { open: ['reviewing', 'resolved', 'dismissed'], reviewing: ['resolved', 'dismissed'] };
const VERB = { reviewing: 'Start review', resolved: 'Resolve', dismissed: 'Dismiss' };

const person = (p) => (p?.name ? `${p.name} (${labelFor(p.role)})` : `User #${p?.id}`);

/** Reports (`reports.manage`): triage open → reviewing → resolved or dismissed. */
export default function ReportsPage() {
  const [status, setStatus] = useState('open');
  const pager = usePager();
  const { data, isFetching, error } = useAdminReportsQuery({ status, cursor: pager.cursor });
  const [handle, { isLoading }] = useHandleReportMutation();
  const [closing, setClosing] = useState(null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Reports</h1>
      <StatusTabs
        values={REPORT_STATUSES}
        value={status}
        onChange={(value) => {
          setStatus(value);
          pager.reset();
        }}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Card>
        {isFetching && !data ? (
          <Spinner className="text-blue-900" />
        ) : !data?.items.length ? (
          <EmptyState title="No reports">Nothing {status || 'here'} right now.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.items.map((report) => (
              <li key={report.id} className="flex flex-col gap-2 py-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {labelFor(report.reason)}: {person(report.target)}
                  </p>
                  <Badge tone={TONE[report.status]}>{labelFor(report.status)}</Badge>
                </div>
                <p className="whitespace-pre-line text-slate-700">{report.details}</p>
                <p className="text-xs text-slate-500">
                  Reported by {person(report.reporter)} · {formatDateTime(report.createdAt)}
                  {report.bookingId && ` · Booking #${report.bookingId}`}
                </p>
                {report.resolutionNote && (
                  <p className="text-xs text-slate-600">Note: {report.resolutionNote}</p>
                )}
                {NEXT[report.status] && (
                  <div className="flex gap-2">
                    {NEXT[report.status].map((next) =>
                      next === 'reviewing' ? (
                        <Button
                          key={next}
                          size="sm"
                          variant="secondary"
                          loading={isLoading}
                          onClick={() => handle({ id: report.id, status: next })}
                        >
                          {VERB[next]}
                        </Button>
                      ) : (
                        <Button
                          key={next}
                          size="sm"
                          variant={next === 'resolved' ? 'primary' : 'ghost'}
                          onClick={() => setClosing({ report, status: next })}
                        >
                          {VERB[next]}
                        </Button>
                      ),
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <Pager pager={pager} nextCursor={data?.nextCursor} />
      </Card>
      {closing && (
        <ReasonDialog
          open
          optional
          tone="primary"
          title={`${VERB[closing.status]} report`}
          description="The note is kept with the report and the audit log."
          confirmLabel={VERB[closing.status]}
          onConfirm={(note) =>
            handle({
              id: closing.report.id,
              status: closing.status,
              note: note || undefined,
            }).unwrap()
          }
          onClose={() => setClosing(null)}
        />
      )}
    </div>
  );
}
