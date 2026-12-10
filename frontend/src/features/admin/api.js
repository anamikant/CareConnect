import { baseApi, unwrap } from '../../api/baseApi.js';

const page = (response) => ({
  items: response.data,
  nextCursor: response.meta?.nextCursor ?? null,
});

/** Drops empty filters so they are not sent as `?status=`. */
const params = (values) =>
  Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== ''));

/** Admin endpoints (plan §7, T5.2). Each needs its own permission; the UI hides what it lacks. */
export const adminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminDashboard: build.query({
      query: () => '/admin/dashboard',
      transformResponse: unwrap,
      providesTags: ['Dashboard'],
    }),

    adminUsers: build.query({
      query: (filters) => ({ url: '/admin/users', params: params({ limit: 20, ...filters }) }),
      transformResponse: page,
      providesTags: ['AdminUser'],
    }),
    adminUserAction: build.mutation({
      query: ({ id, action, reason }) => ({
        url: `/admin/users/${id}/${action}`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: unwrap,
      invalidatesTags: ['AdminUser', 'Dashboard', 'Audit'],
    }),

    adminBookings: build.query({
      query: (filters) => ({ url: '/admin/bookings', params: params({ limit: 20, ...filters }) }),
      transformResponse: page,
      providesTags: ['AdminBooking'],
    }),

    adminReports: build.query({
      query: (filters) => ({ url: '/admin/reports', params: params({ limit: 20, ...filters }) }),
      transformResponse: page,
      providesTags: ['AdminReport'],
    }),
    handleReport: build.mutation({
      query: ({ id, status, note }) => ({
        url: `/admin/reports/${id}/resolve`,
        method: 'POST',
        body: params({ status, note }),
      }),
      transformResponse: unwrap,
      invalidatesTags: ['AdminReport', 'Dashboard', 'Audit'],
    }),

    adminReviews: build.query({
      query: (filters) => ({ url: '/admin/reviews', params: params({ limit: 20, ...filters }) }),
      transformResponse: page,
      providesTags: ['AdminReview'],
    }),
    moderateReview: build.mutation({
      query: ({ id, action, reason }) => ({
        url: `/admin/reviews/${id}/${action}`,
        method: 'POST',
        body: action === 'hide' ? { reason } : {},
      }),
      transformResponse: unwrap,
      invalidatesTags: ['AdminReview', 'Providers', 'Audit'],
    }),

    auditLogs: build.query({
      query: (filters) => ({ url: '/admin/audit-logs', params: params({ limit: 30, ...filters }) }),
      transformResponse: page,
      providesTags: ['Audit'],
    }),

    admins: build.query({
      query: () => '/admin/admins',
      transformResponse: unwrap,
      providesTags: ['Admin'],
    }),
    inviteAdmin: build.mutation({
      query: (body) => ({ url: '/admin/admins', method: 'POST', body }),
      transformResponse: unwrap,
      invalidatesTags: ['Admin', 'Audit'],
    }),
    setAdminPermissions: build.mutation({
      query: ({ id, permissions }) => ({
        url: `/admin/admins/${id}/permissions`,
        method: 'PATCH',
        body: { permissions },
      }),
      transformResponse: unwrap,
      invalidatesTags: ['Admin', 'Audit'],
    }),
  }),
});

export const {
  useAdminDashboardQuery,
  useAdminUsersQuery,
  useAdminUserActionMutation,
  useAdminBookingsQuery,
  useAdminReportsQuery,
  useHandleReportMutation,
  useAdminReviewsQuery,
  useModerateReviewMutation,
  useAuditLogsQuery,
  useAdminsQuery,
  useInviteAdminMutation,
  useSetAdminPermissionsMutation,
} = adminApi;
