import { baseApi, unwrap } from '../../api/baseApi.js';

const tag = (_result, _error, arg) => [
  { type: 'Booking', id: typeof arg === 'object' ? arg.id : arg },
  'Booking',
];

/** Booking endpoints (plan §7). Every change refreshes the booking and its history. */
export const bookingsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    bookings: build.query({
      query: ({ status, cursor }) => ({ url: '/bookings', params: { status, cursor, limit: 20 } }),
      transformResponse: (response) => ({
        items: response.data,
        nextCursor: response.meta?.nextCursor ?? null,
      }),
      providesTags: ['Booking'],
    }),
    booking: build.query({
      query: (id) => `/bookings/${id}`,
      transformResponse: unwrap,
      providesTags: (_result, _error, id) => [{ type: 'Booking', id }],
    }),
    bookingEvents: build.query({
      query: (id) => `/bookings/${id}/events`,
      transformResponse: unwrap,
      providesTags: (_result, _error, id) => [{ type: 'Booking', id }],
    }),
    bookingAction: build.mutation({
      query: ({ id, action, reason }) => ({
        url: `/bookings/${id}/${action}`,
        method: 'POST',
        body: action === 'cancel' ? { reason } : undefined,
      }),
      transformResponse: unwrap,
      invalidatesTags: tag,
    }),
    proposeChange: build.mutation({
      query: ({ id, ...changes }) => ({
        url: `/bookings/${id}/changes`,
        method: 'POST',
        body: changes,
      }),
      transformResponse: unwrap,
      invalidatesTags: tag,
    }),
    answerChange: build.mutation({
      query: ({ id, changeId, accept }) => ({
        url: `/bookings/${id}/changes/${changeId}/${accept ? 'accept' : 'reject'}`,
        method: 'POST',
      }),
      transformResponse: unwrap,
      invalidatesTags: tag,
    }),
    updateRequirements: build.mutation({
      query: ({ id, ...body }) => ({ url: `/bookings/${id}/requirements`, method: 'PATCH', body }),
      transformResponse: unwrap,
      invalidatesTags: tag,
    }),
    updatePayment: build.mutation({
      query: ({ id, paymentStatus }) => ({
        url: `/bookings/${id}/payment-status`,
        method: 'PATCH',
        body: { paymentStatus },
      }),
      transformResponse: unwrap,
      invalidatesTags: tag,
    }),
  }),
});

export const {
  useBookingsQuery,
  useBookingQuery,
  useBookingEventsQuery,
  useBookingActionMutation,
  useProposeChangeMutation,
  useAnswerChangeMutation,
  useUpdateRequirementsMutation,
  useUpdatePaymentMutation,
} = bookingsApi;
