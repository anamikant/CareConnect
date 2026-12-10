import { Button } from '../../../components/ui/index.js';

/** Previous / Next buttons for a keyset page. */
export default function Pager({ pager, nextCursor }) {
  return (
    <div className="mt-4 flex justify-between">
      <Button variant="ghost" size="sm" disabled={!pager.hasPrevious} onClick={pager.previous}>
        Previous
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={!nextCursor}
        onClick={() => pager.next(nextCursor)}
      >
        Next
      </Button>
    </div>
  );
}
