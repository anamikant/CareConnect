import { useState } from 'react';

/** Keyset paging state: a stack of cursors; `reset` goes back to the first page. */
export function usePager() {
  const [cursors, setCursors] = useState([undefined]);
  return {
    cursor: cursors.at(-1),
    hasPrevious: cursors.length > 1,
    previous: () => setCursors((c) => c.slice(0, -1)),
    next: (cursor) => setCursors((c) => [...c, cursor]),
    reset: () => setCursors([undefined]),
  };
}
