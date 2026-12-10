import { baseApi, unwrap } from '../../api/baseApi.js';

/** Review endpoints (plan §7). */
export const reviewsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    bookingReview: build.query({
      query: (bookingId) => `/bookings/${bookingId}/review`,
      transformResponse: unwrap,
      providesTags: (_result, _error, id) => [{ type: 'Review', id }],
    }),
    createReview: build.mutation({
      query: ({ bookingId, ...body }) => ({
        url: `/bookings/${bookingId}/review`,
        method: 'POST',
        body,
      }),
      transformResponse: unwrap,
      invalidatesTags: (_result, _error, { bookingId }) => [
        { type: 'Review', id: bookingId },
        'Review',
        'Providers',
      ],
    }),
    myReviews: build.query({
      query: ({ cursor } = {}) => ({ url: '/reviews/mine', params: { cursor, limit: 20 } }),
      transformResponse: (response) => ({
        items: response.data,
        nextCursor: response.meta?.nextCursor ?? null,
      }),
      providesTags: ['Review'],
    }),
  }),
});

export const { useBookingReviewQuery, useCreateReviewMutation, useMyReviewsQuery } = reviewsApi;
