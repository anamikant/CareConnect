import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { apiBaseUrl, baseApi } from '../../../api/baseApi.js';
import { selectAuthStatus } from '../../auth/authSlice.js';
import { notificationsApi, tagsForNotification } from '../api.js';

const MAX_BACKOFF_MS = 30_000;

/**
 * Live notifications over SSE (plan A14, T4.4). Each pushed item invalidates the matching RTK
 * Query tags, so open lists refresh without a page reload. When the stream drops (or the server
 * ends it because the access token expired), the hook refreshes the session through a normal API
 * call, then reconnects with backoff and `lastEventId`, so nothing is missed.
 */
export function useNotificationStream() {
  const dispatch = useDispatch();
  const status = useSelector(selectAuthStatus);

  useEffect(() => {
    if (status !== 'authenticated' || typeof EventSource === 'undefined') return undefined;
    let source = null;
    let timer = null;
    let attempts = 0;
    let lastEventId = null;
    let stopped = false;

    const connect = () => {
      const url = new URL('notifications/stream', `${apiBaseUrl().replace(/\/?$/, '/')}`);
      if (lastEventId) url.searchParams.set('lastEventId', lastEventId);
      source = new EventSource(url.toString(), { withCredentials: true });
      source.addEventListener('ready', () => {
        attempts = 0;
      });
      source.addEventListener('notification', (event) => {
        lastEventId = event.lastEventId || lastEventId;
        let type = '';
        try {
          type = JSON.parse(event.data).type;
        } catch {
          // Ignore malformed data; still refresh the feed.
        }
        dispatch(baseApi.util.invalidateTags(tagsForNotification(type)));
      });
      const retry = () => {
        source?.close();
        if (stopped) return;
        const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempts);
        attempts += 1;
        timer = setTimeout(async () => {
          // A normal request refreshes the session cookie if the access token expired.
          await dispatch(
            notificationsApi.endpoints.unreadCount.initiate(undefined, {
              forceRefetch: true,
              subscribe: false,
            }),
          );
          if (!stopped) connect();
        }, delay);
      };
      source.addEventListener('reauth', retry);
      source.onerror = retry;
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      source?.close();
    };
  }, [status, dispatch]);
}
