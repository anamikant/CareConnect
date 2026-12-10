import { baseApi, unwrap } from '../../api/baseApi.js';

/** Notification endpoints (plan §7). */
export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    notifications: build.query({
      query: ({ cursor, limit = 20, unread } = {}) => ({
        url: '/notifications',
        params: { cursor, limit, unread: unread ? 'true' : undefined },
      }),
      transformResponse: (response) => ({
        items: response.data,
        nextCursor: response.meta?.nextCursor ?? null,
      }),
      providesTags: ['Notification'],
    }),
    unreadCount: build.query({
      query: () => '/notifications/unread-count',
      transformResponse: (response) => unwrap(response).count,
      providesTags: ['Notification'],
    }),
    markRead: build.mutation({
      query: (id) => ({ url: `/notifications/${id}/read`, method: 'POST' }),
      invalidatesTags: ['Notification'],
    }),
    markAllRead: build.mutation({
      query: () => ({ url: '/notifications/read-all', method: 'POST' }),
      invalidatesTags: ['Notification'],
    }),
  }),
});

export const {
  useNotificationsQuery,
  useUnreadCountQuery,
  useMarkReadMutation,
  useMarkAllReadMutation,
} = notificationsApi;

/** RTK Query tags a pushed notification makes stale. */
export function tagsForNotification(type = '') {
  const tags = ['Notification'];
  if (type.startsWith('careRequest.')) tags.push('CareRequest', 'Booking');
  if (type.startsWith('booking.')) tags.push('Booking');
  if (type.startsWith('verification.')) tags.push('Verification', 'Profile');
  return tags;
}

/** Where a notification leads, for the signed-in role. */
export function linkForNotification(notification, role) {
  const { data = {} } = notification;
  if (data.bookingId) return `/${role}/bookings/${data.bookingId}`;
  if (data.requestId) return `/${role}/requests`;
  if (notification.type?.startsWith('verification.')) return `/${role}/verification`;
  return null;
}
